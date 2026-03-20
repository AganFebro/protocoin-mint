# Tempo PRC Minter

Utilities for minting the Tempo TIP-20 coin through:

- a continuous mint script
- a batch submit CLI for existing payment tx hashes
- a browser UI for submit-only batches

## Files

- `scripts/mint-tip20-tempo.mjs`: full mint loop
- `scripts/submit-mint-batch.mjs`: submit existing tx hashes from a text file
- `submit-mint-batch.html`: browser UI for submit-only batches

## Requirements

- Node.js 18+
- npm

Install dependencies:

```bash
npm install
```

## Environment

Create `.env` from `.env.example`.

```env
PRIVATE_KEY=0xYOUR_PRIVATE_KEY
TEMPO_RPC_URL=https://tempo-mainnet.g.alchemy.com/v2/3RIw80-CVE-w_yDLbtq3UkyhEg8PwZa-
MINT_ENDPOINT=https://pr0t0c0in.up.railway.app/api/mint
QUOTED_PRICE=0.1
SUBMIT_RETRY_MS=75
```

Variable notes:

- `PRIVATE_KEY`: required for the full mint script
- `TEMPO_RPC_URL`: RPC used by your local script when sending the USDC.e payment
- `MINT_ENDPOINT`: mint API endpoint
- `QUOTED_PRICE`: used by submit-only tools
- `SUBMIT_RETRY_MS`: delay between submit retries

## Full Mint Script

Run:

```bash
npm run mint
```

What it does:

1. requests a mint quote from the endpoint
2. sends the quoted USDC.e payment on Tempo
3. extracts the payment tx hash
4. submits `{ walletAddress, txHash, quotedPrice }`
5. retries submission until it succeeds
6. starts the next mint cycle only after the previous one finishes successfully

Important behavior:

- it does not start another mint while the current mint is still retrying submission
- if submission never succeeds, the script stays on that mint and keeps retrying
- the mint server verifies the payment with its own backend RPC; your local `TEMPO_RPC_URL` does not override that server-side check

## Batch Submit Existing Tx Hashes

Use this when the payment txs already exist and you only want to submit them for mint finalization.

Create a text file with one tx hash per line, then run:

```bash
npm run submit-batch -- ./tx-hashes.txt
```

Batch submit behavior:

- processes hashes sequentially
- ignores blank lines
- ignores lines starting with `#`
- retries each hash until success before moving to the next one
- uses `QUOTED_PRICE` from `.env`

## Browser UI

Open `submit-mint-batch.html` in a browser.

Use it when you want a simple submit-only interface without using the CLI.

What the UI supports:

- wallet address input
- quoted price input
- retry delay input
- paste tx hashes directly
- upload a `.txt` file
- sequential submit with retry
- stop button
- live progress log

Important:

- the UI does not use your private key
- the UI does not send the payment transaction
- it only submits `{ walletAddress, txHash, quotedPrice }`

## Example Flows

Full mint flow:

1. run `npm run mint`
2. script requests quote
3. script sends USDC.e payment
4. script submits tx hash
5. script retries until accepted
6. script starts the next mint

Submit-only flow:

1. collect payment tx hashes
2. set `QUOTED_PRICE`
3. run `npm run submit-batch -- ./tx-hashes.txt`
4. wait for each hash to be accepted

## Troubleshooting

`Payment sent: undefined`

- this means the script failed to extract a real tx hash from the transfer result
- the current script already guards against this and should now throw instead of silently retrying with an empty hash

`Payment required` after payment was already sent

- this usually means the submit payload was missing or had an invalid `txHash`, or the server still has not accepted the payment yet
- the full mint script and batch submit script both retry submission automatically

Server-side rate limit errors during submit

- increase `SUBMIT_RETRY_MS` to `100` or `150`
- this only changes your retry spacing, not the server's backend RPC

## Scripts

```bash
npm run mint
npm run submit-batch -- ./tx-hashes.txt
```
