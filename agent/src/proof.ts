import type { RunRecord } from "./types.ts";

/**
 * Honest proof accounting.
 *
 * Historical runs (before the 2026-12-26 audit fix) booked the modelled
 * FULL-LOT loss while only a capped slice (max 10 XLM) actually swapped.
 * Those records are kept as-is for auditability, but every surface must
 * separate:
 *   - modelled full-lot loss  = decision.realisedLossUsd as recorded
 *   - actual swapped-slice loss = pro-rata share for the XLM that really
 *     swapped on-chain (0 for simulated runs — nothing was sent)
 * Future harvests decide/book only the slice that will swap, so for them
 * modelled == slice (live) or modelled is a disclosed simulation.
 */
export type HarvestStatus = "simulated" | "live-testnet" | "live-mainnet" | "dry-run" | "no-swap";

export function harvestStatus(run: RunRecord): HarvestStatus {
  return run.swap?.mode ?? "no-swap";
}

export function isLiveHarvest(run: RunRecord): boolean {
  return run.decision.action === "harvest" &&
    (run.swap?.mode === "live-testnet" || run.swap?.mode === "live-mainnet");
}

/** XLM that actually swapped on-chain (0 when simulated / nothing sent). */
export function actualSwapAmountXlm(run: RunRecord): number {
  if (!isLiveHarvest(run)) return 0;
  const recorded = run.swap?.swapAmountXlm;
  if (typeof recorded === "number" && recorded > 0) return Math.min(recorded, run.decision.amount);
  return Math.min(10, run.decision.amount); // historical live runs: capped slice
}

/** Modelled loss as recorded (full lot on historical runs, slice on new runs). */
export function modelledLossUsd(run: RunRecord): number {
  return run.decision.action === "harvest" ? run.decision.realisedLossUsd : 0;
}

/** Loss attributable to the slice that actually swapped on-chain. */
export function actualSliceLossUsd(run: RunRecord): number {
  if (!isLiveHarvest(run) || !(run.decision.amount > 0)) return 0;
  return run.decision.realisedLossUsd * (actualSwapAmountXlm(run) / run.decision.amount);
}

/** Actual USDC proceeds of the sell leg, when recorded or parseable from the note. */
export function actualProceedsUsdc(run: RunRecord): number | null {
  if (!isLiveHarvest(run)) return null;
  if (typeof run.swap?.actualProceedsUsdc === "number") return run.swap.actualProceedsUsdc;
  const note = run.swap?.note ?? "";
  const m = note.match(/Proceeds\s+([0-9]+(?:\.[0-9]+)?)\s+USDC/i) ?? note.match(/→\s*([0-9]+(?:\.[0-9]+)?)\s+USDC/);
  return m ? Number(m[1]) : null;
}

export interface ProofSummary {
  runs: number;
  harvests: number;
  simulatedHarvests: number;
  liveHarvests: number;
  anchoredRuns: number;
  missedRuns: number;
  lastRunAt: string | null;
  /** Historical modelled full-lot total (NOT all actually swapped). */
  modelledFullLotLossUsd: number;
  /** Pro-rata loss on slices that actually swapped on-chain. */
  actualSwappedSliceLossUsd: number;
  /** @deprecated alias of modelledFullLotLossUsd; kept for old clients. */
  lossesBookedUsd: number;
}

export function proofSummary(runs: RunRecord[], missedRuns = 0, lastRunAt: string | null = null): ProofSummary {
  const harvests = runs.filter((r) => r.decision.action === "harvest");
  const modelled = harvests.reduce((a, r) => a + modelledLossUsd(r), 0);
  return {
    runs: runs.length,
    harvests: harvests.length,
    simulatedHarvests: harvests.filter((r) => !isLiveHarvest(r)).length,
    liveHarvests: harvests.filter(isLiveHarvest).length,
    anchoredRuns: runs.filter((r) => r.proofTxHash).length,
    missedRuns,
    lastRunAt,
    modelledFullLotLossUsd: modelled,
    actualSwappedSliceLossUsd: harvests.reduce((a, r) => a + actualSliceLossUsd(r), 0),
    lossesBookedUsd: modelled,
  };
}
