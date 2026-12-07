// "Safe to pay with?" — the verdict as a rubber stamp on a paper slip, with the reasons under it.
import { StyleSheet, Text, View } from 'react-native'

import type { Quote } from './api'
import { C, F, tokenAmount } from './theme'
import { GeckoStamp, Rule, Slip, SlipRow } from './ui'

const STAMP = {
  clear: { text: 'CLEAR', color: C.enamel },
  caution: { text: 'CAUTION', color: C.stampAmber },
  blocked: { text: 'BLOCKED', color: C.stampRed },
} as const

const DOT = { ok: '✓', warn: '!', block: '✕' } as const

export function CheckCard({ quote, label }: { quote: Quote; label: string }) {
  const stamp = STAMP[quote.verdict]
  return (
    <Slip>
      <View style={st.head}>
        <View style={{ flex: 1 }}>
          <Text style={st.small}>YOU PAY</Text>
          <Text style={st.big}>
            {quote.payAmount != null ? `${tokenAmount(quote.payAmount)} ${quote.symbol}` : `— ${quote.symbol}`}
          </Text>
          <Text style={st.small}>{label} gets exactly {quote.usdcOut.toFixed(2)} USDC</Text>
        </View>
        <View style={[st.stamp, { borderColor: stamp.color }]}>
          <Text style={[st.stampText, { color: stamp.color }]}>{stamp.text}</Text>
        </View>
      </View>
      <Rule />
      {quote.reasons.map((r) => (
        <View key={r.key} style={st.reason}>
          <Text style={[st.dot, { color: r.level === 'ok' ? C.enamel : r.level === 'warn' ? C.stampAmber : C.stampRed }]}>
            {DOT[r.level]}
          </Text>
          <Text style={st.reasonText}>{r.text}</Text>
        </View>
      ))}
      {quote.route.length > 0 ? (
        <>
          <Rule />
          <SlipRow left="Route" right={quote.route.slice(0, 3).join(' → ')} />
        </>
      ) : null}
      <View style={{ marginTop: 10 }}>
        <GeckoStamp onPaper />
      </View>
    </Slip>
  )
}

const st = StyleSheet.create({
  head: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  small: { color: C.inkSoft, fontFamily: F.mono, fontSize: 11, letterSpacing: 0.6 },
  big: { color: C.ink, fontFamily: F.display, fontSize: 26, marginVertical: 2 },
  stamp: { borderRadius: 6, borderWidth: 2.5, paddingHorizontal: 8, paddingVertical: 4, transform: [{ rotate: '-8deg' }] },
  stampText: { fontFamily: F.monoBold, fontSize: 13, letterSpacing: 1.5 },
  reason: { flexDirection: 'row', gap: 8, paddingVertical: 3 },
  dot: { fontFamily: F.monoBold, fontSize: 13, width: 14 },
  reasonText: { color: C.ink, flex: 1, fontFamily: F.mono, fontSize: 12.5, lineHeight: 18 },
})
