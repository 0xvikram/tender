// Shop side: the bill as a printed slip with the code, then the paid receipt when the USDC lands.
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { api, clusterOf, explorerTx, WSOL } from '@/features/tender/api'
import { CoinDrop } from '@/features/tender/coin-drop'
import { C, F, money, tokenAmount } from '@/features/tender/theme'
import { BrassButton, GeckoStamp, Label, Rule, Slip, SlipRow } from '@/features/tender/ui'

export default function InvoiceScreen() {
  const router = useRouter()
  const { amount, fiat, label, merchant } = useLocalSearchParams<{ amount: string; fiat: string; label: string; merchant: string }>()
  const { cluster } = useAppCluster()
  const c = clusterOf(cluster.id)

  const invoice = useQuery({
    queryFn: () => api.invoice({ amount, c, fiat, l: label, m: merchant }),
    queryKey: ['invoice', amount, fiat, merchant, c],
    staleTime: Infinity,
  })
  const inv = invoice.data
  const status = useQuery({
    enabled: !!inv,
    queryFn: () => api.status({ cluster: c, merchant, ref: inv!.ref, usdcMicro: inv!.usdcMicro }),
    queryKey: ['status', inv?.ref],
    refetchInterval: (q) => (q.state.data?.paid ? false : 2500),
  })
  const paid = status.data?.paid ? status.data : null
  const gotSol = paid?.received?.mint === WSOL

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={st.page}>
        <Label tone="brass">{paid ? 'Paid' : 'Waiting for payment'}</Label>
        <Text style={st.big}>{money(Number(amount), fiat)}</Text>

        {invoice.isError ? <Text style={st.err}>{(invoice.error as Error).message}</Text> : null}

        {paid ? (
          <>
            <CoinDrop from={gotSol ? 'SOL' : 'USDC'} play to={gotSol ? 'SOL' : 'USDC'} />
            <Slip>
              <Text style={st.slipTitle}>{label}</Text>
              <Rule />
              <SlipRow left="Sale" right={money(Number(amount), fiat)} />
              <SlipRow
                left="Received"
                right={gotSol ? `${tokenAmount(Number(paid.received!.amount) / 1e9)} SOL` : `${(Number(paid.received!.amount) / 1e6).toFixed(2)} USDC`}
                strong
              />
              <SlipRow left="From" right={`${paid.payer?.slice(0, 4)}…${paid.payer?.slice(-4)}`} />
              <SlipRow left="Network" right={c} />
              <Rule />
              <Text onPress={() => Linking.openURL(explorerTx(paid.signature!, c))} style={st.link}>
                View on Solana Explorer ↗
              </Text>
            </Slip>
            <View style={{ height: 16 }} />
            <BrassButton onPress={() => router.back()}>New sale</BrassButton>
          </>
        ) : inv ? (
          <>
            <Slip style={{ marginTop: 12 }}>
              <View style={st.qr}>
                <QRCode backgroundColor={C.paper} color={C.ink} quietZone={8} size={230} value={inv.solanaPay} />
              </View>
              <Rule />
              <SlipRow left="Shop receives" right={`${inv.usdc.toFixed(2)} USDC`} strong />
              <SlipRow left="Rate" right={`1 USDC = ${money(inv.rate.usdcInFiat, fiat)}`} />
              <SlipRow left="Ref" right={inv.ref} />
              <View style={{ marginTop: 8 }}>
                <GeckoStamp onPaper />
              </View>
            </Slip>
            <Text style={st.note}>Customer scans with Tender to pay in any token, or with any Solana Pay wallet to pay in USDC.</Text>
            <BrassButton kind="plain" onPress={() => router.back()}>Cancel</BrassButton>
          </>
        ) : (
          <Text style={st.note}>Printing the bill…</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const st = StyleSheet.create({
  page: { gap: 6, padding: 20, paddingBottom: 40 },
  big: { color: C.cream, fontFamily: F.display, fontSize: 44 },
  qr: { alignItems: 'center', paddingVertical: 4 },
  slipTitle: { color: C.ink, fontFamily: F.display, fontSize: 22, textAlign: 'center' },
  link: { color: C.enamel, fontFamily: F.monoBold, fontSize: 13, textAlign: 'center' },
  note: { color: C.creamSoft, fontFamily: F.mono, fontSize: 12, lineHeight: 18, marginVertical: 14, textAlign: 'center' },
  err: { color: C.brassLight, fontFamily: F.mono, fontSize: 13 },
})
