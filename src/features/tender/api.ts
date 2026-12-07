// Client for the Tender API. The API holds the CoinGecko key; the app holds no secrets.
// Live API by default; set EXPO_PUBLIC_API_URL=http://localhost:8787 to use a local server.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://tender-api-ten.vercel.app').replace(/\/$/, '')

export type Cluster = 'devnet' | 'mainnet'
export const clusterOf = (id: string): Cluster => (id.includes('mainnet') ? 'mainnet' : 'devnet')

export interface Invoice {
  ref: string
  usdcMicro: string
  usdc: number
  rate: { fiat: string; usdcInFiat: number; usdcUsd: number }
  cluster: Cluster
  link: string
  solanaPay: string
}

/** What a scanned code tells the customer: who to pay, how much, and the shop's own price. */
export interface Bill {
  link: string
  merchant: string
  usdcMicro: string
  cluster: Cluster
  ref: string
  label: string
  fiat: string
  amount: number
}

export interface WalletToken {
  mint: string
  symbol: string
  name: string | null
  image: string | null
  amount: number
  usd: number | null
  priceUsd: number | null
}

export interface Reason { level: 'ok' | 'warn' | 'block'; key: string; text: string }
export interface Quote {
  mint: string
  symbol: string
  image: string | null
  usdcOut: number
  payAmount: number | null
  priceUsd: number | null
  route: string[]
  verdict: 'clear' | 'caution' | 'blocked'
  gapPct: number | null
  reasons: Reason[]
  token: { gtScore: number | null; liquidityUsd: number | null; holders: number | null; top10Pct: number | null }
}

export interface Built { transaction: string; message: string; pays: { mint: string; amount: string }; lamports?: string; minContextSlot: string }
export interface Status { paid: boolean; signature?: string; received?: { mint: string; amount: string }; payer?: string; at?: number }

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const qs = Object.entries(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
  const res = await fetch(`${API_URL}/api${path}?${qs}`)
  const body = await res.json()
  if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status})`)
  return body as T
}

export const api = {
  invoice: (p: { amount: string; fiat: string; m: string; c: Cluster; l: string }) => get<Invoice>('/invoice', p),
  wallet: (owner: string, c: Cluster) => get<{ tokens: WalletToken[] }>('/wallet', { owner, c }),
  quote: (bill: Bill, mint: string) => get<Quote>('/quote', { mint, u: bill.usdcMicro, c: bill.cluster }),
  async build(bill: Bill, mint: string, account: string): Promise<Built> {
    const res = await fetch(`${bill.link}&mint=${encodeURIComponent(mint)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body?.error ?? 'Could not build the payment')
    return body as Built
  },
  status: (bill: Pick<Bill, 'merchant' | 'usdcMicro' | 'cluster' | 'ref'>, lamports?: string) =>
    get<Status>('/status', {
      m: bill.merchant, u: bill.usdcMicro, c: bill.cluster, r: bill.ref, ...(lamports ? { lamports } : {}),
    }),
}

/** Split "https://host/path?a=1&b=2" by hand: React Native's URL class can't read path or query. */
function splitUrl(raw: string): { base: string; query: Record<string, string> } | null {
  const m = /^(https?:\/\/[^/?#]+)([^?#]*)(?:\?([^#]*))?/.exec(raw)
  if (!m) return null
  const query: Record<string, string> = {}
  for (const part of (m[3] ?? '').split('&')) {
    if (!part) continue
    const [k, v = ''] = part.split('=')
    query[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '))
  }
  return { base: m[1] + m[2], query }
}

/** Accepts the QR text: a Solana Pay `solana:<encoded https link>` or the https link itself. */
export function parseBill(text: string): Bill | null {
  try {
    let raw = text.trim()
    if (raw.startsWith('solana:')) raw = decodeURIComponent(raw.slice('solana:'.length))
    const u = splitUrl(raw)
    if (!u || !u.base.endsWith('/api/pay')) return null
    const q = u.query
    if (!q.m || !q.u || !q.r) return null
    return {
      link: raw,
      merchant: q.m,
      usdcMicro: q.u,
      ref: q.r,
      cluster: q.c === 'mainnet' ? 'mainnet' : 'devnet',
      label: q.l ?? 'Shop',
      fiat: q.f ?? 'usd',
      amount: Number(q.a ?? Number(q.u) / 1e6),
    }
  } catch {
    return null
  }
}

/** Rebuild the bill link from a tender://pay?m=…&u=…&c=…&r=…&l=…&f=…&a=…[&api=origin] deep link. */
export function billLinkFromParams(p: Record<string, string | undefined>): string | null {
  if (!p.m || !p.u || !p.r) return null
  const keys = ['m', 'u', 'c', 'r', 'l', 'f', 'a'] as const
  const qs = keys.filter((k) => p[k] != null).map((k) => `${k}=${encodeURIComponent(p[k]!)}`).join('&')
  return `${(p.api ?? API_URL).replace(/\/$/, '')}/api/pay?${qs}`
}

/** The deep link form of a bill, for NFC and sharing. */
export function billDeepLink(link: string): string | null {
  const b = parseBill(link)
  if (!b) return null
  const origin = link.slice(0, link.indexOf('/api/pay'))
  const q: Record<string, string> = { a: String(b.amount), api: origin, c: b.cluster, f: b.fiat, l: b.label, m: b.merchant, r: b.ref, u: b.usdcMicro }
  return `tender://pay?${Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`
}

export const WSOL = 'So11111111111111111111111111111111111111112'
export const explorerTx = (sig: string, c: Cluster) =>
  `https://explorer.solana.com/tx/${sig}${c === 'devnet' ? '?cluster=devnet' : ''}`
