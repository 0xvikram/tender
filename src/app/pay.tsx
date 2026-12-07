// Customer side: the bill, your tokens at CoinGecko prices, the safety check, then sign in your wallet.
import { useQuery } from '@tanstack/react-query'
import { getBase58Decoder, getBase64Encoder, getTransactionDecoder } from '@solana/kit'
import { useMobileWallet, type SolanaClusterId } from '@wallet-ui/react-native-kit'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { api, billLinkFromParams, clusterOf, explorerTx, parseBill, WSOL, type Bill, type WalletToken } from '@/features/tender/api'
import { CheckCard } from '@/features/tender/check-card'
import { CoinDrop } from '@/features/tender/coin-drop'
import { C, F, money, tokenAmount } from '@/features/tender/theme'
import { BrassButton, GeckoStamp, Label, Plate, Rule, Slip, SlipRow } from '@/features/tender/ui'

type Step = { kind: 'pick' } | { kind: 'signing' } | { kind: 'confirming'; sig: string; lamports?: string } | { kind: 'paid'; sig: string; received?: { mint: string; amount: string } } | { kind: 'failed'; message: string }

export default function PayScreen() {
  // Two ways in: `bill` (the scanned QR text, passed inside the app) or the bill's own fields as
  // query params (a tender://pay?m=…&u=… deep link, which is what an NFC tap will open).
  const params = useLocalSearchParams<Record<string, string>>()
  const bill = useMemo(() => parseBill(params.bill ?? billLinkFromParams(params) ?? ''), [params])
  const router = useRouter()
  if (!bill) {
    return (
      <SafeAreaView style={st.page}>
        <Text style={st.title}>That isn’t a Tender bill.</Text>
        <BrassButton onPress={() => router.back()}>Back</BrassButton>
      </SafeAreaView>
    )
  }
  return <Pay bill={bill} />
}

function Pay({ bill }: { bill: Bill }) {
  const router = useRouter()
  const wallet = useMobileWallet()
  const { cluster, setCluster } = useAppCluster()
  const [mint, setMint] = useState<string | null>(null)
  const [step, setStep] = useState<Step>({ kind: 'pick' })
  const [ack, setAck] = useState(false)

  // The wallet must sign on the bill's network.
  useEffect(() => {
    if (clusterOf(cluster.id) !== bill.cluster) setCluster(`solana:${bill.cluster}` as SolanaClusterId)
  }, [bill.cluster, cluster.id, setCluster])

  const owner = wallet.account?.address
  const tokens = useQuery({
    enabled: !!owner,
    queryFn: () => api.wallet(owner!, bill.cluster),
    queryKey: ['wallet', owner, bill.cluster, bill.ref],
  })
  const quote = useQuery({
    enabled: !!mint,
    queryFn: () => api.quote(bill, mint!),
    queryKey: ['quote', bill.ref, mint],
    refetchInterval: step.kind === 'pick' ? 20_000 : false,
  })
  const status = useQuery({
    enabled: step.kind === 'confirming',
    queryFn: () => api.status(bill, step.kind === 'confirming' ? step.lamports : undefined),
    queryKey: ['status', bill.ref, step.kind],
    refetchInterval: 2000,
  })
  useEffect(() => {
    if (step.kind === 'confirming' && status.data?.paid) setStep({ kind: 'paid', received: status.data.received, sig: step.sig })
  }, [status.data?.paid, step])

  const picked = tokens.data?.tokens.find((t) => t.mint === mint)
  const q = quote.data
  const blocked = q?.verdict === 'blocked'
  const needsAck = q?.verdict === 'caution' && !ack
  // SOL also pays the network fee, so keep a little back.
  const short = q?.payAmount != null && picked != null && picked.amount < q.payAmount + (picked.mint === WSOL ? 0.00001 : 0)

  const pay = async () => {
    if (!mint || !owner) return
    try {
      setStep({ kind: 'signing' })
      const built = await api.build(bill, mint, owner)
      const tx = getTransactionDecoder().decode(getBase64Encoder().encode(built.transaction))
      const sigBytes = await wallet.signAndSendTransaction(tx, BigInt(built.minContextSlot))
      const sig = getBase58Decoder().decode(sigBytes)
      setStep({ kind: 'confirming', lamports: built.lamports, sig })
    } catch (e) {
      setStep({ kind: 'failed', message: e instanceof Error ? e.message : String(e) })
    }
  }

  if (step.kind === 'paid') {
    const gotSol = step.received?.mint === WSOL
    return (
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={st.page}>
          <Label tone="brass">Paid</Label>
          <Text style={st.title}>{money(bill.amount, bill.fiat)} to {bill.label}</Text>
          <CoinDrop from={q?.symbol ?? 'SOL'} image={q?.image} play to={gotSol ? 'SOL' : 'USDC'} />
          <Slip>
            <SlipRow
              left="You paid"
              right={gotSol ? `${tokenAmount(Number(step.received!.amount) / 1e9)} SOL` : q?.payAmount != null ? `${tokenAmount(q.payAmount)} ${q.symbol}` : '—'}
              strong
            />
            <SlipRow
              left="Shop got"
              right={gotSol ? `${tokenAmount(Number(step.received!.amount) / 1e9)} SOL` : `${(Number(step.received?.amount ?? bill.usdcMicro) / 1e6).toFixed(2)} USDC`}
            />
            {gotSol ? <Text style={st.hint}>Devnet has no swap market, so the shop took SOL worth the bill. On mainnet it gets exactly {(Number(bill.usdcMicro) / 1e6).toFixed(2)} USDC.</Text> : null}
            <Rule />
            <Text onPress={() => Linking.openURL(explorerTx(step.sig, bill.cluster))} style={st.link}>View on Solana Explorer ↗</Text>
          </Slip>
          <View style={{ height: 16 }} />
          <BrassButton onPress={() => router.dismissAll()}>Done</BrassButton>
        </ScrollView>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={st.page}>
        <Slip>
          <Text style={st.small}>{bill.label.toUpperCase()}</Text>
          <Text style={st.bill}>{money(bill.amount, bill.fiat)}</Text>
          <SlipRow left="Shop receives" right={`${(Number(bill.usdcMicro) / 1e6).toFixed(2)} USDC`} />
          <SlipRow left="Network" right={bill.cluster} />
        </Slip>

        {!owner ? (
          <View style={{ gap: 12, marginTop: 18 }}>
            <Text style={st.note}>Connect your wallet to see what this costs in each token you hold.</Text>
            <BrassButton onPress={() => wallet.connect().catch(() => undefined)}>Connect wallet</BrassButton>
          </View>
        ) : (
          <>
            <View style={st.sectionHead}>
              <Label>Pay with</Label>
              <GeckoStamp />
            </View>
            {tokens.isLoading ? <Text style={st.note}>Reading your wallet…</Text> : null}
            {tokens.isError ? <Text style={st.err}>{(tokens.error as Error).message}</Text> : null}
            <View style={{ gap: 8 }}>
              {tokens.data?.tokens.map((t) => (
                <TokenRow key={t.mint} on={t.mint === mint} onPress={() => { setMint(t.mint); setAck(false) }} t={t} />
              ))}
            </View>
            {bill.cluster === 'devnet' ? (
              <Text style={st.hint}>Devnet takes SOL or devnet USDC. On mainnet any token with a market is swapped to USDC.</Text>
            ) : null}

            {mint ? (
              <View style={{ marginTop: 16 }}>
                {quote.isLoading ? <Text style={st.note}>Checking {picked?.symbol} against CoinGecko…</Text> : null}
                {quote.isError ? <Text style={st.err}>{(quote.error as Error).message}</Text> : null}
                {q ? <CheckCard label={bill.label} quote={q} /> : null}
              </View>
            ) : null}

            {step.kind === 'failed' ? <Text style={st.err}>{step.message}</Text> : null}
            {step.kind === 'confirming' ? <Text style={st.note}>Sent. Waiting for the network to confirm…</Text> : null}

            {q ? (
              <View style={{ gap: 10, marginTop: 16 }}>
                {needsAck ? (
                  <BrassButton kind="plain" onPress={() => setAck(true)}>I’ve read the warnings</BrassButton>
                ) : null}
                <BrassButton
                  busy={step.kind === 'signing' || step.kind === 'confirming'}
                  disabled={blocked || needsAck || short || q.payAmount == null}
                  onPress={pay}
                >
                  {blocked ? 'Not safe to pay with this' : short ? `Not enough ${q.symbol}` : `Pay ${q.payAmount != null ? tokenAmount(q.payAmount) : ''} ${q.symbol}`}
                </BrassButton>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

function TokenRow({ t, on, onPress }: { t: WalletToken; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityLabel={`Pay with ${t.symbol}`} onPress={onPress}>
      <Plate style={[st.token, on ? { borderColor: C.brass, borderWidth: 2 } : null]}>
        {t.image ? <Image source={{ uri: t.image }} style={st.icon} /> : <View style={[st.icon, st.iconBlank]}><Text style={st.iconText}>{t.symbol.slice(0, 1)}</Text></View>}
        <View style={{ flex: 1 }}>
          <Text style={st.sym}>{t.symbol}</Text>
          <Text style={st.held}>{tokenAmount(t.amount)} held</Text>
        </View>
        <Text style={st.usd}>{t.usd != null ? money(t.usd, 'usd') : '—'}</Text>
      </Plate>
    </Pressable>
  )
}

const st = StyleSheet.create({
  page: { gap: 6, padding: 20, paddingBottom: 48 },
  title: { color: C.cream, fontFamily: F.display, fontSize: 26 },
  small: { color: C.inkSoft, fontFamily: F.mono, fontSize: 11, letterSpacing: 1 },
  bill: { color: C.ink, fontFamily: F.display, fontSize: 40, marginBottom: 4 },
  sectionHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, marginTop: 20 },
  token: { alignItems: 'center', flexDirection: 'row', gap: 12, paddingVertical: 12 },
  icon: { borderRadius: 18, height: 36, width: 36 },
  iconBlank: { alignItems: 'center', backgroundColor: C.brass, justifyContent: 'center' },
  iconText: { color: C.ink, fontFamily: F.monoBold, fontSize: 15 },
  sym: { color: C.cream, fontFamily: F.monoBold, fontSize: 15 },
  held: { color: C.creamSoft, fontFamily: F.mono, fontSize: 12 },
  usd: { color: C.cream, fontFamily: F.mono, fontSize: 14 },
  note: { color: C.creamSoft, fontFamily: F.mono, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  hint: { color: C.creamSoft, fontFamily: F.mono, fontSize: 11, lineHeight: 16, marginTop: 8 },
  err: { color: C.brassLight, fontFamily: F.mono, fontSize: 13, marginTop: 10 },
  link: { color: C.enamel, fontFamily: F.monoBold, fontSize: 13, textAlign: 'center' },
})
