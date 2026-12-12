// ============================================================
// 63 Μέρες Ζωής: κύκλος με έναρξη 11/1/2027
// Η τιμή ανεβαίνει ΜΟΝΗ της στις ημερομηνίες παρακάτω.
// Ο server (create-session) αποφασίζει τι χρεώνεται· η σελίδα απλώς το δείχνει.
// Για νέο κύκλο: άλλαξε START_LABEL, TIERS και CLOSES_AT.
// ============================================================

export const SIXTY_THREE_PRODUCT_ID = 'prod_UKYraSNGQgor0D'

export const SIXTY_THREE_START_LABEL = '11 Ιανουαρίου'
export const SIXTY_THREE_START_SHORT = 'Δευτέρα 11/1'

export const SIXTY_THREE_TIERS = [
  { price: 59, endsAt: Date.parse('2026-12-20T23:59:59+02:00'), endsLabel: 'Κυριακή 20/12' },
  { price: 79, endsAt: Date.parse('2026-12-31T23:59:59+02:00'), endsLabel: 'Πέμπτη 31/12' },
  { price: 99, endsAt: Date.parse('2027-01-06T23:59:59+02:00'), endsLabel: 'Τετάρτη 6/1' },
  { price: 119, endsAt: Date.parse('2027-01-11T23:59:59+02:00'), endsLabel: 'Δευτέρα 11/1' },
] as const

// Μετά από αυτή τη στιγμή: κανένα κουμπί πληρωμής, μόνο waitlist.
export const SIXTY_THREE_CLOSES_AT = SIXTY_THREE_TIERS[SIXTY_THREE_TIERS.length - 1].endsAt

export function isSixtyThreeClosed(now: number = Date.now()): boolean {
  return now > SIXTY_THREE_CLOSES_AT
}

export function sixtyThreeTierIndex(now: number = Date.now()): number {
  const i = SIXTY_THREE_TIERS.findIndex((t) => now <= t.endsAt)
  return i === -1 ? SIXTY_THREE_TIERS.length - 1 : i
}

export function sixtyThreeTier(now: number = Date.now()) {
  return SIXTY_THREE_TIERS[sixtyThreeTierIndex(now)]
}

/** Η επόμενη τιμή (null αν είμαστε στο τελευταίο σκαλί). */
export function sixtyThreeNextTier(now: number = Date.now()) {
  return SIXTY_THREE_TIERS[sixtyThreeTierIndex(now) + 1] ?? null
}

export function sixtyThreePrice(now: number = Date.now()): number {
  return sixtyThreeTier(now).price
}

/** Οι τιμές σε κείμενο (για τα AI prompts): «59€ μέχρι Κυριακή 20/12, 79€ μέχρι ...» */
export function sixtyThreeTiersText(): string {
  return SIXTY_THREE_TIERS.map((t) => `${t.price}€ μέχρι ${t.endsLabel}`).join(', ')
}
