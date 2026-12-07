import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { clusterOf } from './api'
import { C, F } from './theme'

/** Brand line plus a devnet/mainnet switch. Devnet is the default for judges. */
export function CounterHeader() {
  const { cluster, setCluster } = useAppCluster()
  const net = clusterOf(cluster.id)
  return (
    <View style={st.row}>
      <Text style={st.brand}>Tender</Text>
      <Pressable
        accessibilityLabel={`Network: ${net}. Tap to switch.`}
        onPress={() => setCluster((net === 'devnet' ? 'solana:mainnet' : 'solana:devnet') as SolanaClusterId)}
        style={[st.net, net === 'mainnet' ? { backgroundColor: C.brass } : null]}
      >
        <Text style={[st.netText, net === 'mainnet' ? { color: C.ink } : null]}>{net === 'devnet' ? 'DEVNET' : 'MAINNET'}</Text>
      </Pressable>
    </View>
  )
}

const st = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  brand: { color: C.brass, fontFamily: F.display, fontSize: 30 },
  net: { borderColor: C.brass, borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 6 },
  netText: { color: C.brass, fontFamily: F.monoBold, fontSize: 11, letterSpacing: 1.2 },
})
