// Market data. CoinGecko is the source of truth for prices and token risk; Jupiter only finds the route.
// With COINGECKO_API_KEY set we call the CoinGecko Pro API (Analyst plan). Without it, prices come from
// CoinGecko's free API and on-chain data from GeckoTerminal, CoinGecko's own free on-chain API (same schema).

export const USDC_MAINNET = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const USDC_DEVNET = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
export const WSOL = 'So11111111111111111111111111111111111111112'
export const STABLES = new Set([USDC_MAINNET, 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'])

const KEY = process.env.COINGECKO_API_KEY?.trim()
const CG = KEY ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3'
const ONCHAIN = KEY ? `${CG}/onchain` : 'https://api.geckoterminal.com/api/v2'
export const DATA_SOURCE = KEY ? 'CoinGecko API (Analyst)' : 'CoinGecko free API + GeckoTerminal'

const cache = new Map<string, { at: number; v: unknown }>()
async function get<T>(url: string, ttlMs = 20_000): Promise<T> {
  const hit = cache.get(url)
  if (hit && Date.now() - hit.at < ttlMs) return hit.v as T
  const headers: Record<string, string> = { accept: 'application/json' }
  if (KEY && url.startsWith(CG)) headers['x-cg-pro-api-key'] = KEY
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`)
  const v = (await res.json()) as T
  cache.set(url, { at: Date.now(), v })
  return v
}

/** Price of 1 USDC in a fiat currency (e.g. inr 92.9), and in USD. */
export async function usdcRate(fiat: string) {
  const f = fiat.toLowerCase()
  const d = await get<Record<string, Record<string, number>>>(`${CG}/simple/price?ids=usd-coin&vs_currencies=${f},usd`, 60_000)
  const inFiat = d['usd-coin']?.[f]
  if (!inFiat) throw new Error(`CoinGecko has no ${fiat.toUpperCase()} rate`)
  return { fiat: f, usdcInFiat: inFiat, usdcUsd: d['usd-coin'].usd ?? 1 }
}

/** CoinGecko market prices (USD) for Solana mints. */
export async function prices(mints: string[]): Promise<Record<string, number>> {
  if (!mints.length) return {}
  const d = await get<Record<string, { usd?: number }>>(`${CG}/simple/token_price/solana?contract_addresses=${mints.join(',')}&vs_currencies=usd`)
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(d)) if (v.usd != null) out[k] = v.usd
  // the response lower-cases nothing for Solana, but be safe about key case
  for (const m of mints) if (out[m] == null) { const k = Object.keys(d).find((x) => x.toLowerCase() === m.toLowerCase()); if (k && d[k].usd != null) out[m] = d[k].usd! }
  return out
}

export interface TokenInfo {
  mint: string; symbol: string; name: string; decimals: number | null; image: string | null
  priceUsd: number | null; gtScore: number | null; mintAuthority: boolean | null; freezeAuthority: boolean | null
  top10Pct: number | null; holders: number | null; liquidityUsd: number | null
}

const yes = (v: unknown) => (v == null || v === 'unknown' ? null : v === 'yes' || v === true)

/** Token identity, risk and depth from CoinGecko on-chain data. */
export async function tokenInfo(mint: string): Promise<TokenInfo> {
  type A = Record<string, any>
  const [tok, info, pools] = await Promise.all([
    get<{ data: { attributes: A } }>(`${ONCHAIN}/networks/solana/tokens/${mint}`, 60_000).catch(() => null),
    get<{ data: { attributes: A } }>(`${ONCHAIN}/networks/solana/tokens/${mint}/info`, 300_000).catch(() => null),
    get<{ data: { attributes: A }[] }>(`${ONCHAIN}/networks/solana/tokens/${mint}/pools?page=1`, 60_000).catch(() => null),
  ])
  const t = tok?.data.attributes ?? {}
  const i = info?.data.attributes ?? {}
  const deepest = Math.max(0, ...(pools?.data ?? []).map((p) => Number(p.attributes.reserve_in_usd) || 0))
  return {
    mint,
    symbol: t.symbol ?? i.symbol ?? mint.slice(0, 4),
    name: t.name ?? i.name ?? 'Unknown token',
    decimals: t.decimals ?? null,
    image: (i.image_url && i.image_url !== 'missing.png' ? i.image_url : null) ?? (t.image_url && t.image_url !== 'missing.png' ? t.image_url : null),
    priceUsd: t.price_usd != null ? Number(t.price_usd) : null,
    gtScore: i.gt_score ?? null,
    mintAuthority: yes(i.mint_authority),
    freezeAuthority: yes(i.freeze_authority),
    top10Pct: i.holders?.distribution_percentage?.top_10 != null ? Number(i.holders.distribution_percentage.top_10) : null,
    holders: i.holders?.count ?? null,
    liquidityUsd: pools ? deepest : null,
  }
}

export interface JupQuote { inAmount: string; outAmount: string; priceImpactPct: string; routePlan: { swapInfo: { label: string } }[]; [k: string]: unknown }

/** Jupiter route that delivers exactly `usdcMicro` USDC for `inputMint`. Null when no route exists. */
export async function exactOutQuote(inputMint: string, usdcMicro: bigint, slippageBps = 50): Promise<JupQuote | null> {
  const url = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${USDC_MAINNET}&amount=${usdcMicro}&swapMode=ExactOut&slippageBps=${slippageBps}`
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  const d = (await res.json()) as JupQuote & { error?: string }
  if (!res.ok || d.error) return null
  return d
}
