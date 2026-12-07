// Customer side: scan the shop's code.
import { CameraView, useCameraPermissions } from 'expo-camera'
import { useRouter } from 'expo-router'
import { useRef } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { parseBill } from '@/features/tender/api'
import { C, F } from '@/features/tender/theme'
import { BrassButton } from '@/features/tender/ui'

export default function ScanScreen() {
  const router = useRouter()
  const [permission, request] = useCameraPermissions()
  const done = useRef(false)

  if (!permission) return <View style={{ flex: 1 }} />
  if (!permission.granted) {
    return (
      <SafeAreaView style={st.center}>
        <Text style={st.text}>Tender needs the camera to read the shop’s code.</Text>
        <BrassButton onPress={request}>Allow camera</BrassButton>
        <BrassButton kind="plain" onPress={() => router.back()}>Back</BrassButton>
      </SafeAreaView>
    )
  }

  return (
    <View style={{ flex: 1 }}>
      <CameraView
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (done.current || !parseBill(data)) return
          done.current = true
          router.replace({ params: { bill: data }, pathname: '/pay' })
        }}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView pointerEvents="box-none" style={st.overlay}>
        <View style={st.frame} />
        <Text style={st.text}>Point at the Tender code on the shop’s screen</Text>
        <BrassButton kind="plain" onPress={() => router.back()}>Cancel</BrassButton>
      </SafeAreaView>
    </View>
  )
}

const st = StyleSheet.create({
  center: { flex: 1, gap: 14, justifyContent: 'center', padding: 24 },
  overlay: { alignItems: 'center', flex: 1, gap: 20, justifyContent: 'center', padding: 24 },
  frame: { borderColor: C.brass, borderRadius: 24, borderWidth: 3, height: 250, width: 250 },
  text: { color: C.cream, fontFamily: F.mono, fontSize: 13, textAlign: 'center' },
})
