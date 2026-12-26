import "./env.ts";
import { readFile, rm } from "node:fs/promises";
import { runOnce } from "./run-once.ts";
import { dataDir, runLogPath, taxCsvPath } from "./store.ts";

/**
 * Judge demo: no real money, no keys to provide.
 * Seeds FIFO lots bought at $0.42/$0.38, sets a disclosed demo price of $0.30
 * (down ~29% on the first lot), books only the capped 10 XLM slice
 * ($1.20 modelled loss; remaining lot keeps its old basis), runs the agent
 * once with live swaps forced OFF, and anchors the proof hash on Stellar
 * testnet via a throwaway Friendbot account.
 *
 * Destructive guard: this script resets the local run log. It refuses to
 * run against a production/mainnet data dir, with live swaps enabled, or
 * over an existing non-empty run log unless REBASIS_DEMO_RESET=1 is set
 * explicitly (back up first). It can never touch the live Railway book.
 */
if (process.env.REBASIS_LIVE_SWAP === "1") {
  console.error("Refusing demo: REBASIS_LIVE_SWAP=1. The demo is simulator-only; unset it first.");
  process.exit(1);
}
if (/mainnet/i.test(dataDir) || dataDir === "/data" || dataDir.startsWith("/data/")) {
  console.error(`Refusing demo: data dir ${dataDir} looks like production/mainnet. Point REBASIS_DATA_DIR at a scratch local dir.`);
  process.exit(1);
}
try {
  const existing = JSON.parse(await readFile(runLogPath, "utf8")) as { runs?: unknown[] };
  if ((existing.runs?.length ?? 0) > 0 && process.env.REBASIS_DEMO_RESET !== "1") {
    console.error(
      `Refusing demo: ${runLogPath} already holds ${existing.runs!.length} run(s) and the demo would delete it.\n` +
      "Back it up, or re-run with REBASIS_DEMO_RESET=1 to confirm the reset.",
    );
    process.exit(1);
  }
} catch { /* no existing log: fresh demo */ }

process.env.REBASIS_LIVE_SWAP = "0"; // simulator-only, whatever the shell says
process.env.REBASIS_DEMO_PRICE_USD = process.env.REBASIS_DEMO_PRICE_USD ?? "0.30";
await rm(runLogPath, { force: true }); // fresh seeded book for a clean demo

const record = await runOnce("demo");
const d = record.decision;
console.log("Rebasis demo run (simulated slice, nothing swapped on-chain)");
console.log(`  Price: $${record.price.priceUsd} (${record.price.source})`);
console.log(`  Decision: ${d.action.toUpperCase()} — ${d.reason}`);
if (d.action === "harvest") {
  console.log(`  Modelled slice loss: $${d.realisedLossUsd.toFixed(2)} on the ${d.amount} ${d.asset} slice (remainder keeps old basis)`);
  console.log(`  New cost basis for the slice: $${d.newLot?.costPerUnitUsd}/unit`);
}
console.log(`  Swap: ${record.swap?.mode ?? "none"} — ${record.swap?.note ?? ""}`);
console.log(`  Proof tx: ${record.proofTxHash ?? "not anchored (dry/offline run)"}`);
if (record.proofExplorerUrl) console.log(`  Explorer: ${record.proofExplorerUrl}`);
console.log(`  Run log: ${runLogPath}`);
console.log(`  Tax CSV: ${taxCsvPath}`);
console.log("Next: npm start  ->  http://localhost:4173");
