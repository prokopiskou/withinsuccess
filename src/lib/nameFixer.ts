import { greekKey, greekVocative, isGreekWord, titleCase } from './greekName'

// ============================================================
// Όνομα πελάτη → μικρό όνομα σε κλητική, για τα emails.
// 1) AI (Haiku) ΜΟΝΟ για καθαρισμό: τόνοι, κεφαλαία, greeklish → ελληνικά,
//    επιλογή μικρού ονόματος αν το επώνυμο γράφτηκε πρώτο.
//    ΔΕΝ αλλάζει πτώση/κατάληξη και ΔΕΝ «διορθώνει» σε άλλο όνομα.
// 2) Έλεγχος: αν το AI άλλαξε γράμματα (π.χ. Θωμαή→Θωμάς), απορρίπτεται.
// 3) Κλητική με κανόνες (greekVocative).
// ============================================================

function fallbackFirst(words: string[]): string {
  const w = words[0] || ''
  return isGreekWord(w) ? titleCase(w) : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
}

async function aiNormalize(rawName: string): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 30,
        messages: [{
          role: 'user',
          content: `Όνομα πελάτη από φόρμα αγοράς: "${rawName}"

Επέστρεψε ΜΟΝΟ το μικρό όνομα, σε ΟΝΟΜΑΣΤΙΚΗ, ακριβώς όπως το έγραψε ο πελάτης, απλώς:
- με σωστό τόνο
- με κεφαλαίο μόνο το πρώτο γράμμα
- αν είναι ελληνικό όνομα γραμμένο με λατινικά (greeklish), γραμμένο με ελληνικά

ΑΠΑΓΟΡΕΥΕΤΑΙ: να αλλάξεις πτώση ή κατάληξη, να το κάνεις κλητική, να το «διορθώσεις» σε άλλο όνομα, να μαντέψεις φύλο.
Αν το επώνυμο είναι γραμμένο πρώτο, επέστρεψε το μικρό όνομα.
Ξενόγλωσσα ονόματα: όπως είναι.
Μία λέξη, χωρίς εισαγωγικά, χωρίς εξήγηση.

Παραδείγματα:
ΠΡΟΚΟΠΗΣ ΚΟΥΚΗΣ → Προκόπης
ΑΛΕΞΑΝΔΡΟΣ ΝΙΚΟΛΑΟΥ → Αλέξανδρος
ΘΩΜΑΗ ΠΑΠΑΔΑΚΗ → Θωμαή
prokopis koukis → Προκόπης
ΠΑΠΑΔΟΠΟΥΛΟΥ ΜΑΡΙΑ → Μαρία
John Smith → John`,
        }],
      }),
    })
    if (!res.ok) {
      console.error(`[name] Haiku error (${res.status})`)
      return null
    }
    const data = await res.json()
    const out = (data.content?.[0]?.text || '').trim().replace(/^["«']|["»']$/g, '')
    return out || null
  } catch (err) {
    console.error('[name] Haiku failed:', err)
    return null
  }
}

/** Μικρό όνομα στην ονομαστική, καθαρό (χωρίς κλητική) */
export async function normalizeFirstName(rawFullName: string): Promise<string> {
  const words = (rawFullName || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ''

  const ai = await aiNormalize(rawFullName.trim())
  if (!ai || /\s/.test(ai) || ai.length > 30) return fallbackFirst(words)

  const rawIsGreek = words.some(w => isGreekWord(w))
  if (rawIsGreek) {
    // Πρέπει να είναι μία από τις λέξεις που έγραψε ο πελάτης, μόνο με τόνους/κεφαλαία
    const match = words.some(w => greekKey(w) === greekKey(ai))
    if (!match) {
      console.warn(`[name] AI άλλαξε το όνομα ("${ai}") — χρησιμοποιώ την αρχική λέξη`)
      return fallbackFirst(words)
    }
    return ai
  }

  // Λατινικά: δεκτό αν είναι λογικό μήκος σε σχέση με κάποια λέξη του πελάτη
  const ok = words.some(w => Math.abs(w.length - ai.length) <= 3)
  return ok ? ai : fallbackFirst(words)
}

/** Τελικό: μικρό όνομα σε κλητική για χρήση στα emails */
export async function firstNameVocative(rawFullName: string): Promise<string> {
  const n = await normalizeFirstName(rawFullName)
  return greekVocative(n)
}

// ============================================================
// Όνομα αγοραστή από ΚΑΡΤΑ + EMAIL (χρησιμοποιείται στο webhook της πληρωμής)
// Κανόνες (απόφαση ιδιοκτήτη, 1/12/2026):
//   1. Το email υπερισχύει της κάρτας όταν δείχνει καθαρά άλλο μικρό όνομα
//      (π.χ. κάρτα «ΑΘΑΝΑΣΙΟΣ», email giannis.… → Γιάννη· κάρτα «Stavros», email anastasia… → Αναστασία).
//   2. Καθημερινή μορφή, όχι η επίσημη (Γεώργιος → Γιώργο, Αικατερίνη → Κατερίνα).
//   3. Αν το όνομα δεν είναι σίγουρο → ΚΕΝΟ (τα emails δείχνουν το default).
// ============================================================

/** Επίσημο → καθημερινό (κλειδί: greekKey της ονομαστικής). Μόνο όσα έχουν ΕΝΑ σαφές καθημερινό. */
const EVERYDAY: Record<string, string> = {
  'γεωργιοσ': 'Γιώργος',
  'αικατερινη': 'Κατερίνα',
  'ιωαννησ': 'Γιάννης',
  'δημητριοσ': 'Δημήτρης',
  'νικολαοσ': 'Νίκος',
  'αθανασιοσ': 'Θανάσης',
  'βασιλειοσ': 'Βασίλης',
  'φωτιοσ': 'Φώτης',
  'μιχαηλ': 'Μιχάλης',
  'ελευθεριοσ': 'Λευτέρης',
  'χαραλαμποσ': 'Χάρης',
  'σταματιοσ': 'Σταμάτης',
  'παρασκευασ': 'Πάρης',
  'αντρεασ': 'Ανδρέας',
  'αντρεα': 'Ανδρέας',
}

/** Επίσημο → καθημερινό (Νικόλαος → Νίκος). Αν δεν υπάρχει στη λίστα, μένει όπως είναι. */
export function everydayName(nominative: string): string {
  return EVERYDAY[greekKey(nominative)] || nominative
}

const G2L: Record<string, string> = {
  α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n',
  ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'i', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o',
}
/** Χοντρική λατινική «υπογραφή» για να ελέγξουμε ότι το όνομα που προτείνει το AI υπάρχει στην κάρτα ή στο email */
function sig(s: string): string {
  let t = stripAccents(s.toLowerCase())
  t = t.replace(/ου/g, 'u').replace(/μπ/g, 'b').replace(/ντ/g, 'd').replace(/γκ/g, 'g').replace(/τζ/g, 'j')
    .replace(/αι/g, 'e').replace(/ει|οι/g, 'i')
  t = [...t].map(c => G2L[c] ?? c).join('')
  t = t.replace(/ph/g, 'f').replace(/ou/g, 'u').replace(/w/g, 'o').replace(/y/g, 'i').replace(/ei|oi/g, 'i')
    .replace(/ai/g, 'e').replace(/mp/g, 'b').replace(/nt/g, 'd').replace(/gk/g, 'g').replace(/tz/g, 'j')
    .replace(/ch|kh/g, 'x').replace(/h/g, 'i').replace(/c/g, 'k').replace(/b/g, 'v')
  return t.replace(/(.)\1+/g, '$1').replace(/[^a-z]/g, '')
}
function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC')
}
/** Καθημερινά ονόματα που δεν μοιάζουν με το επίσημο στην αρχή τους */
const ALIASES: Record<string, string[]> = {
  'γιαννησ': ['ioan', 'joan', 'john', 'gian', 'yan', 'jan'],
  'γιαννα': ['ioan', 'joan', 'gian', 'yan'],
  'γιωργοσ': ['georg', 'gior', 'yor', 'geo'],
  'κατερινα': ['ekater', 'ikater', 'aikat', 'kater', 'kat'],
  'θανασησ': ['athan', 'than'],
  'τασοσ': ['anast', 'tas'],
  'λευτερησ': ['elefth', 'eleft', 'left'],
  'χαρησ': ['xaral', 'charal', 'xar', 'char'],
  'μιχαλησ': ['mixa', 'micha', 'mixal'],
  'κωστασ': ['konst', 'kost', 'kos', 'const'],
  'βικυ': ['vik', 'vas', 'vic'],
  'κικη': ['kik', 'kir', 'kyr'],
}

function plausible(name: string, card: string, emailLocal: string): boolean {
  const hay = sig(card) + ' ' + sig(emailLocal)
  const n = sig(name)
  if (n.length >= 3 && hay.includes(n.slice(0, 3))) return true
  const al = ALIASES[greekKey(name)]
  if (al && al.some(a => hay.includes(sig(a)))) return true
  return false
}

async function aiPickFirstName(card: string, emailLocal: string): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 30,
        messages: [{
          role: 'user',
          content: `Αγορά προγράμματος. Όνομα στην κάρτα: "${card}". Email: "${emailLocal}@…".

Βρες το ΜΙΚΡΟ ΟΝΟΜΑ του ανθρώπου που θα διαβάζει τα emails (του κατόχου του email).

Κανόνες:
1. Αν το email περιέχει καθαρά ένα μικρό όνομα (και υποκοριστικό: kostas, vicky, kiki, tonia, giouli, nasia), ΥΠΕΡΙΣΧΥΕΙ της κάρτας. Συχνά πληρώνει άλλος (γονιός, σύντροφος).
2. Αλλιώς, το μικρό όνομα της κάρτας (το επώνυμο μπορεί να είναι πρώτο).
3. Ονομαστική, με ελληνικά γράμματα και σωστό τόνο, στην ΚΑΘΗΜΕΡΙΝΗ μορφή: Γεώργιος→Γιώργος, Αικατερίνη→Κατερίνα, Ιωάννης→Γιάννης, Αθανάσιος→Θανάσης. Ξένα ονόματα (Galina, Nada): όπως είναι.
4. Αν ΔΕΝ είσαι σίγουρος (μόνο αρχικά, συντομογραφία τράπεζας όπως ATH/VAR/KON, λέξη που δεν είναι όνομα, ασαφές email): γράψε μόνο -

Μία λέξη ή -, χωρίς εξήγηση.

Παραδείγματα:
κάρτα "ΑΘΑΝΑΣΙΟΣ ΤΖΟΒΑΝΑΣ", email giannis.tzovanas → Γιάννης
κάρτα "STAVROS PAPAS", email anastasia.zou2 → Αναστασία
κάρτα "GEORGIOS PETROU", email gpirintzih → Γιώργος
κάρτα "K C ZEAKIS", email zeakiskostis → Κωστής
κάρτα "A ROUSAKI", email nonikarousak → Νόνικα
κάρτα "ATH D ROUMPAS", email roumpast → -
κάρτα "Σπιτι", email gkakoutis95 → -
κάρτα "Maria Papadopoulou", email mpapad85 → Μαρία`,
        }],
      }),
    })
    if (!res.ok) {
      console.error(`[name] Haiku error (${res.status})`)
      return null
    }
    const data = await res.json()
    return (data.content?.[0]?.text || '').trim().replace(/^["«']|["»'.]$/g, '')
  } catch (err) {
    console.error('[name] Haiku failed:', err)
    return null
  }
}

/**
 * Μικρό όνομα σε κλητική, από το όνομα της κάρτας ΚΑΙ το email.
 * Επιστρέφει '' όταν δεν είναι σίγουρο (τότε δεν γράφουμε όνομα στο MailerLite).
 */
export async function buyerFirstNameVocative(rawFullName: string, email: string): Promise<string> {
  const card = (rawFullName || '').trim()
  const emailLocal = (email || '').split('@')[0].toLowerCase()
  const ai = await aiPickFirstName(card, emailLocal)

  // Χωρίς AI (π.χ. λείπει το κλειδί): η παλιά λογική με την κάρτα
  if (ai === null) return card ? firstNameVocative(card) : ''

  if (!ai || ai === '-' || ai.length > 20 || /\s/.test(ai.replace(/-/g, ''))) return ''
  if (!plausible(ai, card, emailLocal)) {
    console.warn(`[name] Απορρίφθηκε «${ai}» (δεν υπάρχει σε κάρτα/email) → κενό`)
    return ''
  }
  const everyday = EVERYDAY[greekKey(ai)] || ai
  return greekVocative(everyday)
}
