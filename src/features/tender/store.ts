import { createMMKV } from 'react-native-mmkv'

import type { Fiat } from './theme'

const storage = createMMKV({ id: 'tender-shop' })

export interface ShopSettings { label: string; fiat: Fiat }

export function loadShop(): ShopSettings {
  return {
    label: storage.getString('label') ?? 'My shop',
    fiat: (storage.getString('fiat') as Fiat | undefined) ?? 'usd',
  }
}

export function saveShop(s: Partial<ShopSettings>) {
  if (s.label != null) storage.set('label', s.label)
  if (s.fiat != null) storage.set('fiat', s.fiat)
}
