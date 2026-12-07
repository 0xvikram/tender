// Counter parts: enamel plates, brass buttons, till keys, paper slips and the CoinGecko stamp.
import type { PropsWithChildren, ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import Svg, { Path } from 'react-native-svg'

import { C, F } from './theme'

export function Plate({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[s.plate, style]}>{children}</View>
}

export function Label({ children, tone = 'cream' }: PropsWithChildren<{ tone?: 'cream' | 'ink' | 'brass' }>) {
  const color = tone === 'ink' ? C.inkSoft : tone === 'brass' ? C.brass : C.creamSoft
  return <Text style={[s.label, { color }]}>{children}</Text>
}

export function BrassButton({
  children, onPress, disabled, busy, kind = 'brass',
}: PropsWithChildren<{ onPress: () => void; disabled?: boolean; busy?: boolean; kind?: 'brass' | 'plain' }>) {
  const plain = kind === 'plain'
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        plain ? s.buttonPlain : null,
        pressed && !plain ? { backgroundColor: C.brassDeep, transform: [{ translateY: 2 }] } : null,
        disabled ? { opacity: 0.45 } : null,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={plain ? C.brass : C.ink} />
      ) : (
        <Text style={[s.buttonText, plain ? { color: C.brass } : null]}>{children}</Text>
      )}
    </Pressable>
  )
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫']

/** Till keys. Keeps at most two decimals and a sane length. */
export function Keypad({ value, onChange, decimals = 2 }: { value: string; onChange: (v: string) => void; decimals?: number }) {
  const press = (k: string) => {
    if (k === '⌫') return onChange(value.slice(0, -1))
    if (k === '.') {
      if (decimals === 0 || value.includes('.')) return
      return onChange(value === '' ? '0.' : `${value}.`)
    }
    const [, frac] = value.split('.')
    if (frac != null && frac.length >= decimals) return
    if (value.replace('.', '').length >= 9) return
    onChange(value === '0' ? k : value + k)
  }
  return (
    <View style={s.keypad}>
      {KEYS.map((k) => (
        <Pressable
          accessibilityLabel={k === '⌫' ? 'Delete' : k}
          key={k}
          onPress={() => press(k)}
          style={({ pressed }) => [s.key, pressed ? s.keyDown : null]}
        >
          <Text style={[s.keyText, k === '⌫' ? { fontSize: 22 } : null]}>{k}</Text>
        </Pressable>
      ))}
    </View>
  )
}

/** A paper slip with a torn zigzag bottom edge. */
export function Slip({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <View style={style}>
      <View style={s.slip}>{children}</View>
      <Svg height={10} preserveAspectRatio="none" style={{ marginTop: -1 }} viewBox="0 0 100 10" width="100%">
        <Path d={zigzag(20)} fill={C.paper} />
      </Svg>
    </View>
  )
}
function zigzag(teeth: number) {
  const w = 100 / teeth
  let d = 'M0 0 '
  for (let i = 0; i < teeth; i++) d += `L${i * w + w / 2} 10 L${(i + 1) * w} 0 `
  return `${d}Z`
}

export function SlipRow({ left, right, strong }: { left: ReactNode; right: ReactNode; strong?: boolean }) {
  return (
    <View style={s.slipRow}>
      <Text style={[s.slipText, strong ? s.slipStrong : null]}>{left}</Text>
      <Text style={[s.slipText, strong ? s.slipStrong : null]}>{right}</Text>
    </View>
  )
}

export function Rule() {
  return <View style={s.rule} />
}

/** CoinGecko attribution, shown wherever a price from CoinGecko is shown. */
export function GeckoStamp({ onPaper }: { onPaper?: boolean }) {
  return (
    <Text style={[s.gecko, { color: onPaper ? C.inkSoft : C.creamSoft }]}>Prices by CoinGecko</Text>
  )
}

export function Title({ children }: PropsWithChildren) {
  return <Text style={s.title}>{children}</Text>
}

export const s = StyleSheet.create({
  plate: {
    backgroundColor: C.enamelRaised,
    borderColor: C.enamelLine,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  label: { fontFamily: F.mono, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { color: C.cream, fontFamily: F.display, fontSize: 28, lineHeight: 34 },
  button: {
    alignItems: 'center',
    backgroundColor: C.brass,
    borderBottomColor: C.brassDeep,
    borderBottomWidth: 3,
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: 54,
    paddingHorizontal: 24,
  },
  buttonPlain: { backgroundColor: 'transparent', borderBottomWidth: 0, borderColor: C.brass, borderWidth: 1.5 },
  buttonText: { color: C.ink, fontFamily: F.monoBold, fontSize: 16, letterSpacing: 0.5 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
  key: {
    alignItems: 'center',
    backgroundColor: C.paper,
    borderBottomColor: C.paperLine,
    borderBottomWidth: 4,
    borderColor: C.brass,
    borderRadius: 14,
    borderWidth: 1.5,
    height: 58,
    justifyContent: 'center',
    width: '31%',
  },
  keyDown: { borderBottomWidth: 1, marginTop: 3, height: 55 },
  keyText: { color: C.ink, fontFamily: F.monoBold, fontSize: 24 },
  slip: { backgroundColor: C.paper, borderTopLeftRadius: 6, borderTopRightRadius: 6, padding: 18, paddingBottom: 12 },
  slipRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  slipText: { color: C.ink, fontFamily: F.mono, fontSize: 13 },
  slipStrong: { fontFamily: F.monoBold, fontSize: 15 },
  rule: { borderColor: C.paperLine, borderStyle: 'dashed', borderTopWidth: 1.5, marginVertical: 10 },
  gecko: { fontFamily: F.mono, fontSize: 10, letterSpacing: 0.8, textAlign: 'center' },
})
