import '../global.css'

import { SplineSansMono_400Regular, SplineSansMono_600SemiBold } from '@expo-google-fonts/spline-sans-mono'
import { YoungSerif_400Regular } from '@expo-google-fonts/young-serif'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router/stack'
import { StatusBar } from 'expo-status-bar'
import { View } from 'react-native'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { C } from '@/features/tender/theme'

export default function Layout() {
  const [loaded] = useFonts({ SplineSansMono_400Regular, SplineSansMono_600SemiBold, YoungSerif_400Regular })
  if (!loaded) return <View style={{ backgroundColor: C.enamel, flex: 1 }} />
  return (
    <AppProviders>
      <StatusBar style="light" />
      <Stack screenOptions={{ contentStyle: { backgroundColor: C.enamel }, headerShown: false }} />
    </AppProviders>
  )
}
