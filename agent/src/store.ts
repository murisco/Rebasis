import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Lot, Policy, RunRecord, ScheduledRebuy, UserVaultRegistration } from "./types.ts";
import { countryMode } from "./countries.ts";
import { actualProceedsUsdc, actualSliceLossUsd, actualSwapAmountXlm, harvestStatus, modelledLossUsd } from "./proof.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// On Railway, REBASIS_DATA_DIR points at the persistent volume mount (/data)
// so the proof run log survives redeploys. Locally it defaults to ./data.
export const dataDir = process.env.REBASIS_DATA_DIR?.trim()
  ? process.env.REBASIS_DATA_DIR.trim()
  : join(root, "data");
export const runLogPath = join(dataDir, "run-log.json");
export const taxCsvPath = join(dataDir, "tax-export.csv");

export interface BookState {
  lots: Lot[];
  policy: Policy;
  runs: RunRecord[];
  /** Idempotency keys of slices already harvested (same slice, same day). */
  harvestedKeys: string[];
  lastRunAt: string | null;
  missedRuns: number;
  scheduledRebuys: ScheduledRebuy[];
  userVaults: UserVaultRegistration[];
}

export function seedState(): BookState {
  // Mainnet book starts EMPTY: no seeded/demo lots, ever. A real lot is added
  // only from a real purchase (see docs/MAINNET.md). Policy is tiny by design.
  if (process.env.REBASIS_NETWORK === "mainnet") {
    return {
      lots: [],
      policy: {
        country: countryMode(process.env.REBASIS_COUNTRY ?? "NG").code,
        asset: "XLM", maxPerHarvest: 10, thresholdBps: 200,
        expiry: "2027-01-31", paused: false, taxRateBps: 1800, estCostBps: 60,
      },
      runs: [], harvestedKeys: [], lastRunAt: null, missedRuns: 0, scheduledRebuys: [], userVaults: [],
    };
  }
  return {
    lots: [
      { id: "lot-001", asset: "XLM", amount: 1000, costPerUnitUsd: 0.42, acquiredAt: "2026-09-14" },
      { id: "lot-002", asset: "XLM", amount: 500, costPerUnitUsd: 0.38, acquiredAt: "2026-10-02" },
    ],
    policy: {
      country: countryMode(process.env.REBASIS_COUNTRY ?? "OTHER").code,
      asset: "XLM",
      maxPerHarvest: 10, // agent slice cap: only the swapped slice is ever booked
      thresholdBps: 1000, // book only when down >= 10% vs cost
      expiry: "2027-01-31",
      paused: false,
      taxRateBps: 1800, // 18% estimated marginal band, benefit estimate only
      estCostBps: 60, // 0.6% estimated fees + slippage
    },
    runs: [],
    harvestedKeys: [],
    lastRunAt: null,
    missedRuns: 0,
    scheduledRebuys: [],
    userVaults: [],
  };
}

export async function loadState(): Promise<BookState> {
  try {
    const parsed = JSON.parse(await readFile(runLogPath, "utf8")) as Partial<BookState>;
    const seed = seedState();
    return {
      lots: parsed.lots ?? seed.lots,
      policy: { ...(parsed.policy ?? seed.policy),
        ...(process.env.REBASIS_COUNTRY ? { country: countryMode(process.env.REBASIS_COUNTRY).code } : {}) },
      runs: parsed.runs ?? [],
      harvestedKeys: parsed.harvestedKeys ?? [],
      lastRunAt: parsed.lastRunAt ?? parsed.runs?.at(-1)?.startedAt ?? null,
      missedRuns: parsed.missedRuns ?? 0,
      scheduledRebuys: parsed.scheduledRebuys ?? [],
      userVaults: parsed.userVaults ?? [],
    };
  } catch {
    return seedState();
  }
}

export async function saveState(state: BookState): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  await writeFile(runLogPath, JSON.stringify(state, null, 2) + "\n");
  await writeFile(taxCsvPath, taxCsv(state));
}

/** Tax-ready CSV: one row per harvest, with status + modelled vs actual
 *  swapped-slice loss separated. Estimates only, not tax advice. */
export function taxCsv(state: BookState): string {
  const header =
    "run_id,date,asset,amount,cost_basis_usd,proceeds_usd,realised_loss_usd,loss_bps,price_usd,price_source,proof_tx_hash,method,country,rebuy_mode,scheduled_rebuy_at,note,vault_contract,owner,sell_tx_hash,rebuy_tx_hash,status,swap_amount,actual_proceeds_usdc,modelled_full_lot_loss_usd,actual_swapped_slice_loss_usd,accounting_note";
  const rows = state.runs
    .filter((r) => r.decision.action === "harvest")
    .map((r) => {
      const d = r.decision;
      const cells = [
        r.runId,
        r.startedAt,
        d.asset,
        d.amount.toFixed(7),
        d.costBasisUsd.toFixed(2),
        d.proceedsUsd.toFixed(2),
        d.realisedLossUsd.toFixed(2),
        String(d.lossBps),
        String(r.price.priceUsd),
        `"${r.price.source.replaceAll('"', '""')}"`,
        r.proofTxHash ?? "",
        "FIFO",
        d.country ?? state.policy.country ?? "OTHER",
        d.rebuyMode ?? "instant",
        d.scheduledRebuyAt ?? "",
        `"${countryMode(d.country ?? state.policy.country).csvNote}"`,
        r.scope?.contractId ?? "", r.scope?.owner ?? "", r.swap?.sellTxHash ?? "", r.swap?.rebuyTxHash ?? "",
        harvestStatus(r),
        actualSwapAmountXlm(r).toFixed(7),
        actualProceedsUsdc(r)?.toFixed(7) ?? "",
        modelledLossUsd(r).toFixed(2),
        actualSliceLossUsd(r).toFixed(2),
        `"${harvestStatus(r) === "simulated" || harvestStatus(r) === "no-swap"
          ? "Simulated: modelled loss only, nothing swapped on-chain."
          : actualSwapAmountXlm(r) < d.amount
            ? "Historical: full-lot loss was modelled; only the swap_amount slice actually swapped. Use actual_swapped_slice_loss_usd."
            : "Slice accounting: booked amount is the amount that swapped."}"`,
      ];
      return cells.join(",");
    });
  return [header, ...rows].join("\n") + "\n";
}
