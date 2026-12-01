'use client'

import LinkButton from './LinkButton'

/** Κουμπί 30 ημερών: απλό, χωρίς έντονο πλαίσιο. */
export default function ThirtyDaysLink() {
  return (
    <LinkButton
      href="/30days"
      title="Πρόγραμμα μεταμόρφωσης 30 ημερών"
      subtitle="Άμεση πρόσβαση"
      symbol="◈"
      destination="30days"
    />
  )
}
