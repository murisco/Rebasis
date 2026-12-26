import "./env.ts";
import { createHash } from "node:crypto";
import { applyHarvest, evaluateHarvest } from "./fifo.ts";
import { fetchPrice } from "./price.ts";
import { fetchAgentBalanceXlm, liveSwapSettings, planLiveSwap } from "./live-swap.ts";
import { executeHarvestSwap, executeSwapLeg, soroswapConfig } from "./soroswap.ts";
import { anchorRunProof } from "./stellar.ts";
import { executeVaultHarvestSwap } from "./vault-swap.ts";
import { loadState, saveState, taxCsvPath } from "./store.ts";
import type { HarvestDecision, RunRecord } from "./types.ts";

/**
 * Idempotency key for one harvested SLICE: UTC day + exact FIFO lots +
 * slice amounts + cost basis. The same slice cannot be booked twice in a
 * day (scheduler retry / overlap / restart). The un-harvested remainder of
 * a lot keeps its old basis and may harvest as a new slice on a later day,
 * subject to the daily cap — so this is deliberately NOT "a purchase can
 * never be harvested twice" (see the disclosed repeat incident in README).
 */
export function harvestKey(decision: HarvestDecision, now: Date = new Date()): string | null {
  if (decision.action !== "harvest") return null;
  const canonical = now.toISOString().slice(0, 10) + "|" + decision.lotsConsumed
    .map((c) => `${c.lotId}:${c.amount}:${c.costPerUnitUsd}`)
    .sort()
    .join("|");
  return createHash("sha256").update(canonical).digest("hex").slice(0, 32);
}

/** One agent run: price check -> FIFO decision -> swap -> proof anchor -> persist. */
export async function runOnce(mode: "demo" | "live-testnet" | "live-mainnet"): Promise<RunRecord> {
  const state = await loadState();
  const price = await fetchPrice(state.policy.asset);
  // 31-day country modes: execute any scheduled buyback that is now due.
  for (const due of state.scheduledRebuys.filter((r) => r.status === "scheduled" && r.dueAt <= new Date().toISOString())) {
    try {
      const cfg0 = soroswapConfig();
      const settings0 = liveSwapSettings();
      if (settings0.enabled && cfg0.apiKey && cfg0.assetOut && due.proceedsUsdc) {
        const res = await executeSwapLeg(cfg0, { leg: "rebuy-only", amountUnits: due.proceedsUsdc });
        due.rebuyTxHash = res.rebuyTxHash;
        due.note = res.note;
      } else {
        due.note = "Scheduled buyback settled as disclosed simulation (live swap off or no proceeds recorded).";
      }
      due.status = "done";
      state.lots.push({
        id: `lot-rebuy-${due.id}`, asset: due.asset, amount: due.amountXlm,
        costPerUnitUsd: price.priceUsd, acquiredAt: new Date().toISOString(),
      });
    } catch (err) {
      due.status = "failed";
      due.note = `Scheduled buyback failed, position still in USDC: ${(err as Error).message}`;
    }
  }
  // Slice accounting (audit fix): decide/book ONLY the slice that will
  // actually swap — min(policy cap, agent swap cap, max 10 XLM). The rest
  // of the lot keeps its old basis; only the slice gets a rebuy lot.
  const sliceSettings = liveSwapSettings();
  const slicePolicy = { ...state.policy, maxPerHarvest: Math.min(state.policy.maxPerHarvest, sliceSettings.maxSwapXlm) };
  let decision = evaluateHarvest(state.lots, slicePolicy, price);
  let key = harvestKey(decision);
  let swap: RunRecord["swap"] = null;

  if (decision.action === "harvest" && key && state.harvestedKeys.includes(key)) {
    decision = {
      ...decision,
      action: "skip",
      reason: "This slice was already harvested today, so it was not booked twice. The remaining lot keeps its old basis for a later day.",
      newLot: null,
    };
  } else if (decision.action === "harvest") {
    const cfg = soroswapConfig();
    const settings = liveSwapSettings();
    const balance = settings.enabled && cfg.from ? await fetchAgentBalanceXlm(cfg.from) : null;
    const plan = planLiveSwap({
      settings,
      lotAmountXlm: decision.amount,
      runs: state.runs,
      hasApiKey: Boolean(cfg.apiKey),
      hasAgentSecret: Boolean(process.env.REBASIS_AGENT_SECRET),
      hasAssetOut: Boolean(cfg.assetOut),
      hasAgentPublic: Boolean(cfg.from),
      agentBalanceXlm: balance,
    });
    if (plan.action === "skip") {
      // Fail-closed: enabled but cannot safely swap -> book nothing.
      decision = { ...decision, action: "skip", reason: plan.reason, newLot: null };
    } else if (plan.action === "live") {
      if (plan.swapAmountXlm < decision.amount - 1e-12) {
        // Balance/reserve caps the swap below the slice: re-decide on the
        // exact amount that will swap, never book the un-swapped part.
        decision = evaluateHarvest(state.lots, { ...slicePolicy, maxPerHarvest: plan.swapAmountXlm }, price);
        key = harvestKey(decision);
      }
      if (decision.action !== "harvest") {
        // Re-sliced decision no longer clears the gates: book nothing.
      } else try {
        // Direct from the shared vault (v3) when configured; the seeded
        // lots belong to the vault owner depositor.
        const vaultId = process.env.REBASIS_VAULT_CONTRACT_ID;
        const owner = process.env.REBASIS_VAULT_OWNER ?? "GDOQR27Q3H7AQ46PWCBPMIFA7ULWFPXWC55KBQV3RX6OT2NZMO2RNZJP";
        if (vaultId && process.env.REBASIS_DIRECT_VAULT_SWAP !== "0") {
          const r = await executeVaultHarvestSwap({ contractId: vaultId, depositor: owner,
            amountXlm: plan.swapAmountXlm, sellOnly: decision.rebuyMode === "delayed-31d",
            bookedLossUsd: decision.realisedLossUsd, priceUsd: price.priceUsd,
            lotRef: key ?? "seeded" });
          swap = { mode: "live-testnet", sellTxHash: r.txHash,
            rebuyTxHash: decision.rebuyMode === "delayed-31d" ? null : r.txHash,
            swapAmountXlm: plan.swapAmountXlm, actualProceedsUsdc: r.proceedsUsdc, xlmReturned: r.xlmReturned,
            note: `${plan.reason} ${r.note} Proceeds ${r.proceedsUsdc} USDC.` };
        } else {
          const result = decision.rebuyMode === "delayed-31d"
            ? await executeSwapLeg(cfg, { leg: "sell-only", amountUnits: plan.swapAmountXlm })
            : await executeHarvestSwap(cfg, { amountUnits: plan.swapAmountXlm });
          swap = {
            mode: result.mode,
            sellTxHash: result.sellTxHash,
            rebuyTxHash: result.rebuyTxHash,
            swapAmountXlm: plan.swapAmountXlm,
            actualProceedsUsdc: result.proceedsUnits ?? undefined,
            note: `${plan.reason} ${result.note}`,
          };
        }
      } catch (err) {
        decision = {
          ...decision,
          action: "skip",
          reason: `Harvest aborted, loss NOT booked: swap execution failed — ${(err as Error).message}`,
          newLot: null,
        };
      }
    } else {
      swap = {
        mode: "simulated",
        sellTxHash: null,
        rebuyTxHash: null,
        swapAmountXlm: 0,
        note: `Simulated swap (disclosed): modelled ${decision.amount} XLM slice only, nothing sent on-chain.`,
      };
    }
  }

  const record: RunRecord = {
    runId: `run-${new Date().toISOString().replaceAll(/[:.]/g, "-")}`,
    startedAt: new Date().toISOString(),
    price,
    decision,
    proofTxHash: null,
    proofExplorerUrl: null,
    mode,
    idempotencyKey: decision.action === "harvest" ? key : null,
    swap,
  };

  try {
    if (process.env.REBASIS_SKIP_ANCHOR === "1") throw new Error("anchoring skipped (REBASIS_SKIP_ANCHOR=1)");
    const proof = await Promise.race([
      anchorRunProof(record),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("proof anchoring timed out after 45s")), 45_000),
      ),
    ]);
    record.proofTxHash = proof.txHash;
    record.proofExplorerUrl = proof.explorerUrl;
  } catch (err) {
    console.warn(`Proof anchoring failed (run still logged locally): ${(err as Error).message}`);
  }

  if (decision.action === "harvest" && key) state.harvestedKeys.push(key);
  if (decision.action === "harvest" && decision.rebuyMode === "delayed-31d" && decision.scheduledRebuyAt) {
    state.scheduledRebuys.push({
      id: key ?? record.runId,
      createdAt: record.startedAt,
      dueAt: decision.scheduledRebuyAt,
      asset: decision.asset,
      amountXlm: decision.amount,
      proceedsUsdc: swap?.actualProceedsUsdc ?? decision.proceedsUsd,
      country: decision.country ?? "OTHER",
      status: "scheduled",
      rebuyTxHash: null,
      note: "31-day mode: sold to USDC and buyback scheduled. Funds stay in USDC until the due date.",
    });
  }
  state.lots = applyHarvest(state.lots, decision);
  state.runs.push(record);
  state.lastRunAt = record.startedAt;
  await saveState(state);
  return record;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const record = await runOnce("live-testnet");
  console.log(JSON.stringify(record, null, 2));
  console.log(`Tax CSV: ${taxCsvPath}`);
}
