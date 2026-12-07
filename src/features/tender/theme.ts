// "The shop counter": green enamel, brass fittings, paper receipts.
// Brass is the one accent. Red and amber appear only on check stamps.
export const C = {
  enamel: '#0E3B2C',
  enamelDeep: '#092A1F',
  enamelRaised: '#145040',
  enamelLine: '#1E6450',
  brass: '#C9A227',
  brassLight: '#E6CC6A',
  brassDeep: '#8E7019',
  paper: '#F4EBD5',
  paperLine: '#D9CBA6',
  ink: '#1C1A16',
  inkSoft: '#5C5548',
  cream: '#F4EBD5',
  creamSoft: '#B9C7BA',
  stampRed: '#B4432B',
  stampAmber: '#B9781C',
} as const

export const F = {
  display: 'YoungSerif_400Regular',
  mono: 'SplineSansMono_400Regular',
  monoBold: 'SplineSansMono_600SemiBold',
} as const

export const FIATS = ['usd', 'eur', 'gbp', 'inr', 'jpy', 'brl', 'ngn', 'php'] as const
export type Fiat = (typeof FIATS)[number]

const SYMBOL: Record<string, string> = { usd: '$', eur: '€', gbp: '£', inr: '₹', jpy: '¥', brl: 'R$', ngn: '₦', php: '₱' }
export const fiatSymbol = (f: string) => SYMBOL[f] ?? `${f.toUpperCase()} `

export function money(amount: number, fiat: string) {
  const digits = fiat === 'jpy' ? 0 : 2
  return `${fiatSymbol(fiat)}${amount.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })}`
}

export function tokenAmount(n: number) {
  if (n === 0) return '0'
  if (n >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (n >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 4 })
  return n.toPrecision(4).replace(/0+$/, '').replace(/\.$/, '')
}
