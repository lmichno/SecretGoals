/** Miesiąc dołączenia w dopełniaczu: „września 2026” (do „w Secret Goals od …”). */
export function formatJoinedMonth(iso: string): string {
  // Dopełniacz Intl daje tylko w pełnej dacie z dniem, więc wycinamy z niej miesiąc i rok
  const parts = new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Warsaw',
  }).formatToParts(new Date(iso))
  const get = (type: 'month' | 'year') => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('month')} ${get('year')}`
}

/** Odmiana słowa „wpis” (1 wpis, 2 wpisy, 5 wpisów). */
export function entriesWord(count: number): string {
  if (count === 1) return 'wpis'
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'wpisy' : 'wpisów'
}
