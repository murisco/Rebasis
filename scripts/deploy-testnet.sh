#!/usr/bin/env bash
# Deploy Rebasis vault to Stellar testnet. Requires: stellar CLI, funded
# testnet identities "rebasis-owner" and "rebasis-agent" (Friendbot).
# Testnet only. Never use mainnet keys here.
set -euo pipefail
cd "$(dirname "$0")/.."
WASM=contracts/rebasis-vault/target/wasm32v1-none/release/rebasis_vault.wasm
OWNER=$(stellar keys address rebasis-owner)
AGENT=$(stellar keys address rebasis-agent)
NATIVE_SAC=CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC
CONTRACT_ID=$(stellar contract deploy --wasm "$WASM" --source rebasis-owner --network testnet)
echo "Contract ID: $CONTRACT_ID"
stellar contract invoke --id "$CONTRACT_ID" --source rebasis-owner --network testnet -- \
  initialize --owner "$OWNER" --token "$NATIVE_SAC" --agent "$AGENT" \
  --max_per_harvest 1000000000 --threshold_bps 1000 --expiry 1798761600
stellar contract invoke --id "$CONTRACT_ID" --source rebasis-owner --network testnet -- \
  deposit --from "$OWNER" --amount 1000000000
stellar contract invoke --id "$CONTRACT_ID" --source rebasis-agent --network testnet -- \
  record_harvest --agent "$AGENT" --amount 1000000000 --proceeds_usdc 300000000 \
  --loss_booked 120000000 --price_scaled 3000000 --lot_ref lot001
echo "Done. Put CONTRACT_ID in README proof table and .env (names only in git)."
