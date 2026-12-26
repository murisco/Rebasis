# Rebasis judge demo (2 minutes)

No real money. No keys to provide. Stellar testnet only.

Requires Node 24.

```bash
npm ci
npm run demo:dry   # simulator-only, guarded reset (REBASIS_DEMO_RESET=1 to reset an existing log)
npm start
# open http://localhost:4173
```

## What happens

1. The book is seeded with two FIFO XLM lots: 1,000 @ $0.42 and 500 @ $0.38.
2. The demo price is a disclosed $0.30 (first lot down ~29%).
3. The agent checks the capped policy (10 XLM agent slice, 100 XLM on-chain
   vault cap, threshold 10%), decides **HARVEST**, and books only the slice:
   $1.20 modelled loss on 10 XLM. The 990 XLM remainder keeps its $0.42
   basis; the slice rebuy lot gets the new $0.30 basis. Nothing swaps
   on-chain in the demo (simulated, disclosed).
4. The run record's hash is anchored in a real Stellar testnet transaction;
   the demo prints the explorer link.
5. `data/run-log.json` holds the public proof log; `data/tax-export.csv`
   holds the tax-ready row (FIFO, price source, proof tx).

## What is mocked / disclosed

- Demo price ($0.30) and seeded lots are disclosed demo data.
- Demo swap execution is simulated; live Soroswap testnet swaps (direct
  from vault v3, atomic) are proven separately — see README proof table.
- Proof anchoring is real testnet. Vault v3 is deployed on testnet.
- Tax figures are estimates for decision-making, not tax advice.
