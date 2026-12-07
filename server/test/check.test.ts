import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkToken, fiatToUsdcMicro, type CheckInput } from '../src/check.ts'

const base: CheckInput = {
  symbol: 'JUP', usdcOut: 5, usdcUsd: 1, priceUsd: 0.216, payAmount: 23.18, priceImpactPct: 0.18,
  liquidityUsd: 2_000_000, gtScore: 90, mintAuthority: false, freezeAuthority: false, top10Pct: 40,
}

test('a liquid token at market rate is clear', () => {
  const r = checkToken(base)
  assert.equal(r.verdict, 'clear')
  assert.ok(r.gapPct! > 0 && r.gapPct! < 1)
})
test('paying far over market price is blocked', () => {
  const r = checkToken({ ...base, payAmount: 26 })
  assert.equal(r.verdict, 'blocked')
  assert.equal(r.reasons[0].key, 'gap')
})
test('a modest gap is a caution', () => assert.equal(checkToken({ ...base, payAmount: 23.9 }).verdict, 'caution'))
test('no route is blocked', () => assert.equal(checkToken({ ...base, payAmount: null }).verdict, 'blocked'))
test('thin pool is blocked', () => assert.equal(checkToken({ ...base, liquidityUsd: 4000 }).verdict, 'blocked'))
test('freeze authority warns', () => {
  const r = checkToken({ ...base, freezeAuthority: true })
  assert.equal(r.verdict, 'caution')
  assert.match(r.reasons[0].text, /freeze/)
})
test('stablecoins skip token-risk checks', () =>
  assert.equal(checkToken({ ...base, isStable: true, freezeAuthority: true, liquidityUsd: 1 }).verdict, 'clear'))
test('fiat to USDC rounds up so the shop is never short', () => {
  assert.equal(fiatToUsdcMicro(500, 92.94), 5_379_815n)
  assert.throws(() => fiatToUsdcMicro(0, 92.94))
})
