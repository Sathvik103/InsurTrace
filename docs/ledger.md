# The ledger

## What it does, and what it doesn't

When a claim check is saved, the API stores it in Postgres and computes a SHA-256 fingerprint of
the record. That fingerprint (never the record, never personal details) goes to an integrity log.
Verifying later recomputes the fingerprint and compares: a match means the record has not been
edited since it was saved. There are two kinds of log:

- **Hash chain** (the default, used in production). An append-only table, `integrity_log`, in the app
  database. Each entry's hash covers the previous entry's hash, and triggers block updates and
  deletes. Editing a record, or an entry in the log, is detected. It is run by one party, so someone
  with full control of the database could rebuild the entire chain; only a receipt (entry hash)
  kept elsewhere would expose that. It is not a blockchain.
- **Hyperledger Fabric** (optional). The same fingerprints on a multi-peer ledger, for when several
  organisations need to trust the log without trusting us. Runs locally today.

It does **not** prove that what the record describes happened, and it is not connected to any
insurer.

## Record states

| State | Meaning |
|---|---|
| `COMMITTED` | Fingerprint in the log, with a receipt or transaction ID |
| `PENDING` | Ledger unreachable; retry later with `POST /api/v1/claims/{id}/ledger/retry` |
| `FAILED` | Ledger rejected the transaction; can be retried the same way |
| `MOCK` network | Sample data in the demo sandbox; never shown as anchored |

Retrying is safe: a committed record is never anchored twice, and a record that changed since it
was saved is not anchored at all.

## How the API reaches the ledger

`backend/services/fabric_adapter.py` picks a mode from `FABRIC_MODE`:

- `gateway`: HTTPS calls to `backend/blockchain/gateway` (Node.js, Express, fabric-network),
  authenticated with `GATEWAY_API_KEY`
- `local_wsl`: the Fabric `peer` command line inside WSL, for development on Windows
- `hash_chain`: the append-only table (`backend/services/hash_chain.py`, `database/migrations/004_integrity_log.sql`)
- `disabled`: ledger off; records stay `PENDING`
- `auto`: gateway if `GATEWAY_URL` is set, otherwise the hash chain

Chaincode (`backend/blockchain/chaincode/VehicleHistory.js`, JavaScript): `RecordEvent`,
`GetVehicleHistory`, `VerifyEvent`.

## Running the test network locally (WSL with Docker)

```bash
cd backend/blockchain
./install-fabric.sh        # downloads the Fabric binaries and samples (not committed)
./run_network.sh           # two peers, a Raft orderer and CAs, channel "mychannel"
./deploy_chaincode.sh      # installs the VehicleHistory chaincode as "vehicle"
./test_tx.sh               # one test transaction
```

Then run the API with `FABRIC_MODE=local_wsl` and save a claim check: it should come back `COMMITTED`.
Live ledger tests: `FABRIC_TESTS=1 python -m pytest -m fabric`.

After WSL has been idle, the orderer needs a few seconds to elect a leader; the client retries,
and if it still can't write, the record is left `PENDING` for a later retry.

## Connecting Fabric to production

The hosted API can't reach a network inside your own machine. Run the peers and the gateway on a
server the API can reach (for example a small Linux VM, with the gateway behind HTTPS), then set
`GATEWAY_URL` (https only) and `GATEWAY_API_KEY` on Render. Keep wallets, certificates and keys
out of git; `.gitignore` already excludes them.
