// The "safe to pay with?" check. Pure: every number comes in from CoinGecko / Jupiter, no I/O here.

export type Level = 'ok' | 'warn' | 'block'
export interface Reason { level: Level; key: string; text: string }
export interface CheckInput {
  symbol: string
  usdcOut: number             // what the shop must receive, in USDC
  usdcUsd: number             // CoinGecko price of USDC in USD (about 1)
  priceUsd: number | null     // CoinGecko market price of the token
  payAmount: number | null    // tokens the customer would spend (Jupiter ExactOut quote), null if no route
  priceImpactPct: number | null
  liquidityUsd: number | null // deepest CoinGecko pool for the token
  gtScore: number | null      // CoinGecko on-chain trust score, 0-100
  mintAuthority: boolean | null
  freezeAuthority: boolean | null
  top10Pct: number | null
  isStable?: boolean
}
export interface CheckResult {
  verdict: 'clear' | 'caution' | 'blocked'
  gapPct: number | null       // how much more than CoinGecko market value the customer pays, in %
  reasons: Reason[]
}

export const LIMITS = {
  gapWarn: 2, gapBlock: 6,           // % over market value
  impactWarn: 1, impactBlock: 5,     // % price impact
  liqBlock: 10_000, liqWarn: 50_000, // USD in the deepest pool
  sizeWarn: 0.02,                    // payment as a share of that pool
  scoreWarn: 30,
  top10Warn: 80,
}

const pct = (n: number) => `${n.toFixed(n < 10 ? 1 : 0)}%`
const usd = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}k` : `$${Math.round(n)}`)

export function checkToken(i: CheckInput): CheckResult {
  const r: Reason[] = []
  const add = (level: Level, key: string, text: string) => r.push({ level, key, text })

  let gapPct: number | null = null
  if (i.payAmount == null) add('block', 'route', `No market can turn ${i.symbol} into exactly ${i.usdcOut.toFixed(2)} USDC right now.`)
  else if (i.priceUsd == null) add('warn', 'price', `CoinGecko has no market price for ${i.symbol}, so the rate can't be checked.`)
  else {
    const valueUsd = i.payAmount * i.priceUsd
    const owedUsd = i.usdcOut * i.usdcUsd
    gapPct = ((valueUsd - owedUsd) / owedUsd) * 100
    if (gapPct > LIMITS.gapBlock) add('block', 'gap', `You'd pay ${pct(gapPct)} more than CoinGecko's market price.`)
    else if (gapPct > LIMITS.gapWarn) add('warn', 'gap', `You'd pay ${pct(gapPct)} more than CoinGecko's market price.`)
    else add('ok', 'gap', `Rate within ${pct(Math.max(gapPct, 0))} of CoinGecko's market price.`)
  }

  if (i.priceImpactPct != null) {
    if (i.priceImpactPct > LIMITS.impactBlock) add('block', 'impact', `This payment would move ${i.symbol}'s price ${pct(i.priceImpactPct)}.`)
    else if (i.priceImpactPct > LIMITS.impactWarn) add('warn', 'impact', `This payment would move ${i.symbol}'s price ${pct(i.priceImpactPct)}.`)
  }

  if (!i.isStable && i.liquidityUsd != null) {
    if (i.liquidityUsd < LIMITS.liqBlock) add('block', 'liquidity', `Only ${usd(i.liquidityUsd)} in ${i.symbol}'s deepest pool.`)
    else if (i.liquidityUsd < LIMITS.liqWarn) add('warn', 'liquidity', `Thin market: ${usd(i.liquidityUsd)} in the deepest pool.`)
    else if (i.usdcOut * i.usdcUsd > i.liquidityUsd * LIMITS.sizeWarn) add('warn', 'size', `This payment is large for ${i.symbol}'s ${usd(i.liquidityUsd)} pool.`)
    else add('ok', 'liquidity', `${usd(i.liquidityUsd)} in the deepest pool.`)
  }

  if (!i.isStable) {
    if (i.freezeAuthority) add('warn', 'freeze', `${i.symbol}'s issuer can still freeze holders' tokens.`)
    if (i.mintAuthority) add('warn', 'mint', `${i.symbol}'s issuer can still mint more.`)
    if (i.gtScore != null && i.gtScore < LIMITS.scoreWarn) add('warn', 'score', `Low CoinGecko trust score (${Math.round(i.gtScore)}/100).`)
    if (i.top10Pct != null && i.top10Pct > LIMITS.top10Warn) add('warn', 'holders', `Top 10 wallets hold ${pct(i.top10Pct)} of ${i.symbol}.`)
  }

  const verdict = r.some((x) => x.level === 'block') ? 'blocked' : r.some((x) => x.level === 'warn') ? 'caution' : 'clear'
  const order = { block: 0, warn: 1, ok: 2 }
  r.sort((a, b) => order[a.level] - order[b.level])
  return { verdict, gapPct, reasons: r }
}

/** Shop price in fiat -> USDC the shop receives, in base units (6 decimals). Rounds up so the shop is never short. */
export function fiatToUsdcMicro(amount: number, usdcPriceInFiat: number): bigint {
  if (!(amount > 0) || !(usdcPriceInFiat > 0)) throw new Error('amount and rate must be positive')
  return BigInt(Math.ceil((amount / usdcPriceInFiat) * 1e6))
}
