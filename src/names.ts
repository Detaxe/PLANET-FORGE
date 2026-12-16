import { hashString } from './rng'

const A = [
  'Vael', 'Kor', 'Ser', 'Mir', 'Oru', 'Thal', 'Nyx', 'Bel', 'Quor', 'Ash',
  'Hel', 'Tor', 'Iri', 'Sable', 'Cairn', 'Lumen', 'Vesper', 'Arden', 'Solen', 'Maren',
  'Eira', 'Dus', 'Kael', 'Rook', 'Pell', 'Ond', 'Ys', 'Bren', 'Cal', 'Vor',
]

const B = ['ith', 'or', 'une', 'ael', 'is', 'en', 'ara', 'ion', 'eth', 'ys', 'om', 'ea', 'ir', 'os']

export function worldName(seed: string): { name: string; designation: string } {
  const h = hashString(seed)
  const given = A[h % A.length]
  const suffix = B[(h >>> 8) % B.length]
  const name = given.length >= 5 ? given : given + suffix
  const designation = 'PF-' + String(1000 + (h % 9000))
  return { name, designation }
}

export function worldSummary(parts: string[]): string {
  return parts.filter(Boolean).join(' · ')
}
