// The counter. Shop side: type the price in your own money and charge.
// Customer side: scan the shop's code.
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { parseBill } from '@/features/tender/api'
import { CounterHeader } from '@/features/tender/header'
import { loadShop, saveShop } from '@/features/tender/store'
import { C, F, FIATS, fiatSymbol, type Fiat } from '@/features/tender/theme'
import { BrassButton, Keypad, Label, Plate } from '@/features/tender/ui'

type Mode = 'shop' | 'pay'

export default function Counter() {
  const [mode, setMode] = useState<Mode>('shop')
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
        <CounterHeader />
        <View style={st.switch}>
          {(['shop', 'pay'] as const).map((m) => (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === m }}
              key={m}
              onPress={() => setMode(m)}
              style={[st.tab, mode === m ? st.tabOn : null]}
            >
              <Text style={[st.tabText, mode === m ? st.tabTextOn : null]}>{m === 'shop' ? 'I’m the shop' : 'I’m paying'}</Text>
            </Pressable>
          ))}
        </View>
        {mode === 'shop' ? <ShopSide /> : <PaySide />}
      </ScrollView>
    </SafeAreaView>
  )
}

function ShopSide() {
  const router = useRouter()
  const { account, connect } = useMobileWallet()
  const [shop, setShop] = useState(loadShop)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const decimals = shop.fiat === 'jpy' ? 0 : 2
  const value = Number(amount || '0')

  const setFiat = (fiat: Fiat) => {
    saveShop({ fiat })
    setShop((s) => ({ ...s, fiat }))
    setAmount('')
  }

  const charge = async () => {
    try {
      setBusy(true)
      const owner = account ?? (await connect())
      router.push({ params: { amount: String(value), fiat: shop.fiat, label: shop.label, merchant: owner.address }, pathname: '/invoice' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <Plate>
        <TextInput
          accessibilityLabel="Shop name"
          maxLength={40}
          onChangeText={(label) => { setShop((s) => ({ ...s, label })); saveShop({ label }) }}
          placeholder="Shop name"
          placeholderTextColor={C.creamSoft}
          style={st.shopName}
          value={shop.label}
        />
        <Text accessibilityLabel={`Amount ${amount || '0'}`} adjustsFontSizeToFit numberOfLines={1} style={st.amount}>
          {fiatSymbol(shop.fiat)}{amount || '0'}
        </Text>
        <ScrollView contentContainerStyle={{ gap: 6 }} horizontal showsHorizontalScrollIndicator={false}>
          {FIATS.map((f) => (
            <Pressable key={f} onPress={() => setFiat(f)} style={[st.chip, shop.fiat === f ? st.chipOn : null]}>
              <Text style={[st.chipText, shop.fiat === f ? { color: C.ink } : null]}>{f.toUpperCase()}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </Plate>
      <Keypad decimals={decimals} onChange={setAmount} value={amount} />
      <BrassButton busy={busy} disabled={!(value > 0)} onPress={charge}>
        {account ? 'Charge' : 'Connect till wallet & charge'}
      </BrassButton>
      <Text style={st.note}>The customer can pay with any token. You always receive the exact amount in USDC.</Text>
    </View>
  )
}

function PaySide() {
  const router = useRouter()
  const [text, setText] = useState('')
  const bill = parseBill(text)
  return (
    <View style={{ gap: 14 }}>
      <Plate style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
        <Text style={st.payTitle}>Pay at the counter</Text>
        <Text style={st.note}>Scan the shop’s Tender code. You’ll see what it costs in each token you hold, and whether it’s safe to pay with, before you sign.</Text>
      </Plate>
      <BrassButton onPress={() => router.push('/scan')}>Scan to pay</BrassButton>
      <Label>Or paste a payment link</Label>
      <TextInput
        accessibilityLabel="Payment link"
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={setText}
        placeholder="solana:https://…"
        placeholderTextColor={C.creamSoft}
        style={st.input}
        value={text}
      />
      <BrassButton disabled={!bill} kind="plain" onPress={() => router.push({ params: { bill: text.trim() }, pathname: '/pay' })}>
        Open bill
      </BrassButton>
    </View>
  )
}

const st = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40 },
  switch: { backgroundColor: C.enamelDeep, borderRadius: 999, flexDirection: 'row', marginBottom: 16, padding: 4 },
  tab: { alignItems: 'center', borderRadius: 999, flex: 1, paddingVertical: 10 },
  tabOn: { backgroundColor: C.enamelRaised, borderColor: C.brass, borderWidth: 1 },
  tabText: { color: C.creamSoft, fontFamily: F.mono, fontSize: 13 },
  tabTextOn: { color: C.cream, fontFamily: F.monoBold },
  shopName: { color: C.creamSoft, fontFamily: F.mono, fontSize: 13, padding: 0 },
  amount: { color: C.cream, fontFamily: F.display, fontSize: 56, marginVertical: 8 },
  chip: { borderColor: C.enamelLine, borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  chipOn: { backgroundColor: C.brass, borderColor: C.brass },
  chipText: { color: C.creamSoft, fontFamily: F.monoBold, fontSize: 11 },
  note: { color: C.creamSoft, fontFamily: F.mono, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  payTitle: { color: C.cream, fontFamily: F.display, fontSize: 26 },
  input: {
    backgroundColor: C.enamelDeep, borderColor: C.enamelLine, borderRadius: 12, borderWidth: 1,
    color: C.cream, fontFamily: F.mono, fontSize: 13, padding: 14,
  },
})
