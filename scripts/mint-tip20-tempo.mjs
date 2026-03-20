import 'dotenv/config'
import { createWalletClient, defineChain, formatUnits, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { tempoActions } from 'viem/tempo'

const DEFAULT_RPC_URL =
  'https://tempo-mainnet.g.alchemy.com/v2/3RIw80-CVE-w_yDLbtq3UkyhEg8PwZa-'
const DEFAULT_MINT_ENDPOINT = 'https://pr0t0c0in.up.railway.app/api/mint'
const TEMPO_MAINNET_CHAIN_ID = 4217
const DEFAULT_SUBMIT_RETRY_MS = 75

const tempoMainnet = defineChain({
  id: TEMPO_MAINNET_CHAIN_ID,
  name: 'Tempo',
  nativeCurrency: {
    name: 'Tempo USD',
    symbol: 'USD',
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [DEFAULT_RPC_URL],
    },
  },
  blockExplorers: {
    default: {
      name: 'Tempo Explorer',
      url: 'https://explore.tempo.xyz',
    },
  },
})

async function main() {
  const privateKey = process.env.PRIVATE_KEY
  if (!privateKey) {
    throw new Error('Missing PRIVATE_KEY in .env')
  }

  const account = privateKeyToAccount(privateKey)
  const mintEndpoint = process.env.MINT_ENDPOINT ?? DEFAULT_MINT_ENDPOINT
  const rpcUrl = process.env.TEMPO_RPC_URL ?? DEFAULT_RPC_URL
  const submitRetryMs = Number(process.env.SUBMIT_RETRY_MS ?? DEFAULT_SUBMIT_RETRY_MS)

  console.log(`Wallet: ${account.address}`)
  console.log(`Mint endpoint: ${mintEndpoint}`)
  console.log(`Tempo RPC: ${rpcUrl}`)
  console.log(`Submit retry delay: ${submitRetryMs}ms`)

  const client = createWalletClient({
    account,
    chain: tempoMainnet,
    transport: http(rpcUrl),
  }).extend(tempoActions())

  let mintCount = 0
  for (;;) {
    mintCount += 1
    console.log(`Starting mint cycle #${mintCount}`)
    await runMintCycle({ account, client, mintCount, mintEndpoint, submitRetryMs })
  }
}

async function runMintCycle({ account, client, mintCount, mintEndpoint, submitRetryMs }) {
  const quote = await requestQuote(mintEndpoint, account.address)
  const { payment, pricing } = quote

  console.log(
    `Quoted payment: ${payment.humanAmount} to ${payment.address} using token ${payment.token}`,
  )

  if (payment.chainId !== TEMPO_MAINNET_CHAIN_ID) {
    throw new Error(`Expected Tempo mainnet chainId ${TEMPO_MAINNET_CHAIN_ID}, got ${payment.chainId}`)
  }

  console.log('Sending USDC payment on Tempo...')
  const transferResult = await client.token.transferSync({
    amount: BigInt(payment.amount),
    feeToken: payment.token,
    to: payment.address,
    token: payment.token,
  })
  const receipt = transferResult?.receipt ?? transferResult
  const txHash = receipt?.transactionHash

  if (!txHash) {
    throw new Error(`Transfer succeeded but no transactionHash was found: ${JSON.stringify(transferResult)}`)
  }

  const paidAmount = formatUnits(BigInt(payment.amount), 6)
  console.log(`Payment sent: ${txHash}`)
  console.log(`Transferred ${paidAmount} ${payment.currency}`)

  const minted = await finalizeMintWithRetry({
    mintCount,
    mintEndpoint,
    quotedPrice: pricing.currentPrice,
    submitRetryMs,
    txHash,
    walletAddress: account.address,
  })

  console.log('Mint complete:')
  console.log(JSON.stringify(minted, null, 2))
}

async function requestQuote(mintEndpoint, walletAddress) {
  const response = await fetch(mintEndpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({ walletAddress }),
  })

  const payload = await response.json().catch(() => ({}))

  if (response.status !== 402) {
    throw new Error(
      `Expected 402 Payment Required from mint endpoint, got ${response.status}: ${JSON.stringify(payload)}`,
    )
  }

  if (
    !payload?.payment?.address ||
    !payload?.payment?.token ||
    !payload?.payment?.amount ||
    !payload?.payment?.chainId ||
    payload?.pricing?.currentPrice === undefined
  ) {
    throw new Error(`Mint quote is missing required fields: ${JSON.stringify(payload)}`)
  }

  return payload
}

async function finalizeMintWithRetry({
  mintCount,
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
      console.log(`Submitting tx hash for cycle #${mintCount}, attempt #${attempt}`)
      return await finalizeMint({ mintEndpoint, walletAddress, txHash, quotedPrice })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(
        `Submit failed for cycle #${mintCount}, attempt #${attempt}: ${truncateMessage(message, 50)}`,
      )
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

function truncateMessage(message, maxLength) {
  if (message.length <= maxLength) return message
  return `${message.slice(0, maxLength)}...`
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
