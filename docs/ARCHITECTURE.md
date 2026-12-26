# Rebasis architecture

## Components

1. **Soroban vault** (`contracts/rebasis-vault`)
   - Depositors fund the asset token (SAC); each deposit is credited to its sender in a per-depositor ledger (`depositor_balance` / `withdraw_own`, works while paused, cannot exceed own credit).
   - Policy = one capped permission: agent address, max amount per harvest,
     minimum loss threshold (bps), expiry. Owner can pause and withdraw only own credit plus unallocated funds — never another depositor's credit.
   - `harvest_swap` (v3, current) is agent-only, enforces pause/expiry/cap (100 XLM on-chain)/depositor-credit on-chain, and swaps directly from the vault through the Soroswap router atomically (sell+buyback in one transaction, slippage floors, exact-transfer authorization), writing its own receipt. Proven on testnet 2026-12-26 (`bc484ddc…`, personal vault `af85dfe7…`). `record_harvest` remains for older v2 vaults, which use the disclosed capped agent-account fallback. Personal-vault withdraw-own is proven by the owner.
2. **Agent worker** (`agent/src`)
   - `fifo.ts` — pure FIFO decision engine (tested, deterministic rules — not an LLM). Books only when loss clears threshold and estimated benefit (18% assumed tax rate) beats estimated fees + slippage (0.6% assumed). Slice accounting: decision/book/CSV cover only the slice that swaps — min(100 XLM on-chain cap, 10 XLM agent cap, deposit); remainder keeps old basis, slice rebuy gets new basis.
   - `price.ts` — price-source abstraction with fallback (disclosed demo
     price → CoinGecko → Soroswap `GET /price`), fail-closed: no valid
     price, no harvest. Every quote carries its source.
   - `soroswap.ts` — Soroswap Aggregator API adapter: quote → build → sign
     → send on testnet, dry-run by default, live only with
     `REBASIS_LIVE_SWAP=1` + API key + agent secret in env. Mainnet is
     refused in code. See `docs/SOROSWAP.md`.
   - `scheduler.ts` — `npm run agent`: 30-minute loop, run-log append,
     missed-run detection, overlap guard. `run-once.ts` / `user-vaults.ts`
     add a same-day slice idempotency key + lot re-save dedupe so the same
     slice cannot re-book (disclosed 2026-12-26 repeat incident, fixed);
     remainder slices may harvest on later days under the daily cap (4).
     A failed swap never books a loss (fail-closed).
   - `stellar.ts` — anchors each run's SHA-256 hash in a Stellar testnet
     transaction memo from a throwaway Friendbot account (demo proof).
   - `proof.ts` — honest proof accounting: modelled full-lot vs actual
     swapped-slice loss, simulated/live/anchored counts. Historical records
     are labelled, never rewritten.
   - `store.ts` — run log JSON + tax-ready CSV export (status, swap_amount,
     actual proceeds, modelled vs actual slice loss per row).
   - `npm run agent` runs the 30-minute loop locally; on Railway the
     scheduler runs in-process (`REBASIS_RUN_AGENT=1`). `npm run agent:once`
     runs a single check. XLM only in this build; 31-day buyback is
     modelled/scheduled but not yet proven over a real 31-day wait.
3. **Dashboard** (`dashboard/`) — static page + tiny Node server. Shows lots,
   unrealised PnL, modelled vs actual slice losses, every agent run with
   reason/status/proof link, and a simulator-only demo (no demo-run trigger
   endpoint — removed in the audit fix). Register/check/vault/Friendbot are
   rate-limited, manual checks have a cooldown, registration cannot
   overwrite country/owner, security headers + unknown-route 404.

## Global country modes

- FIFO is the default cost-matching method.
- Digital-asset losses are ring-fenced: they offset digital-asset gains only.
- Swaps count as disposals, which is exactly what a harvest books.
- CSV carries method, price source, proof tx, status, swap amount, actual proceeds, and modelled vs actual slice loss per row.
- Rebasis records and estimates; it does not give tax advice. Users confirm
  their position with a tax professional.

## Security boundaries

- Testnet only in this build; no mainnet spend.
- Agent key can only call the capped harvest function; owner pause, depositor self-withdraw
  always available. Agent secret lives in env/secret store, never in git.
- Demo keys are generated in memory, Friendbot-funded, never printed/committed.
- Price failures fail closed: no valid price, no action.
