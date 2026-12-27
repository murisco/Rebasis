# Rebasis — Books your crypto losses for tax. You keep the coin.

![Rebasis logo](https://rebasis-production.up.railway.app/logo.webp) <!-- source asset: docs/assets/logo.webp -->

**An autonomous agent on Stellar that books your crypto losses for tax while you keep the coin.** The decision engine is deterministic rules (FIFO + loss threshold + benefit-vs-cost), not an LLM — “AI agent” here means an autonomous on-chain agent with a capped permission, and every decision shows its numbers.

_Renamed Rebasis on 2026-12-26 (repo and primary domain renamed too; the old domain is kept only so earlier links still work)._

🌐 **Live:** https://rebasis-production.up.railway.app · 📦 **Repo:** https://github.com/murisco/Rebasis · ⛓️ **Stellar testnet** · Built for **Stellar Hacks: Full Orbit** (Dec 2026)

You sign one capped permission. Every 30 minutes Rebasis compares what you paid for each purchase lot (FIFO) with today's price. When XLM (the only asset in this build) is down far enough that booking the loss beats the swap cost — using an 18% estimated tax-rate and 0.6% estimated fees+slippage assumption — the agent swaps a capped slice (max 10 XLM; on-chain vault cap 100 XLM) to USDC and straight back, records the realised loss and new cost basis **for that slice only** (the remainder keeps its old basis), and publishes the proof. Not tax advice.

## Proof first

| Item | Value |
|---|---|
| Agent proof (live) | **280 checks, 8 harvests (2 simulated, 6 live testnet, 4 anchored), 0 missed** as of 2026-12-27 13:53 WAT — verify at [`/api/state`](https://rebasis-production.up.railway.app/api/state); refresh at submission. **Accounting separation:** historical records modelled **$268.00 full-lot** loss while only capped 10 XLM slices swapped; the **actual swapped-slice loss is $5.63**. New harvests book only the swapped slice. |
| Soroban vault v3 (testnet, current) | [`CDBDXILPWFFBL4KBQND6NONN7AYIAVDAGBMDOK5CVPCPHSDMSZMPNVH5`](https://stellar.expert/explorer/testnet/contract/CDBDXILPWFFBL4KBQND6NONN7AYIAVDAGBMDOK5CVPCPHSDMSZMPNVH5) — deployed 2026-12-26, WASM `1030c827…2dedf`; **per-depositor ledger + withdraw your own deposit anytime + **harvest swaps directly from the vault** via Soroswap router, atomically** |
| Direct vault swap | Direct-from-vault proof (2026-12-26): vault `CDBDXILP…MPNVH5` sold 10 XLM → 1.1548714 USDC → 9.9400911 XLM back in ONE transaction [`bc484ddc…`](https://stellar.expert/explorer/testnet/tx/bc484ddcd8b13c7ce89d20a40d4ccedcd8268ab59ab3a911a20124397b200572); vault balance 100 → 99.9400911 XLM, depositor credit dropped only by the 0.0599089 XLM spread. No agent-account float. |
| Vault v1 (historical) | [`CBUURFXOXQDRN5TMCSCYN3RY53DDBGQXXB6MOGSQXSEWXQCKAFPJCFOF`](https://stellar.expert/explorer/testnet/contract/CBUURFXOXQDRN5TMCSCYN3RY53DDBGQXXB6MOGSQXSEWXQCKAFPJCFOF) — 2026-12-23, owner-only withdraw flaw found in user testing, emptied in migration (see below) |
| Vault v2 deploy txs | upload [`b72d7c3d…`](https://stellar.expert/explorer/testnet/tx/b72d7c3d39017278fd57e6bd79689559e5b396a3ccc8bb018f4fc07ea4b74820) · create [`aa064e7d…`](https://stellar.expert/explorer/testnet/tx/aa064e7dc5ba61cce8aa29dcaed45063b1b010100f3d82c7af44d5cda4e235ed) · initialize [`c82a4a8d…`](https://stellar.expert/explorer/testnet/tx/c82a4a8d5854e29b66e9617b501998502938904888f235ab31f60d5d1d510e2c) · deposit 100 XLM [`5a302751…`](https://stellar.expert/explorer/testnet/tx/5a3027512abe3f9375771255a747e001c575bc989553e33c8445c1b5d1b133c5) |
| V1→v2 migration | Old vault emptied [`a29f119f…`](https://stellar.expert/explorer/testnet/tx/a29f119f981ebd0a7380446ec3dc53dab51cddd7f3d740836c3c178bad9d509d); user 10 test XLM returned to depositor wallet [`66087991…`](https://stellar.expert/explorer/testnet/tx/66087991052cc2122977448da87d3bae056a7da11b0b51cbbba284ccbc636e5a) |
| On-chain harvest receipt | `record_harvest` v2 [`d2cafbcb…`](https://stellar.expert/explorer/testnet/tx/d2cafbcb9ef00d674fee30885c610a6b92997b6244b865f2a13dc32e367af473) — receipt #0, harvest_count 1 (v1 receipt [`19e68863…`](https://stellar.expert/explorer/testnet/tx/19e68863e1a058edfeb69ff4966aba1beee03c7a6ecd28b07c78693bd05fcdae) historical) |
| Live Soroswap round-trip | 10 XLM → 1.1290183 USDC ([sell](https://stellar.expert/explorer/testnet/tx/09fbf71ed3ab356c9e1d9e6ade2d593d2a08e33fb9fad6bdd7833f1adb9ba672)) → 9.9400916 XLM ([rebuy](https://stellar.expert/explorer/testnet/tx/dc18972b7cb2152a6454d81c0fb6ed7dc07c87ea250b4020bd52e691cdacac5d)), both SUCCESS |
| First unattended harvest | 2026-12-23 14:45 UTC, agent alone: capped 10 XLM slice sold ([tx](https://stellar.expert/explorer/testnet/tx/5429bb96a8eed7dce73082adf590e46db5d06961e2b7fe44b2790eb38bfca7f3)), 9.9400907 XLM rebought ([tx](https://stellar.expert/explorer/testnet/tx/51b2821c54b5589bf3e10bb3c7b76a7df23410c5877d0a2752343ec933c95ade)); $40 modelled full-lot loss ($0.40 on the 10 XLM slice that actually swapped), position kept |
| Personal vault (phone) | Personal vault phone proof (2026-12-26 21:11 WAT): user created own v3 vault [`CDTDSNTG…UUIJTJ`](https://stellar.expert/explorer/testnet/contract/CDTDSNTGCQJ27F6GL727LK7KB6PHT2DRXVGDYN3H2FZRUJ6ZONUUIJTJ) inside Varial, deposited 100 test XLM, saved 100 XLM lot at $0.42; agent harvested directly from that vault in one atomic tx [`af85dfe7…`](https://stellar.expert/explorer/testnet/tx/af85dfe728df3fb220d52d6a4187b81deaf7f06dbe6407e531cfd36a46459db3) — capped 10 XLM slice → 1.1556913 USDC → 9.9400917 XLM back, $16.00 modelled full-lot loss, $1.60 actual swapped-slice loss, receipt #0. **Withdraw proven:** the owner later withdrew their own deposit from this personal vault themselves. Honest note — repeat incident: re-saving the same lot twice re-booked it (receipts #1/#2, plus a residual-fragment harvest, vault 99.8202748 XLM after 3 spreads). Fixed: lot re-save dedupe, same-day slice idempotency, slice-only accounting, regression tests. We do not claim a purchase can never be harvested twice — the remainder legitimately harvests later slices; the same slice cannot re-book. |
| Phone-proven wallet flow | 2026-12-26 inside Varial app browser: Connect Wallet → WalletConnect → deposit **10 test XLM SUCCESS** (tx `96fd6a306bb7…`) |
| Tax CSV | Downloadable live: [`/api/tax.csv`](https://rebasis-production.up.railway.app/api/tax.csv) |
| Tests | Agent/dashboard **77/77** (`npm test`) · Contract **7/7** (`cargo test`) |

## Try it in 2 minutes (no real money)

1. Open https://rebasis-production.up.railway.app — paste any Stellar testnet `G…` address into **Check any Stellar address** in the hero (view-only, no signing; optional bought price estimates the loss), or try the **no-wallet simulator**.
2. Install **Varial Wallet** (formerly Freighter), switch to **Testnet**.
3. Tap **Connect Wallet → WalletConnect → Open wallet app**, approve. Green TESTNET badge appears. The hero button then becomes **Get started →**, which takes you straight to setup.
4. In the wallet section, pick your **🌍 Tax country** first (Step 1 card — instant vs 31-day buyback mode is shown before you add a lot), then tap **Fund with test XLM (Friendbot)** for free test funds.
5. Add a purchase lot (e.g. 100 XLM at $0.42) — see HARVEST/SKIP preview.
6. Deposit **1–10 test XLM**, sign in your wallet, get a tx hash. Check run log + **Tax report** (share/download CSV). **Withdraw my deposit** returns your own credit anytime — proven on a personal vault by the owner. Switch between **My vault / Shared demo vault** anytime from **🏦 Active vault** at the top of the ☰ menu (or ⇄ Switch vault in the vault banner).

Shared demo vault credits every deposit to your address — **withdraw your own deposit yourself anytime** (even while paused); nobody can take your credit. **Create my vault** deploys your own vault where you also own pause.

## Why this fits the judging criteria

- **Working product:** live site, paste-address check and simulator with no wallet, personal vault + direct-from-vault atomic swap + self-withdrawal phone-proven inside Varial, public proof log (280 checks, 0 missed at last refresh).
- **Innovation:** tax-loss harvesting agent is new on Stellar; the twist is a Soroban vault guard — cap/pause/expiry/depositor credit enforced on-chain, and the vault itself swaps atomically via Soroswap. Pattern inspired by Harvo (Solana), fresh code, credited below.
- **Market fit:** real, recurring pain for crypto holders with unrealised losses; global country modes (not one-country framing), records an accountant can actually use, free no-wallet check before any deposit.
- **Code quality:** 77/77 agent/dashboard tests + 7/7 contract tests, deterministic decision engine with idempotency/regression tests for the disclosed repeat-harvest incident, honest modelled-vs-actual accounting, run instructions below.

🎬 **Demo video:** 2:20 explainer (motion graphics + real website + repo) prepared for the DoraHacks submission; public X link is added in the submission form.

## The problem

Crypto holders sitting on unrealised losses pay more tax than they need to. Booking a loss means selling — but they don't want to exit the coin, watch prices all day, or keep tax records by hand. Existing tools are manual, exchange-bound, or ignore country rules (wash-sale / 31-day matching).

## How it works

1. **Deposit + one capped permission.** Funds sit in a Soroban vault; policy caps asset, max per harvest, minimum loss threshold, expiry, owner pause; each depositor withdraws only their own credited balance anytime.
2. **FIFO lots + country modes.** Nigeria / US / Other: instant sell + buyback. UK / Canada / Australia: 31-day delayed buyback. Nigeria losses modelled ring-fenced to digital-asset gains.
3. **Agent checks every 30 minutes**, price source shown for every number.
4. **Harvest only when worth it** — estimated benefit must beat fees + slippage and clear threshold.
5. **Swap out, buy back** per country mode — only the capped slice (≤10 XLM agent cap, 100 XLM on-chain vault cap); position kept, slice gets new cost basis, remainder keeps old basis.
6. **Public proof** — every run logged with reason, price source, tx hash; tax-ready CSV exports booked losses.

## Features

- **Soroban vault guard** — on-chain cap/pause/expiry/agent-only harvest receipts; agent can never exceed signed policy
- **FIFO decision engine (deterministic, not an LLM)** — benefit-vs-cost gate (18% tax-rate / 0.6% cost assumptions), slice-only booking, same-day slice idempotency + lot re-save dedupe, missed-run detection
- **30-minute autonomous agent** — unattended live testnet harvests via Soroswap, hard caps (10 XLM/swap, 4/day, kill switch, fail-closed)
- **Global country modes** — prominent **🌍 Tax country** card at the top of the wallet section (synced in hero/menu/simulator, choice persisted, registration uses the selected country); instant vs 31-day rebuy, per-country CSV notes
- **Any-wallet connect** — WalletConnect apps (Varial/Lobstr/xBull), browser extension, Albedo, labelled view-only fallback; phone + desktop
- **Per-depositor ledger + withdraw own** — deposit credited to your address; withdraw yourself anytime, owner cannot touch your credit
- **Create my vault + agent monitoring** — per-user vault from same WASM, you own pause; deposit + add purchase lot registers vault/owner/lot/country with the server (persisted), agent checks every 30 minutes and **Check my vault now** tests instantly. Shared-vault deposits register the same way. On a ≥10% loss where benefit beats cost and policy is not paused, capped live testnet swap (≤10 XLM slice; 100 XLM on-chain vault cap) **directly from your vault** via the Soroswap router in one atomic transaction, receipt written by the vault itself, slice basis updated (remainder keeps old basis), run-log/CSV proof with modelled vs actual separated
- **Paste-address check + no-wallet simulator** — hero view-only `G…` lookup reads testnet XLM/trustlines with no signing, optional bought price estimates unrealised loss under the selected country mode; plus checks chart and decision explanation with safety checks
- **Holdings auto-read** from Horizon, Friendbot funding, live vault state
- **Tax report + shareable CSV** — plain-English harvest cards with proof links, **📤 Share tax CSV** (iPhone share sheet) / download, plus a public run log (latest 5, Harvests-only filter) with explorer links
- **Clear vault identity** — active-vault banner plus **🏦 Active vault** switcher (My vault / Shared demo vault) at the top of the ☰ menu; connected hero CTA is **Get started →** to Tax country + deposit

## Architecture

```
Wallet (Varial/Lobstr/xBull/Albedo/WalletConnect)
   │ sign deposit / pause / create-vault / withdraw-own
   ▼
Dashboard (Railway) ── /api/state /api/vault /api/tax.csv /api/simulate ──► Judge / user
   │  (rate-limited register/check/vault/Friendbot; no demo-run trigger)
Agent (30-min scheduler, deterministic rules) ── FIFO lots ── price (demo/CoinGecko/Soroswap, labelled)
   │ slice decision: min(100 XLM on-chain cap, 10 XLM agent cap, deposit)
   └──► Soroban vault v3 harvest_swap: vault itself swaps XLM → USDC → XLM
        via Soroswap router, atomically, receipt written by the vault
        (older v2 vaults: disclosed capped agent-account fallback + receipt)
Run log + tax CSV persisted (Railway volume); modelled vs actual slice separated
```

## Safety model

- Signing never leaves your wallet; Rebasis never sees keys
- Vault contract enforces cap, threshold, expiry, pause — even if agent key leaks, policy bounds damage
- Kill switch, daily cap, agent reserve, fail-closed skips
- Every number labelled: real / testnet / demo price / simulated

## Honest limitations

- **Testnet submission, no real funds, XLM only.** Mainnet not launched (gated roadmap below); more assets are roadmap
- **Disclosed demo price** ($0.26) drives seeded lots; live swaps are real testnet transactions
- **Slice accounting:** historical $268.00 is modelled full-lot loss; actual swapped-slice loss is $5.63 (2 simulated, 6 live, 4 anchored of 8 harvests). New harvests book only the slice that swaps; a large lot therefore needs multiple days (daily cap 4 live harvests) to harvest fully
- **Repeat-harvest incident (2026-12-26, disclosed):** re-saving a lot re-booked it twice plus a residual fragment. Fixed with dedupe/idempotency/slice accounting + regression tests; historical records kept and labelled, not rewritten
- **31-day delayed buyback** is modelled and scheduled in code but **not yet proven end-to-end** over a real 31-day wait
- **Assumptions:** 18% estimated marginal tax rate and 0.6% estimated fees+slippage drive the benefit-vs-cost gate; they are estimates, not your actual rate/costs
- **Shared demo vault** is testnet demo book; deposits are self-withdrawable, per-user vault is the product path
- Swap executes **directly from the user's vault** (v3 `harvest_swap`, atomic sell+buyback, slippage floors from on-chain router quotes); older v2 vaults fall back to the disclosed capped agent-account slice + receipt
- Lots user-entered; exchange/CoinGecko cost import is roadmap
- Records and estimates only — **not tax advice**; usability depends on jurisdiction

## Run locally

Requires **Node 24** (`.node-version`; `engines: >=22`).

```bash
git clone https://github.com/murisco/Rebasis.git
cd Rebasis
npm ci             # exact deps from package-lock.json
npm run demo:dry   # simulator-only demo slice (guarded: refuses to reset an existing log without REBASIS_DEMO_RESET=1)
npm start          # dashboard at http://localhost:4173
npm run agent      # 30-minute scheduler
npm test           # 77/77 agent/dashboard tests
# contract: cd contracts/rebasis-vault && cargo test   # 7/7
```

Env vars: see [`.env.example`](.env.example) — complete list of every variable the code reads (network/mainnet gate, vault/agent, Soroswap, live-swap caps, demo price, country, WalletConnect, scheduler, data dir, demo/script flags), no unused entries. Never commit values.

Docs: [`docs/DORAHACKS.md`](docs/DORAHACKS.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/SOROSWAP.md`](docs/SOROSWAP.md) · [`docs/WALLETCONNECT.md`](docs/WALLETCONNECT.md) · [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) · [`docs/MAINNET.md`](docs/MAINNET.md)

## Roadmap — next upgrades

**Next (post-hackathon beta)**
- **Mainnet gated launch** — plan ready in `docs/MAINNET.md`: ~66 XLM budget (~$7.60), caps clamped 10 XLM/swap + 1/day, real CoinGecko price, no demo lots near real funds
- **Real cost-basis import** — CoinGecko/exchange history auto-read, on-chain attestation

**Then**
- **Custom smart account** — no-deposit feel: capped permission inside your own account contract, Harvo-style UX with Soroban guard Harvo lacks
- ~~Atomic round-trip~~ — **done in vault v3** (`harvest_swap`, proven on testnet 2026-12-26)
- **More assets + countries** — tokenized/RWA assets on Stellar, more tax modes with local review
- **Notifications** — harvest alerts, weekly tax summary, revoke reminders

**Later**
- Independent **security audit**, bug bounty, mainnet caps raised gradually
- **Fee model** — small % of booked loss value, only when harvest succeeds; free simulator forever
- Accountant export integrations, multi-wallet household view

## Inspiration

Product pattern — capped permission, autonomous checks, public proof — inspired by Harvo (Solana), CoinGecko Long Tail AI Agents winner. Rebasis is fresh Stellar/Soroban code with an on-chain vault guard and global country modes. No Harvo code used.

## Licence

MIT
