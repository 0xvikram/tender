// Builds the unsigned payment transaction the customer's wallet signs (Solana Pay "transaction request"),
// and checks on-chain whether a payment with a given reference reached the shop.
import {
  AccountRole, address, appendTransactionMessageInstructions, compileTransaction,
  compressTransactionMessageUsingAddressLookupTables, createNoopSigner, createSolanaRpc, createTransactionMessage,
  getBase64EncodedWireTransaction, pipe, setTransactionMessageFeePayerSigner, setTransactionMessageLifetimeUsingBlockhash,
  type Address, type AddressesByLookupTableAddress, type Instruction,
} from '@solana/kit'
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token'
import { getTransferSolInstruction } from '@solana-program/system'
import { getAddMemoInstruction } from '@solana-program/memo'
import { fetchAddressLookupTable } from '@solana-program/address-lookup-table'
import { USDC_DEVNET, USDC_MAINNET, WSOL, exactOutQuote } from './market.ts'

export type Cluster = 'devnet' | 'mainnet'
const RPC: Record<Cluster, string> = {
  devnet: process.env.RPC_DEVNET || 'https://api.devnet.solana.com',
  mainnet: process.env.RPC_MAINNET || 'https://api.mainnet-beta.solana.com',
}
export const rpc = (c: Cluster) => createSolanaRpc(RPC[c])
export const usdcMint = (c: Cluster) => (c === 'devnet' ? USDC_DEVNET : USDC_MAINNET)
export const memoFor = (ref: string) => `tender:${ref}`

export interface Invoice {
  cluster: Cluster
  merchant: Address
  usdcMicro: bigint   // what the shop receives
  ref: string         // short id the shop's phone watches for
}

export interface BuiltPayment { transaction: string; message: string; pays: { mint: string; amount: string }; lamports?: string; minContextSlot: string }

/**
 * Build the transaction for `customer` paying `invoice` with `payMint`.
 * - USDC: a direct transfer of exactly the invoice amount.
 * - devnet SOL: a SOL transfer worth the invoice at CoinGecko's price (devnet has no swap market).
 * - mainnet, any other token: a Jupiter ExactOut swap whose output lands in the shop's USDC account.
 */
export async function buildPayment(invoice: Invoice, customer: Address, payMint: string, opts: { solUsd?: number } = {}): Promise<BuiltPayment> {
  const { cluster, merchant, usdcMicro, ref } = invoice
  const payer = createNoopSigner(customer)
  const usdc = address(usdcMint(cluster))
  const [shopAta] = await findAssociatedTokenPda({ owner: merchant, mint: usdc, tokenProgram: TOKEN_PROGRAM_ADDRESS })
  // Always included: makes sure the shop's USDC account exists, and names the shop in the transaction.
  const ensureShopAta = getCreateAssociatedTokenIdempotentInstruction({ payer, ata: shopAta, owner: merchant, mint: usdc })
  const memo = getAddMemoInstruction({ memo: memoFor(ref) })
  const usdcAmount = (Number(usdcMicro) / 1e6).toFixed(2)

  let ixs: Instruction[]
  let lookup: AddressesByLookupTableAddress = {}
  let pays: BuiltPayment['pays']
  let lamports: bigint | undefined
  let message: string

  if (payMint === usdc) {
    const [from] = await findAssociatedTokenPda({ owner: customer, mint: usdc, tokenProgram: TOKEN_PROGRAM_ADDRESS })
    ixs = [ensureShopAta, getTransferCheckedInstruction({ source: from, mint: usdc, destination: shopAta, authority: payer, amount: usdcMicro, decimals: 6 }), memo]
    pays = { mint: usdc, amount: usdcMicro.toString() }
    message = `Pay ${usdcAmount} USDC`
  } else if (cluster === 'devnet') {
    if (payMint !== WSOL) throw new Error('On devnet Tender takes SOL or devnet USDC')
    if (!opts.solUsd) throw new Error('missing SOL price')
    lamports = BigInt(Math.ceil((Number(usdcMicro) / 1e6 / opts.solUsd) * 1e9))
    ixs = [getTransferSolInstruction({ source: payer, destination: merchant, amount: lamports }), memo]
    pays = { mint: WSOL, amount: lamports.toString() }
    message = `Pay ${(Number(lamports) / 1e9).toFixed(5)} SOL (devnet: worth ${usdcAmount} USDC)`
  } else {
    const quote = await exactOutQuote(payMint, usdcMicro)
    if (!quote) throw new Error('No route for this token')
    const res = await fetch('https://lite-api.jup.ag/swap/v1/swap-instructions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ quoteResponse: quote, userPublicKey: customer, destinationTokenAccount: shopAta, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true }),
      signal: AbortSignal.timeout(15_000),
    })
    const j = (await res.json()) as JupInstructions & { error?: string }
    if (!res.ok || j.error) throw new Error(`Jupiter: ${j.error ?? res.status}`)
    ixs = [
      ...j.computeBudgetInstructions.map(toIx), ensureShopAta, ...j.setupInstructions.map(toIx),
      toIx(j.swapInstruction), ...(j.cleanupInstruction ? [toIx(j.cleanupInstruction)] : []), ...(j.otherInstructions ?? []).map(toIx), memo,
    ]
    for (const a of j.addressLookupTableAddresses ?? []) {
      const t = await fetchAddressLookupTable(rpc(cluster), address(a))
      lookup[address(a)] = t.data.addresses
    }
    pays = { mint: payMint, amount: quote.inAmount }
    message = `Pay up to ${quote.inAmount} base units, shop receives exactly ${usdcAmount} USDC`
  }

  const { context, value: blockhash } = await rpc(cluster).getLatestBlockhash({ commitment: 'confirmed' }).send()
  let msg = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(ixs, m),
  )
  if (Object.keys(lookup).length) msg = compressTransactionMessageUsingAddressLookupTables(msg, lookup) as typeof msg
  const transaction = getBase64EncodedWireTransaction(compileTransaction(msg))
  return { transaction, message, pays, lamports: lamports?.toString(), minContextSlot: context.slot.toString() }
}

interface JupIx { programId: string; accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[]; data: string }
interface JupInstructions {
  computeBudgetInstructions: JupIx[]; setupInstructions: JupIx[]; swapInstruction: JupIx
  cleanupInstruction?: JupIx; otherInstructions?: JupIx[]; addressLookupTableAddresses?: string[]
}
function toIx(i: JupIx): Instruction {
  return {
    programAddress: address(i.programId),
    accounts: i.accounts.map((a) => ({
      address: address(a.pubkey),
      role: a.isSigner ? (a.isWritable ? AccountRole.WRITABLE_SIGNER : AccountRole.READONLY_SIGNER) : a.isWritable ? AccountRole.WRITABLE : AccountRole.READONLY,
    })),
    data: new Uint8Array(Buffer.from(i.data, 'base64')),
  }
}

export interface PaymentStatus { paid: boolean; signature?: string; received?: { mint: string; amount: string }; payer?: string; at?: number }

/** Find a confirmed transaction naming the shop with memo tender:<ref>, and check what the shop actually received. */
export async function paymentStatus(invoice: Invoice, minLamports?: bigint): Promise<PaymentStatus> {
  const r = rpc(invoice.cluster)
  const sigs = await r.getSignaturesForAddress(invoice.merchant, { limit: 30, commitment: 'confirmed' }).send()
  const hit = sigs.find((s) => !s.err && s.memo?.includes(memoFor(invoice.ref)))
  if (!hit) return { paid: false }
  const tx = await r.getTransaction(hit.signature, { maxSupportedTransactionVersion: 0, encoding: 'jsonParsed', commitment: 'confirmed' }).send()
  if (!tx?.meta) return { paid: false }
  const usdc = usdcMint(invoice.cluster)
  const bal = (list: readonly any[] | undefined | null) =>
    BigInt(list?.find((b) => b.owner === invoice.merchant && b.mint === usdc)?.uiTokenAmount.amount ?? '0')
  const usdcIn = bal(tx.meta.postTokenBalances) - bal(tx.meta.preTokenBalances)
  const payer = String(tx.transaction.message.accountKeys[0].pubkey)
  if (usdcIn >= invoice.usdcMicro) return { paid: true, signature: hit.signature, received: { mint: usdc, amount: usdcIn.toString() }, payer, at: Number(hit.blockTime) }
  const idx = tx.transaction.message.accountKeys.findIndex((k: any) => String(k.pubkey) === invoice.merchant)
  if (idx >= 0 && minLamports != null) {
    const solIn = BigInt(tx.meta.postBalances[idx]) - BigInt(tx.meta.preBalances[idx])
    if (solIn >= minLamports) return { paid: true, signature: hit.signature, received: { mint: WSOL, amount: solIn.toString() }, payer, at: Number(hit.blockTime) }
  }
  return { paid: false, signature: hit.signature }
}
