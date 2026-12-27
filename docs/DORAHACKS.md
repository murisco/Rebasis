# DoraHacks submission draft — Stellar Hacks: Full Orbit

![Rebasis logo](https://rebasis-production.up.railway.app/logo.webp) <!-- source asset: docs/assets/logo.webp -->

> Draft only. Do not submit until Opeyemi approves the exact submission.
> Proof numbers refreshed from live `/api/state` on 2026-12-26 evening (221 checks / 8 harvests);
> refresh again at submission time.
> Deadline: 29 December 2026, 21:00 WAT.

## Title

Rebasis — Books your crypto losses for tax. You keep the coin.

## One-liner

An autonomous agent on Stellar that books your crypto losses for tax while you keep
the coin: one capped permission, FIFO lot checks every 30 minutes, a capped-slice swap to
USDC and straight back when a loss is worth booking, and public proof of
every run. The decision engine is deterministic rules, not an LLM.

## Description

Most holders sit on unrealised losses that could offset their taxable gains,
but booking them means watching prices, doing FIFO lot maths, and swapping
out and back by hand — so nobody does it. Rebasis does that one job
autonomously on Stellar.

**How it works**

1. You deposit into a Soroban vault and sign one capped permission: allowed
   asset, max amount per harvest, minimum loss threshold, expiry, and an
   owner kill switch (pause/withdraw anytime). The agent can never exceed
   the cap — the vault enforces it on-chain.
2. Every 30 minutes the agent compares your FIFO purchase lots with the
   current price (every number shows its source: CoinGecko, Soroswap, or a
   disclosed demo price).
3. When a lot is down beyond your threshold and the estimated tax benefit
   (18% assumed marginal rate) beats estimated fees + slippage (0.6%
   assumed), the agent swaps a capped slice — min(100 XLM on-chain vault
   cap, 10 XLM agent cap, your deposit) — XLM to USDC and straight back via
   Soroswap, directly from your vault in one atomic transaction (v3). You
   keep the coin; only that slice's loss is realised and only that slice
   gets a new cost basis. The remainder keeps its old basis.
4. Every run — harvest or skip — is published in a proof log with price
   source, decision reason and Stellar transaction hash. Booked losses
   export to a tax-ready CSV.

**Why Stellar / why now**

- Soroban policy vault = a capped, revocable agent permission enforced
  on-chain, not a blank-cheque API key.
- Fast, cheap Stellar swaps make small, frequent harvests economical.
- Global country modes: Nigeria / United States / Other use instant
  sell + buyback; United Kingdom / Canada / Australia use 31-day delayed
  buyback with a scheduled rebuy record. Nigeria mode models FIFO with
  losses ring-fenced against digital-asset gains. The CSV carries method,
  country, rebuy mode, price source and proof tx per row. Not tax advice.

**Try it (no real money, no keys)**

Requires Node 24 (`.node-version`).

```bash
git clone https://github.com/murisco/Rebasis.git && cd Rebasis
npm ci
npm run demo   # simulator-only: modelled $1.20 loss on the capped 10 XLM slice, proof anchored on testnet (guarded reset)
npm start      # dashboard + public proof page
npm test       # 77/77 agent/dashboard tests (contract: cargo test, 7/7)
npm run agent  # 30-minute scheduler loop with missed-run detection
```

## Judge test procedure — try it in 2 minutes (wallet connect)

Live site: https://rebasis-production.up.railway.app — testnet only, no real money.

1. **Install Varial Wallet (formerly Freighter), switch to Testnet.** Freighter is now **Varial Wallet** — same wallet, new name. On a computer, install the [Varial Wallet extension](https://www.freighter.app/), create a wallet, then Varial → Settings → Network → **Testnet**. Rebasis refuses mainnet. **On a phone:** install the Varial Wallet app, create a wallet, switch it to **Testnet**, then tap Connect Wallet → WalletConnect → Open wallet app and approve. The hero also has a prominent **Check any Stellar address** view-only lookup: paste a testnet `G…` address, read XLM/trustlines with no signing, and optionally enter a bought price for a country-mode loss estimate.
2. **Connect.** On the live site tap **Connect Wallet** and pick your preference — WalletConnect (wallet app), Browser wallet, Albedo, or view-only fallback — then approve in your wallet. You should see your address with a green **TESTNET** badge next to the live vault balance. Signing never leaves your wallet.
3. **Fund free test XLM.** Tap **"Fund with test XLM (Friendbot)"** in the wallet panel. Friendbot sends free testnet XLM to your address and your balance refreshes (already-funded accounts are detected and not re-funded).
4. **Add a purchase lot.** Enter e.g. **100 XLM bought at $0.42** in "Add a purchase lot". Rebasis previews your unrealised loss at the disclosed demo price and whether the agent would HARVEST or SKIP.
5. **Deposit a small amount.** Deposit e.g. **1–10 test XLM**, sign in your wallet, and you get a transaction hash with a Stellar Expert link; the vault balance updates live.
6. **Check the proof.** The agent run log shows `live-testnet` sell + rebuy hashes, the on-chain section links the vault contract, and booked losses export to the tax-ready CSV (`data/tax-export.csv`).

Honest notes: shared demo vault v3 on Stellar testnet — every deposit is credited to the depositor on-chain and withdrawable by that depositor themselves anytime (even while paused); owner cannot take another depositor's credit. Testnet only, never real funds. The book uses a disclosed demo XLM price; live Soroswap testnet swaps are capped at 10 XLM per harvest. Estimates only — not tax advice.

## Proof

| Item | Value |
|---|---|
| Live demo URL | https://rebasis-production.up.railway.app — live, agent running every 30 min |
| GitHub repo | https://github.com/murisco/Rebasis |
| Soroban vault contract (testnet) | [`CDBDXILPWFFBL4KBQND6NONN7AYIAVDAGBMDOK5CVPCPHSDMSZMPNVH5`](https://stellar.expert/explorer/testnet/contract/CDBDXILPWFFBL4KBQND6NONN7AYIAVDAGBMDOK5CVPCPHSDMSZMPNVH5) — v3 deployed 2026-12-26, WASM hash `1030c827…2dedf`, per-depositor ledger + withdraw_own + harvest_swap direct-from-vault; v2 `CAZEX3YV…M7ESI` superseded same day; v1 `CBUURFXO…JCFOF` historical, emptied in migration, user 10 test XLM returned tx `66087991…` |
| Direct vault swap | Direct-from-vault proof (2026-12-26): vault `CDBDXILP…MPNVH5` sold 10 XLM → 1.1548714 USDC → 9.9400911 XLM back in ONE transaction [`bc484ddc…`](https://stellar.expert/explorer/testnet/tx/bc484ddcd8b13c7ce89d20a40d4ccedcd8268ab59ab3a911a20124397b200572); vault balance 100 → 99.9400911 XLM, depositor credit dropped only by the 0.0599089 XLM spread. No agent-account float. |
| Vault deploy txs (testnet) | upload [`dd417a7d…7d6ee`](https://stellar.expert/explorer/testnet/tx/dd417a7de4443953aa42096388ea160716d83c8a1ce3b23e2917202a7d77d6ee) · create [`dbb5f243…16287`](https://stellar.expert/explorer/testnet/tx/dbb5f243ead2069738d0314e50fe964da42b5b6ae054fe01cdb31e6685816287) · initialize [`3ec1e941…8b210`](https://stellar.expert/explorer/testnet/tx/3ec1e94155cd9290251ca7da701e3861adda2fbebce2d51e43280c2cc068b210) · deposit 100 XLM [`20a95403…079a0`](https://stellar.expert/explorer/testnet/tx/20a9540380f069d3a3deb549eccaf30d793b28fda7a7c0b26502f240499079a0) |
| On-chain harvest receipt | record_harvest [`19e68863…fcdae`](https://stellar.expert/explorer/testnet/tx/19e68863e1a058edfeb69ff4966aba1beee03c7a6ecd28b07c78693bd05fcdae) — receipt #0, verified by simulation: balance 100 XLM, harvest_count 1, total_loss_booked 120000000 (`data/deployment-testnet.json`) |
| Demo harvest (simulated swap, disclosed) | Historical: $120.00 modelled full-lot loss on 1,000 XLM, nothing swapped. Current demo books only the capped 10 XLM slice ($1.20 modelled at $0.30 demo price) |
| Proof-anchor tx (testnet) | Generated by `npm run demo` (throwaway testnet account, run-log hash in tx memo); live proof is the run log + swap hashes below |
| Soroswap testnet sell / rebuy tx | ✅ Live 2026-12-23: 10 XLM → 1.1290183 USDC [sell](https://stellar.expert/explorer/testnet/tx/09fbf71ed3ab356c9e1d9e6ade2d593d2a08e33fb9fad6bdd7833f1adb9ba672) → 9.9400916 XLM [rebuy](https://stellar.expert/explorer/testnet/tx/dc18972b7cb2152a6454d81c0fb6ed7dc07c87ea250b4020bd52e691cdacac5d), both SUCCESS |
| Agent runs / missed runs | **221 checks, 8 harvests (2 simulated, 6 live testnet, 4 anchored), 0 missed** as of 2026-12-26 23:47 WAT (live `/api/state`); refresh at submission. Historical **$268.00 modelled full-lot** loss vs **$5.63 actual swapped-slice** loss — separated on site, in `/api/state` proof and in the CSV (`status,swap_amount,actual_proceeds_usdc,modelled_full_lot_loss_usd,actual_swapped_slice_loss_usd`) |
| Personal vault (phone) | Personal vault phone proof (2026-12-26 21:11 WAT): user created own v3 vault [`CDTDSNTG…UUIJTJ`](https://stellar.expert/explorer/testnet/contract/CDTDSNTGCQJ27F6GL727LK7KB6PHT2DRXVGDYN3H2FZRUJ6ZONUUIJTJ) inside Varial, deposited 100 test XLM, saved 100 XLM lot at $0.42; agent harvested directly from that vault in one atomic tx [`af85dfe7…`](https://stellar.expert/explorer/testnet/tx/af85dfe728df3fb220d52d6a4187b81deaf7f06dbe6407e531cfd36a46459db3) — capped 10 XLM slice → 1.1556913 USDC → 9.9400917 XLM back, $16.00 modelled full-lot / $1.60 actual slice loss, receipt #0. Owner later withdrew their own deposit from this personal vault themselves — withdraw proven. Repeat incident disclosed: re-saving the same lot twice re-booked it (receipts #1/#2 + residual fragment); fixed with dedupe, same-day slice idempotency and slice-only accounting + regression tests. No claim that a purchase can never harvest twice — remainder slices harvest on later days. |
| Tests | Agent 77/77 (`npm test`); contract 7/7 (`cargo test`, soroban-sdk 25) |
| Testnet owner account | `GDOQR27Q3H7AQ46PWCBPMIFA7ULWFPXWC55KBQV3RX6OT2NZMO2RNZJP` |
| Testnet agent account | `GDH2636GEZKFSOU6MRDLTVE6DY3DE5NOMCGQT4X7OREZ5AS3YESQMRJF` |

**Wallet connect (any preference):** one Connect button → picker with
WalletConnect (Varial/Lobstr/xBull and other Stellar wallet apps — **enabled on the live site**; `docs/WALLETCONNECT.md`), Browser wallet, Albedo, and labelled view-only fallback.
Unified signing for deposit/pause/create-vault. Phone-proven 2026-12-26: connected inside the Varial app browser (WalletConnect `wc-redirect` deep link) and deposited 10 test XLM, SUCCESS (tx `96fd6a306bb7…`); success toast now pops up in view and the approve toast dismisses on settle. Also: auto-read holdings, per-user vault with agent monitoring (register deposit+lot, 30-min checks, Check my vault now, capped swap + vault receipt)
creation from the same WASM, no-wallet sample simulator, checks chart, and
rules-based decision explanations with safety checks.

## Honest limitations

- **Testnet submission.** Mainnet is not launched; gated roadmap code is default-off (`docs/MAINNET.md`) and the live site/agent run testnet only. No real funds have moved.
- **Swap execution:** Soroswap quote → build → sign → send is live on
  testnet (see Proof: manual round-trip plus unattended Railway harvests
  on 2026-12-23), hard-capped at 10 XLM per harvest and 4 live harvests
  per day, with a kill switch and fail-closed SKIP if config is missing.
  The dashboard book still uses a disclosed demo price, so booked-loss
  amounts are demo-priced while the swap transactions are real testnet.
- **Vault v3:** deployed on Stellar testnet (see Proof); `harvest_swap`
  swaps directly from the vault via the Soroswap router atomically
  (cross-contract call inside the vault — done and proven, tx `bc484ddc…`
  and personal-vault tx `af85dfe7…`). Older v2 vaults use the disclosed
  capped agent-account fallback + receipt.
- **Slice/daily-cap limit:** only ≤10 XLM books per harvest and ≤4 live
  harvests/day, so a large lot harvests over multiple days; historical
  $268 modelled vs $5.63 actual slice (above).
- **XLM only; 31-day mode unproven end-to-end** over a real 31-day wait
  (modelled + scheduled in code, buyback path unit-tested).
- **Assumptions:** 18% tax rate / 0.6% swap cost in the benefit gate.
- **Demo data:** seeded lots and the disclosed demo price ($0.30 initially,
  later $0.26 to simulate a further drop) are disclosed.
- **Tax:** Rebasis records and estimates; it is not tax advice. Whether a
  booked loss is usable depends on jurisdiction, wash-sale/cooldown rules
  and the user's gains. Country modes are simplified models (instant vs
  31-day rebuy), not rulings.
- **Price/cost-basis trust:** lots are user-entered in this build; exchange
  import and on-chain cost-basis attestation are roadmap items.

## Inspiration / originality

The product pattern — capped permission, autonomous periodic checks, public
proof of every run — is inspired by Harvo (Solana), winner of the CoinGecko
Long Tail AI Agents track. Rebasis is fresh code built during this
hackathon for Stellar/Soroban with global country modes. No Harvo
code was used.

## Roadmap

Atomic round-trip: **done (vault v3, proven)**. Next: mainnet gated launch (~66 XLM budget, 10 XLM/swap + 1/day caps, real price, docs/MAINNET.md) → CoinGecko/exchange cost import → custom smart account (no-deposit feel) → more assets/countries → notifications → audit → fee model (% of booked loss, success only).

- First **unattended** live Railway harvest 2026-12-23 14:45 UTC: agent harvested at disclosed demo price $0.26, capped slice 10 XLM sold ([sell tx](https://stellar.expert/explorer/testnet/tx/5429bb96a8eed7dce73082adf590e46db5d06961e2b7fe44b2790eb38bfca7f3)) and 9.9400907 XLM rebought ([rebuy tx](https://stellar.expert/explorer/testnet/tx/51b2821c54b5589bf3e10bb3c7b76a7df23410c5877d0a2752343ec933c95ade)), both SUCCESS; $40 modelled full-lot loss ($0.40 actual on the 10 XLM slice), position kept.


> **On a phone?** Tap Connect Wallet → WalletConnect and approve in Varial/Lobstr/xBull (Testnet). WalletConnect is enabled on the live site; Browser wallet, Albedo and view-only also work.


---

## Final submission pack — exact DoraHacks fields (prepared 2026-12-27)

> Do not submit or upload publicly until Opeyemi approves the exact final submission and video destination.

| Field | Exact value |
|---|---|
| Project / BUIDL title | Rebasis |
| Tagline | Books your crypto losses for tax. You keep the coin. |
| One-liner | An autonomous agent on Stellar that books your crypto losses for tax while you keep the coin. |
| Live demo | https://rebasis-production.up.railway.app |
| GitHub | https://github.com/murisco/Rebasis |
| Demo video | PENDING PUBLIC LINK — local file `rebasis-explainer-v3.mp4` (136s, 1280×720, 11.5 MB, voiceover + captions, actual website screen recording). Upload options below; do not paste a local path into DoraHacks. |
| Logo | `docs/assets/logo.webp` (256×256 WebP, loop-R) / live https://rebasis-production.up.railway.app/logo.webp |
| Screenshots | `docs/assets/screenshots/shot-5.jpg`, `shot-35.jpg`, `shot-65.jpg`, `shot-95.jpg`, `shot-125.jpg` (frames from explainer v3: hero, simulator, wallet/vault, run log/tax, GitHub) |
| Categories / tags (pick closest offered) | AI Agents · DeFi · Payments/Finance · Tax · Stellar · Soroban · Soroswap · WalletConnect |
| Team | Muritala Ajibade (Opeyemi) — solo entrant, GitHub `murisco`. Add DoraHacks profile/team members exactly as registered; do not invent teammates. |
| Network | Stellar testnet only; no real funds; mainnet not launched |
| Current vault contract | `CDBDXILPWFFBL4KBQND6NONN7AYIAVDAGBMDOK5CVPCPHSDMSZMPNVH5` |
| Personal vault proof | `CDTDSNTGCQJ27F6GL727LK7KB6PHT2DRXVGDYN3H2FZRUJ6ZONUUIJTJ` |
| Key txs | Direct vault swap `bc484ddcd8b13c7ce89d20a40d4ccedcd8268ab59ab3a911a20124397b200572`; personal-vault harvest `af85dfe728df3fb220d52d6a4187b81deaf7f06dbe6407e531cfd36a46459db3`; Soroswap sell `09fbf71ed3ab356c9e1d9e6ade2d593d2a08e33fb9fad6bdd7833f1adb9ba672`; rebuy `dc18972b7cb2152a6454d81c0fb6ed7dc07c87ea250b4020bd52e691cdacac5d`; first unattended sell `5429bb96a8eed7dce73082adf590e46db5d06961e2b7fe44b2790eb38bfca7f3`, rebuy `51b2821c54b5589bf3e10bb3c7b76a7df23410c5877d0a2752343ec933c95ade` |
| Live proof at pack time | 221 checks, 8 harvests (2 simulated, 6 live testnet, 4 anchored), 0 missed, last run 2026-12-26 23:47 WAT; $268.00 modelled full-lot vs $5.63 actual swapped-slice; refresh from `/api/state` immediately before submitting |
| Tests | 77/77 agent/dashboard, 7/7 contract |

### Description to paste

Use the **Description** section above verbatim, then append:

**Proof:** 221 agent checks, 8 harvests (2 simulated, 6 live Stellar testnet, 4 anchored), 0 missed runs at pack time — refresh before submitting. Historical accounting is separated honestly: $268.00 modelled full-lot loss versus $5.63 actual swapped-slice loss, because live swaps are capped at 10 XLM per harvest. Current Soroban vault: `CDBDXILPWFFBL4KBQND6NONN7AYIAVDAGBMDOK5CVPCPHSDMSZMPNVH5`. Direct-from-vault atomic swap proof: `bc484ddcd8b13c7ce89d20a40d4ccedcd8268ab59ab3a911a20124397b200572`. Personal-vault phone proof: `af85dfe728df3fb220d52d6a4187b81deaf7f06dbe6407e531cfd36a46459db3`. Testnet only, XLM only, disclosed demo price, not tax advice.

### Video upload options (approval required)

1. **YouTube unlisted (recommended):** upload `rebasis-explainer-v3.mp4`, title “Rebasis — Stellar Hacks: Full Orbit demo”, description with live site + GitHub + testnet honesty, paste unlisted link into DoraHacks. Judges need no account.
2. **DoraHacks direct upload** if the form accepts MP4 (11.5 MB): avoids a second platform, but confirm playback in preview.
3. **Vimeo / Loom public link:** acceptable fallback; check no login wall.
4. Do not use an expiring file-host link as the only copy.

### Submission checklist

- [ ] Refresh proof from https://rebasis-production.up.railway.app/api/state and update every number in form + README + this file
- [ ] Open live site, GitHub, contract and every tx link in a private/incognito window
- [ ] Upload explainer v3 to approved destination; test link logged out; paste into form
- [ ] Upload logo `docs/assets/logo.webp` and screenshots from `docs/assets/screenshots/`
- [ ] Paste title/tagline/one-liner/description/categories/team exactly as above
- [ ] Confirm form says Stellar **testnet**, XLM only, demo price disclosed, not tax advice
- [ ] Confirm repo is public, README run instructions + env names present, no secrets
- [ ] Opeyemi previews and approves exact submission
- [ ] Submit before 29 Dec 2026 21:00 WAT; screenshot confirmation + save BUIDL URL
- [ ] After submitting, verify BUIDL page links/video/logo render correctly
