// The one signature animation: the customer's token coin flips and drops into the till tray,
// and comes out the other side as what the shop received (USDC; SOL on devnet).

import { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming,
} from 'react-native-reanimated'

import { C, F } from './theme'

const SIZE = 84

export function CoinDrop({ from, to = 'USDC', image, play }: { from: string; to?: string; image?: string | null; play: boolean }) {
  const reduced = useReducedMotion()
  const y = useSharedValue(reduced ? 70 : -40)
  const spin = useSharedValue(0)
  const glow = useSharedValue(0)
  const [face, setFace] = useState<'from' | 'to'>(reduced ? 'to' : 'from')

  useEffect(() => {
    if (!play || reduced) return
    const ease = Easing.bezier(0.3, 0, 0.2, 1)
    spin.value = withTiming(1080, { duration: 1100, easing: ease })
    // halfway through the spin the face turns to USDC
    const t = setTimeout(() => setFace('to'), 550)
    y.value = withSequence(
      withTiming(-40, { duration: 150 }),
      withTiming(70, { duration: 950, easing: Easing.in(Easing.quad) }),
      withTiming(58, { duration: 140, easing: Easing.out(Easing.quad) }),
      withTiming(70, { duration: 160, easing: Easing.in(Easing.quad) }),
    )
    glow.value = withDelay(1050, withSequence(withTiming(1, { duration: 180 }), withTiming(0.35, { duration: 600 })))
    return () => clearTimeout(t)
  }, [play, reduced, spin, y, glow])

  const coin = useAnimatedStyle(() => ({
    transform: [{ perspective: 600 }, { translateY: y.value }, { rotateY: `${spin.value}deg` }],
  }))
  const tray = useAnimatedStyle(() => ({ shadowOpacity: 0.2 + glow.value * 0.6, borderColor: glow.value > 0.5 ? C.brassLight : C.brass }))

  return (
    <View style={st.stage}>
      <Animated.View style={[st.coin, coin]}>
        {face === 'from' ? (
          image ? <Image source={{ uri: image }} style={st.img} /> : <Text style={st.sym}>{from.slice(0, 4)}</Text>
        ) : (
          <Text style={st.sym}>{to}</Text>
        )}
      </Animated.View>
      <Animated.View style={[st.tray, tray]}>
        <View style={st.slot} />
      </Animated.View>
    </View>
  )
}

const st = StyleSheet.create({
  stage: { alignItems: 'center', height: 200, justifyContent: 'flex-start', paddingTop: 30 },
  coin: {
    alignItems: 'center',
    backgroundColor: C.brass,
    borderColor: C.brassLight,
    borderRadius: SIZE / 2,
    borderWidth: 5,
    height: SIZE,
    justifyContent: 'center',
    overflow: 'hidden',
    width: SIZE,
    zIndex: 1,
  },
  img: { height: SIZE - 10, width: SIZE - 10 },
  sym: { color: C.ink, fontFamily: F.monoBold, fontSize: 15 },
  tray: {
    alignItems: 'center',
    backgroundColor: C.enamelDeep,
    borderRadius: 16,
    borderWidth: 2,
    height: 46,
    justifyContent: 'center',
    marginTop: -26,
    shadowColor: C.brassLight,
    shadowRadius: 18,
    width: 200,
  },
  slot: { backgroundColor: '#04150F', borderRadius: 4, height: 8, width: 120 },
})
