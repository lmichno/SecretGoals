// Dobór rówieśnika (US05, ADR-012). Czysta funkcja: kandydatów wybiera zapytanie w serwisie.
import { createHash } from 'node:crypto'
import type { Day } from './days.js'

/** Rówieśnik musi mieć wpis postępu z tylu ostatnich dni, licząc dzisiejszy */
export const PEER_ACTIVITY_DAYS = 7

export interface PeerCandidate {
  id: string
  type: string
}

/**
 * Losuje rówieśnika tak, żeby przez cały dzień był ten sam: wygrywa najmniejszy skrót z pary
 * (mój cel, dzień) i kandydata. Dołączenie albo odejście innej osoby nie zmienia wyniku, chyba że
 * to ona wygrywa. Cele tego samego typu mają pierwszeństwo.
 */
export function pickPeer<T extends PeerCandidate>(
  goal: PeerCandidate,
  candidates: T[],
  today: Day
): T | null {
  const sameType = candidates.filter((c) => c.type === goal.type)
  const pool = sameType.length > 0 ? sameType : candidates

  let best: { candidate: T; rank: string } | null = null
  for (const candidate of pool) {
    const rank = createHash('sha256').update(`${goal.id}:${today}:${candidate.id}`).digest('hex')
    if (!best || rank < best.rank) best = { candidate, rank }
  }
  return best?.candidate ?? null
}
