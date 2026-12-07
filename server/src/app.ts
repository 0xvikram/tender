import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { address, isAddress, type Address } from '@solana/kit'
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token'
import { checkToken, fiatToUsdcMicro } from './check.ts'
import { DATA_SOURCE, STABLES, USDC_MAINNET, WSOL, exactOutQuote, prices, tokenInfo, usdcRate } from './market.ts'
import { buildPayment, paymentStatus, rpc, usdcMint, type Cluster, type Invoice } from './pay.ts'

export const app = new Hono().basePath('/api')
app.use('*', cors())
app.onError((e, c) => c.json({ error: e.message }, 400))

const cluster = (v?: string): Cluster => (v === 'mainnet' ? 'mainnet' : 'devnet')
function need(v: string | undefined, name: string) { if (!v) throw new Error(`missing ${name}`); return v }
function addr(v: string | undefined, name: string): Address { const s = need(v, name); if (!isAddress(s)) throw new Error(`bad ${name}`); return address(s) }
function invoiceFrom(q: Record<string, string | undefined>): Invoice {
  const usdcMicro = BigInt(need(q.u, 'u'))
  if (usdcMicro <= 0n || usdcMicro > 10_000_000_000n) throw new Error('amount out of range')
  const ref = need(q.r, 'r'); if (!/^[a-z0-9]{6,24}$/i.test(ref)) throw new Error('bad ref')
  return { cluster: cluster(q.c), merchant: addr(q.m, 'm'), usdcMicro, ref }
}
// the real-world price of each devnet stand-in comes from its mainnet twin
const pricedAs = (mint: string) => (mint === usdcMint('devnet') ? USDC_MAINNET : mint)

app.get('/health', (c) => c.json({ ok: true, data: DATA_SOURCE }))

/** Shop: fiat price -> invoice + Solana Pay link. */
app.get('/invoice', async (c) => {
  const q = c.req.query()
  const amount = Number(need(q.amount, 'amount'))
  const rate = await usdcRate(need(q.fiat, 'fiat'))
  const usdcMicro = fiatToUsdcMicro(amount, rate.usdcInFiat)
  const ref = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  const merchant = addr(q.m, 'm')
  const cl = cluster(q.c)
  const params = new URLSearchParams({ m: merchant, u: usdcMicro.toString(), c: cl, r: ref, l: (q.l ?? 'Shop').slice(0, 40), f: rate.fiat, a: String(amount) })
  const link = `${new URL(c.req.url).origin}/api/pay?${params}`
  return c.json({ ref, usdcMicro: usdcMicro.toString(), usdc: Number(usdcMicro) / 1e6, rate, cluster: cl, link, solanaPay: `solana:${encodeURIComponent(link)}`, source: 'CoinGecko' })
})

/** Customer: what this wallet holds, valued at CoinGecko prices. */
app.get('/wallet', async (c) => {
  const owner = addr(c.req.query('owner'), 'owner')
  const cl = cluster(c.req.query('c'))
  const r = rpc(cl)
  const [{ value: lamports }, { value: accounts }] = await Promise.all([
    r.getBalance(owner, { commitment: 'confirmed' }).send(),
    r.getTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ADDRESS }, { encoding: 'jsonParsed', commitment: 'confirmed' }).send(),
  ])
  const held = [{ mint: WSOL, amount: Number(lamports) / 1e9 }]
  for (const a of accounts) {
    const info = (a.account.data as any).parsed.info
    const amt = Number(info.tokenAmount.uiAmountString)
    if (amt > 0) held.push({ mint: info.mint, amount: amt })
  }
  const list = cl === 'devnet' ? held.filter((h) => h.mint === WSOL || h.mint === usdcMint('devnet')) : held
  const p = await prices(list.map((h) => pricedAs(h.mint)))
  const top = list.map((h) => ({ ...h, usd: p[pricedAs(h.mint)] != null ? h.amount * p[pricedAs(h.mint)] : null }))
    .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1)).slice(0, 12)
  const infos = await Promise.all(top.map((h) => tokenInfo(pricedAs(h.mint)).catch(() => null)))
  return c.json({
    cluster: cl,
    tokens: top.map((h, i) => ({
      mint: h.mint, amount: h.amount, usd: h.usd, priceUsd: p[pricedAs(h.mint)] ?? null,
      symbol: h.mint === WSOL ? 'SOL' : h.mint === usdcMint('devnet') && cl === 'devnet' ? 'USDC' : infos[i]?.symbol ?? h.mint.slice(0, 4),
      name: infos[i]?.name ?? null, image: infos[i]?.image ?? null,
    })),
    source: 'CoinGecko',
  })
})

/** Customer: cost and safety of paying this invoice with this token. */
app.get('/quote', async (c) => {
  const q = c.req.query()
  const cl = cluster(q.c)
  const mint = need(q.mint, 'mint')
  const usdcMicro = BigInt(need(q.u, 'u'))
  const usdcOut = Number(usdcMicro) / 1e6
  const mk = pricedAs(mint)
  const [info, p, rate] = await Promise.all([tokenInfo(mk), prices([mk]), usdcRate('usd')])
  const priceUsd = p[mk] ?? info.priceUsd
  const isUsdc = mint === usdcMint(cl)
  let payAmount: number | null = null
  let priceImpactPct: number | null = null
  let route: string[] = []
  if (isUsdc) payAmount = usdcOut
  else if (cl === 'devnet') payAmount = priceUsd ? (usdcOut * rate.usdcUsd) / priceUsd : null
  else {
    const quote = await exactOutQuote(mint, usdcMicro)
    const decimals = mint === WSOL ? 9 : info.decimals ?? (await rpc('mainnet').getTokenSupply(address(mint)).send()).value.decimals
    if (quote) {
      payAmount = Number(quote.inAmount) / 10 ** decimals
      priceImpactPct = Number(quote.priceImpactPct) * 100
      route = [...new Set(quote.routePlan.map((x) => x.swapInfo.label))]
    }
  }
  const symbol = isUsdc ? 'USDC' : mint === WSOL ? 'SOL' : info.symbol
  const check = checkToken({
    symbol, usdcOut, usdcUsd: rate.usdcUsd, priceUsd, payAmount, priceImpactPct,
    liquidityUsd: info.liquidityUsd, gtScore: info.gtScore, mintAuthority: info.mintAuthority,
    freezeAuthority: info.freezeAuthority, top10Pct: info.top10Pct, isStable: isUsdc || STABLES.has(mint),
  })
  return c.json({
    mint, symbol, image: info.image, cluster: cl, usdcOut, payAmount, priceUsd, route,
    token: { gtScore: info.gtScore, liquidityUsd: info.liquidityUsd, holders: info.holders, top10Pct: info.top10Pct, mintAuthority: info.mintAuthority, freezeAuthority: info.freezeAuthority },
    ...check, source: DATA_SOURCE,
  })
})

/** Solana Pay transaction request: GET = label, POST = the transaction to sign. */
app.get('/pay', (c) => c.json({ label: `Tender · ${c.req.query('l') ?? 'Shop'}`, icon: `${new URL(c.req.url).origin}/icon.png` }))
app.post('/pay', async (c) => {
  const q = c.req.query()
  const invoice = invoiceFrom(q)
  const { account } = await c.req.json<{ account: string }>()
  const customer = addr(account, 'account')
  const payMint = q.mint ?? usdcMint(invoice.cluster)
  const solUsd = invoice.cluster === 'devnet' && payMint === WSOL ? (await prices([WSOL]))[WSOL] : undefined
  const built = await buildPayment(invoice, customer, payMint, { solUsd })
  return c.json(built)
})

/** Shop: has this invoice been paid? */
app.get('/status', async (c) => {
  const q = c.req.query()
  const invoice = invoiceFrom(q)
  let lamports = q.lamports ? BigInt(q.lamports) : undefined
  // The shop's phone doesn't know what SOL amount the customer was quoted on devnet:
  // accept SOL worth the invoice at CoinGecko's price now, less 2% for price moves since the quote.
  if (lamports == null && invoice.cluster === 'devnet') {
    const solUsd = (await prices([WSOL]))[WSOL]
    if (solUsd) lamports = BigInt(Math.floor((Number(invoice.usdcMicro) / 1e6 / solUsd) * 0.98 * 1e9))
  }
  return c.json(await paymentStatus(invoice, lamports))
})

// Vercel detects Hono and serves this module directly. Vercel routes `/` to this function before
// its static files, so pass the static home page (public/index.html) through from the CDN.
const site = new Hono()
site.get('/', async (c) => {
  const page = await fetch(new URL('/index.html', c.req.url))
  return new Response(page.body, {
    status: page.status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' },
  })
})
site.route('/', app)
export default site
