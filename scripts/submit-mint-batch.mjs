import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { privateKeyToAccount } from 'viem/accounts'

const DEFAULT_MINT_ENDPOINT = 'https://pr0t0c0in.up.railway.app/api/mint'
const DEFAULT_QUOTED_PRICE = 0.1
const DEFAULT_SUBMIT_RETRY_MS = 75

async function main() {
  const privateKey = process.env.PRIVATE_KEY
  if (!privateKey) {
    throw new Error('Missing PRIVATE_KEY in .env')
  }

  const txFile = process.argv[2]
  if (!txFile) {
    throw new Error('Usage: node scripts/submit-mint-batch.mjs <tx-hashes.txt>')
  }

  const account = privateKeyToAccount(privateKey)
  const mintEndpoint = process.env.MINT_ENDPOINT ?? DEFAULT_MINT_ENDPOINT
  const quotedPrice = Number(process.env.QUOTED_PRICE ?? DEFAULT_QUOTED_PRICE)
  const submitRetryMs = Number(process.env.SUBMIT_RETRY_MS ?? DEFAULT_SUBMIT_RETRY_MS)
  const txHashes = await loadTxHashes(txFile)

  if (!Number.isFinite(quotedPrice)) {
    throw new Error(`Invalid QUOTED_PRICE: ${process.env.QUOTED_PRICE}`)
  }

  if (!Number.isFinite(submitRetryMs) || submitRetryMs < 0) {
    throw new Error(`Invalid SUBMIT_RETRY_MS: ${process.env.SUBMIT_RETRY_MS}`)
  }

  console.log(`Wallet: ${account.address}`)
  console.log(`Mint endpoint: ${mintEndpoint}`)
  console.log(`Quoted price: ${quotedPrice}`)
  console.log(`Submit retry delay: ${submitRetryMs}ms`)
  console.log(`Loaded ${txHashes.length} tx hash(es) from ${resolve(txFile)}`)

  for (let index = 0; index < txHashes.length; index += 1) {
    const txHash = txHashes[index]
    const label = `${index + 1}/${txHashes.length}`
    const result = await finalizeMintWithRetry({
      label,
      mintEndpoint,
      quotedPrice,
      submitRetryMs,
      txHash,
      walletAddress: account.address,
    })

    console.log(`Submit complete for ${label}: ${txHash}`)
    console.log(JSON.stringify(result, null, 2))
  }
}

async function loadTxHashes(txFile) {
  const content = await readFile(txFile, 'utf8')
  const txHashes = content
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))

  if (txHashes.length === 0) {
    throw new Error(`No tx hashes found in ${resolve(txFile)}`)
  }

  for (const txHash of txHashes) {
    if (!/^0x[a-fA-F0-9]{64}$/u.test(txHash)) {
      throw new Error(`Invalid tx hash in file: ${txHash}`)
    }
  }

  return txHashes
}

async function finalizeMintWithRetry({
  label,
  mintEndpoint,
  walletAddress,
  txHash,
  quotedPrice,
  submitRetryMs,
}) {
  let attempt = 0

  for (;;) {
    attempt += 1
    try {
      console.log(`Submitting ${label}, attempt #${attempt}: ${txHash}`)
      return await finalizeMint({ mintEndpoint, walletAddress, txHash, quotedPrice })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`Submit failed for ${label}, attempt #${attempt}: ${message}`)
      await sleep(submitRetryMs)
    }
  }
}

async function finalizeMint({ mintEndpoint, walletAddress, txHash, quotedPrice }) {
  const response = await fetch(mintEndpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      walletAddress,
      txHash,
      quotedPrice,
    }),
  })

  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(`Mint finalization failed with ${response.status}: ${JSON.stringify(payload)}`)
  }

  return payload
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
