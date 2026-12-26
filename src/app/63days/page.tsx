'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useViewPricing, useScrollDepth } from '@/lib/hooks/useAnalyticsHooks'
import UTMCapture from '@/components/UTMCapture'
import { SixtyThreeCTA, SixtyThreeBar, SixtyThreeHeroButton } from '@/components/SixtyThreeOffer'

const GOLD = '#C9A96E'

const broadcastImages = [
  '/broadcast.webp','/broadcast1.webp','/broadcast2.webp','/broadcast3.webp',
  '/broadcast4.webp','/broadcast5.webp','/broadcast6.webp',
]

const testimonialImages = [
  '/testimonial63_1.webp','/Testimonial63_2.webp','/testimonial63_3.webp',
]

function Carousel({ images }: { images: string[] }) {
  const [current, setCurrent] = useState(0)
  const prev = () => setCurrent(c => Math.max(0, c - 1))
  const next = () => setCurrent(c => Math.min(images.length - 1, c + 1))

  return (
    <div className="w-full">
      <div className="relative flex items-center justify-center">
        <button onClick={prev} className="absolute left-0 z-10 w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-400 hover:border-gray-400 hover:text-black transition-all text-sm bg-white shadow-sm">{'<'}</button>
        <div className="w-full flex justify-center px-12">
          <img src={images[current]} alt="" className="rounded-2xl max-w-full max-h-[70vh] object-contain shadow-md" />
        </div>
        <button onClick={next} className="absolute right-0 z-10 w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-400 hover:border-gray-400 hover:text-black transition-all text-sm bg-white shadow-sm">{'>'}</button>
      </div>
      <div className="flex items-center justify-center gap-2 mt-6">
        {images.map((_, i) => (
          <button key={i} onClick={() => setCurrent(i)} aria-label={`Μαρτυρία ${i + 1}`} className="flex items-center justify-center min-h-[24px] min-w-[24px]"><span className={`block h-1.5 rounded-full transition-all ${i === current ? 'bg-black w-6' : 'bg-gray-300 w-1.5'}`} /></button>
        ))}
      </div>
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-3 mb-10">
      <div className="h-px w-8" style={{ backgroundColor: GOLD }} />
      <p className="text-xs font-medium tracking-[0.25em] text-gray-500 uppercase">{children}</p>
      <div className="h-px w-8" style={{ backgroundColor: GOLD }} />
    </div>
  )
}

function AnchorButton({ label, href = '#apofasi' }: { label: string; href?: string }) {
  return (
    <a
      href={href}
      className="inline-block text-white px-10 py-4 rounded-full text-sm font-medium hover:opacity-90 transition-all hover:scale-[1.02] shadow-lg"
      style={{ backgroundColor: GOLD }}
    >
      {label}
    </a>
  )
}

function PageContent() {
  const searchParams = useSearchParams()
  const sid = searchParams.get('sid')
  const [loading, setLoading] = useState(true)

  useScrollDepth('63days')
  const pricingRef = useViewPricing('63days')

  useEffect(() => {
    async function load() {
      if (!sid) { setLoading(false); return }
      try {
        await fetch('/api/manychat/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscriber_id: sid })
        })
      } catch {}
      setLoading(false)
    }
    load()
  }, [sid])

  if (loading) return (
    <>
      <SixtyThreeBar />
      <div className="min-h-screen bg-white flex items-center justify-center">
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={{ width: 40, height: 40, border: '2px solid #000', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin .8s linear infinite' }} />
    </div>
    </>
  )

  return (
    <>
      <SixtyThreeBar />
    <main className="min-h-screen bg-white text-black font-sans">
      <UTMCapture />
      <style>{`html { scroll-behavior: smooth; }`}</style>

      {/* HERO */}
      <section className="pt-16 pb-12 px-6 max-w-3xl mx-auto text-center">
        <p className="text-xs font-medium tracking-[0.3em] uppercase mb-8" style={{ color: GOLD }}>63 Μέρες της Ζωής σου</p>
        <h1 className="text-3xl md:text-5xl font-semibold leading-tight tracking-tight mb-10" style={{ fontFamily: 'Georgia, serif' }}>
          Δεν σου λείπει{' '}<br className="md:hidden" />η θέληση.<br />
          <span className="text-gray-500">Σου λείπει ένα σύστημα να σε κρατάει σε πορεία.</span>
        </h1>
        <SixtyThreeHeroButton />
        <div className="text-left space-y-3 mb-10 max-w-sm mx-auto">
          {[
            ['Εβδομαδιαία καθοδήγηση', 'Ηχητικό και ασκησιολόγιο, κάθε Κυριακή'],
            ['Μία πράξη τη μέρα', '1 με 2 λεπτά'],
            ['Καθημερινά μηνύματα', 'Σε ιδιωτικό κανάλι στο Viber'],
            ['Τελετή αποφοίτησης', 'Online, στο τέλος των 63 ημερών']
          ].map(([title, detail]) => (
            <div key={title} className="flex items-start gap-3">
              <svg className="w-4 h-4 flex-shrink-0 mt-1" viewBox="0 0 20 20" fill="none">
                <path d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" fill="#C9A96E"/>
              </svg>
              <div>
                <p className="font-semibold">{title}</p>
                <p className="text-gray-600 text-sm leading-relaxed">{detail}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-gray-50 rounded-2xl p-8 mb-10 text-center max-w-xl mx-auto">
          <p className="text-gray-700 leading-relaxed">
            Το 63 Μέρες Ζωής είναι ένα σύστημα 9 εβδομάδων. Με μία μικρή πράξη τη μέρα, σε βάζει σε ρυθμό και αλλάζει τον τρόπο που σκέφτεσαι και λειτουργείς.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 max-w-2xl mx-auto mb-12">
          <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm text-left">
            <p className="text-xs tracking-widest text-gray-400 uppercase mb-4">Για 63 μέρες</p>
            <div className="space-y-3">
              {[
                'Ξέρεις τι πρέπει να κάνεις κάθε μέρα',
                'Ξέρεις γιατί το κάνεις',
                'Βλέπεις κάθε μέρα την απόδειξη ότι αλλάζεις'
              ].map((item, i) => (
                <div key={i} className="flex items-start gap-3">
                  <svg className="w-4 h-4 flex-shrink-0 mt-1" viewBox="0 0 20 20" fill="none">
                    <path d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" fill="#C9A96E"/>
                  </svg>
                  <span className="text-gray-600 text-sm leading-relaxed">{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm text-left">
            <p className="text-xs tracking-widest text-gray-400 uppercase mb-4">Σε 63 μέρες αλλάζεις</p>
            <div className="space-y-3">
              {['Σκέψη', 'Συμπεριφορά', 'Ταυτότητα'].map((item, i) => (
                <div key={i} className="flex items-start gap-3">
                  <svg className="w-4 h-4 flex-shrink-0 mt-1" viewBox="0 0 20 20" fill="none">
                    <path d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" fill="#C9A96E"/>
                  </svg>
                  <span className="text-gray-600 text-sm leading-relaxed">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="inline-block bg-gray-50 rounded-2xl px-8 py-6">
          <p className="text-xs tracking-widest text-gray-400 uppercase mb-2">Έναρξη</p>
          <p className="text-2xl font-semibold mb-3" style={{ fontFamily: 'Georgia, serif' }}>Δευτέρα 11/1</p>
          <p className="text-xs text-gray-500">Μετά δεν υπάρχει δυνατότητα εισόδου</p>
        </div>

        <p className="text-sm text-gray-400 mt-8">Δες πως λειτουργεί παρακάτω ↓</p>
      </section>

      {/* ΤΙ ΕΙΝΑΙ ΤΟ 63 ΜΕΡΕΣ ΖΩΗΣ */}
      <section id="pos-leitourgei" className="scroll-mt-8 py-20 px-6 bg-gray-50">
        <div className="max-w-3xl mx-auto">
          <SectionLabel>Τι είναι το 63 μέρες ζωής</SectionLabel>
          <div className="text-gray-700 leading-relaxed space-y-4 mb-12 text-center">
            <p className="text-2xl md:text-3xl font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Ένα δομημένο σύστημα 9 εβδομάδων.</p>
            <p className="text-lg text-gray-500">Με εβδομαδιαία καθοδήγηση<br />και καθημερινή πράξη.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-[#0D0D0D]" style={{ backgroundColor: GOLD }}>1</div>
                <h3 className="text-lg font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Κάθε Κυριακή λαμβάνεις</h3>
              </div>
              <div className="space-y-3 text-gray-600 text-sm">
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Ηχητική καθοδήγηση για την εβδομάδα</span></div>
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Το προσωπικό σου Playbook (πρακτικό οδηγό με ασκήσεις)</span></div>
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Τη συμφωνία που κάνεις με τον εαυτό σου</span></div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-[#0D0D0D]" style={{ backgroundColor: GOLD }}>2</div>
                <h3 className="text-lg font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Κάθε μέρα</h3>
              </div>
              <div className="space-y-3 text-gray-600 text-sm">
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Μηνύματα καθοδήγησης στο ιδιωτικό Viber channel</span></div>
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Μία πράξη 1–2 λεπτών που έχει τεθεί από πριν</span></div>
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Χτίζεις συνέπεια, σπας την υπερανάλυση, παίρνεις τον έλεγχο</span></div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-[#0D0D0D]" style={{ backgroundColor: GOLD }}>3</div>
                <h3 className="text-lg font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Κάθε εβδομάδα</h3>
              </div>
              <div className="space-y-3 text-gray-600 text-sm">
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Κάνεις αυτοστοχασμό</span></div>
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Κάνεις δομημένη αυτοαξιολόγηση</span></div>
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Προχωράς στο επόμενο επίπεδο</span></div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-[#0D0D0D]" style={{ backgroundColor: GOLD }}>4</div>
                <h3 className="text-lg font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Στο τέλος των 63 ημερών</h3>
              </div>
              <div className="space-y-3 text-gray-600 text-sm">
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Online τελετή αποφοίτησης</span></div>
                <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Η στιγμή που βλέπεις τη μεταμόρφωση</span></div>
              </div>
            </div>
          </div>

          <div className="mt-12 text-center space-y-2">
            <p className="text-gray-600">Δεν χρειάζεται χρόνος.</p>
            <p className="text-gray-600">Δεν χρειάζεται διάθεση.</p>
            <p className="text-xl font-semibold text-gray-800 pt-2" style={{ fontFamily: 'Georgia, serif' }}>Χρειάζεται μία μικρή πράξη τη μέρα.</p>
          </div>

          <div className="text-center pt-10">
            <AnchorButton label="Ναι θέλω να λάβω μέρος" />
          </div>
        </div>
      </section>

      {/* ΤΟ ΕΒΔΟΜΑΔΙΑΙΟ PLAYBOOK */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-3xl mx-auto">
          <SectionLabel>Το εβδομαδιαίο Playbook</SectionLabel>
          <div className="text-gray-700 leading-relaxed space-y-4 mb-10 text-center">
            <p className="text-2xl md:text-3xl font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Ο χάρτης που σε κρατάει σταθερό για 7 ημέρες.</p>
            <p className="text-gray-500">Κάθε εβδομάδα ξεκλειδώνεις ένα νέο Playbook.</p>
            <p className="text-sm tracking-widest uppercase" style={{ color: GOLD }}>Μίνιμαλ · Ξεκάθαρο · Αποτελεσματικό</p>
          </div>

          <div className="bg-gray-50 rounded-2xl p-8 md:p-10">
            <p className="text-gray-700 font-medium mb-6 text-center">Μέσα περιλαμβάνει</p>
            <div className="space-y-5">
              {[
                { title: 'Τη συμφωνία με τον εαυτό σου', desc: '7 μέρες, 1 δέσμευση.' },
                { title: 'Τους κανόνες της εβδομάδας', desc: 'Καθαρή δομή → καθαρό μυαλό.' },
                { title: '7 μικρές πράξεις', desc: '1 πράξη/μέρα (1–2 λεπτά).' },
                { title: 'Αναστοχασμό', desc: '3 ερωτήσεις που χτίζουν συνειδητότητα.' },
                { title: 'Αυτοαξιολόγηση', desc: 'Βλέπεις τι κράτησες, τι σου ξέφυγε και πώς συνεχίζεις.' },
              ].map((item, i) => (
                <div key={i} className="flex items-start gap-4">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 mt-0.5 text-[#0D0D0D]" style={{ backgroundColor: GOLD }}>{i+1}</div>
                  <div>
                    <p className="font-semibold text-gray-800 text-sm">{item.title}</p>
                    <p className="text-gray-600 text-sm leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 text-center space-y-2 text-gray-700">
            <p>Κάθε Playbook είναι ένα επίπεδο.</p>
            <p className="font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Μετά τις 63 μέρες, έχεις ολοκληρώσει και τα 9.</p>
          </div>
        </div>
      </section>

      {/* ΤΙ ΔΟΥΛΕΥΕΙΣ ΚΑΘΕ ΕΒΔΟΜΑΔΑ */}
      <section className="pb-20 px-6 bg-white">
        <div className="max-w-xl mx-auto">
          <SectionLabel><span className="block text-center">Τι δουλεύεις{' '}<br className="md:hidden" />κάθε εβδομάδα</span></SectionLabel>
          <ol className="divide-y divide-gray-100 border-y border-gray-100">
            {[
              'Η συμφωνία με τον εαυτό σου',
              'Ηρεμία στο σώμα, καθαρότητα στο μυαλό',
              'Διάλογος με τον εαυτό',
              'Μικρές πράξεις θάρρους',
              'Η μηχανή της αυτοεμπιστοσύνης',
              'Η ενέργεια είναι το νόμισμά σου',
              'Σχέσεις και όρια',
              'Αντίο αναβλητικότητα',
              'Το όραμά σου στον χάρτη',
            ].map((title, i) => (
              <li key={title} className="flex items-center gap-4 py-4">
                <span className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 text-[#0D0D0D]" style={{ backgroundColor: GOLD }}>{i + 1}</span>
                <span className="font-semibold text-gray-800 text-balance">{title}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ΓΙΑΤΙ ΔΟΥΛΕΥΕΙ */}
      <section className="py-20 px-6 bg-gray-50">
        <div className="max-w-2xl mx-auto">
          <SectionLabel>Γιατί δουλεύει</SectionLabel>
          <div className="text-center mb-12">
            <p className="text-2xl md:text-3xl font-semibold mb-2" style={{ fontFamily: 'Georgia, serif' }}>Επειδή δεν βασίζεται στη διάθεση.</p>
            <p className="text-2xl md:text-3xl font-semibold" style={{ fontFamily: 'Georgia, serif', color: GOLD }}>Βασίζεται στη δράση.</p>
          </div>

          <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100 mb-10">
            <p className="text-gray-700 font-medium mb-6 text-center">Κάθε μικρή πράξη</p>
            <div className="space-y-3">
              {[
                'Μειώνει την αντίσταση',
                'Αυξάνει την αυτοπεποίθηση',
                'Χτίζει μια νέα ιστορία για τον εαυτό σου'
              ].map((item, i) => (
                <div key={i} className="flex items-start gap-3 text-gray-600 text-sm">
                  <span className="text-gray-500 mt-0.5">•</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="text-center space-y-3">
            <p className="text-2xl font-semibold" style={{ fontFamily: 'Georgia, serif', color: GOLD }}>63 πράξεις = 63 αποδείξεις.</p>
            <p className="text-gray-600">Οι αποδείξεις αλλάζουν την ταυτότητα.</p>
            <p className="text-gray-600">Η ταυτότητα αλλάζει τη ζωή.</p>
          </div>

          <div className="text-center pt-10">
            <AnchorButton label="Μπαίνω στο πρόγραμμα" />
          </div>
        </div>
      </section>

      {/* ΦΑΝΤΑΣΟΥ ΤΟΝ ΕΑΥΤΟ ΣΟΥ */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-2xl mx-auto">
          <SectionLabel>Φαντάσου τον εαυτό σου σε 63 μέρες</SectionLabel>
          <div className="bg-gradient-to-b from-gray-50 to-white rounded-2xl p-10 md:p-12 border border-gray-100">
            <div className="text-gray-700 leading-loose space-y-3 text-center text-lg">
              <p>Φαντάσου να ξυπνάς με καθαρό μυαλό.</p>
              <p>Να ξέρεις τι κάνεις κάθε μέρα και γιατί.</p>
              <p>Να σταματήσει η υπερανάλυση.</p>
              <p>Να μπορείς να λες &ldquo;όχι&rdquo;.</p>
              <p>Να μη σε κυβερνά η γνώμη των άλλων.</p>
              <p>Να νιώθεις ξανά τον έλεγχο.</p>
              <p>Να έχεις ρυθμό.</p>
              <p>Να έχεις κατεύθυνση.</p>
              <p className="text-2xl font-semibold pt-4" style={{ fontFamily: 'Georgia, serif', color: GOLD }}>Να έχεις εσένα.</p>
            </div>
          </div>
          <p className="text-center text-gray-500 mt-8 italic">Αυτό είναι το αποτέλεσμα των 63 Μερών Ζωής.</p>
        </div>
      </section>

      {/* ΤΙ ΑΛΛΑΖΕΙ ΣΕ ΣΕΝΑ */}
      <section className="py-20 px-6 bg-gray-50">
        <div className="max-w-3xl mx-auto">
          <SectionLabel>Τι αλλάζει σε σένα</SectionLabel>
          <p className="text-gray-600 mb-10 text-center">Μετά τις 63 μέρες</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              'Η υπερανάλυση κοπάζει',
              'Ξυπνάς με καθαρό μυαλό',
              'Λες "όχι" χωρίς ενοχές',
              'Βάζεις όρια χωρίς φόβο',
              'Η γνώμη των άλλων δεν σε ορίζει',
              'Η παρουσία σου δυναμώνει',
              'Η σχέση σου με τον εαυτό σου αλλάζει',
              'Μπορείς να ονειρευτείς ξανά',
              'Νιώθεις ότι έχεις ξανά τον έλεγχο',
            ].map((item, i) => (
              <div key={i} className="bg-white rounded-xl p-5 border border-gray-100 flex items-start gap-3">
                <svg className="w-4 h-4 flex-shrink-0 mt-1" viewBox="0 0 20 20" fill="none">
                  <path d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" fill="#C9A96E"/>
                </svg>
                <span className="text-gray-700 text-sm">{item}</span>
              </div>
            ))}
          </div>
          <div className="mt-12 text-center space-y-2">
            <p className="text-xl font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Αυτή είναι η αλλαγή ταυτότητας.</p>
            <p className="text-sm tracking-[0.2em] uppercase" style={{ color: GOLD }}>Ήρεμη · Βαθιά · Σταθερή</p>
          </div>
          <div className="text-center pt-10">
            <AnchorButton label="Ναι θέλω αυτή την αλλαγή" />
          </div>
        </div>
      </section>

      {/* WITHIN PATH */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-2xl mx-auto text-center">
          <SectionLabel>The Within Path™</SectionLabel>
          <div className="text-gray-700 leading-relaxed space-y-3 mb-10">
            <p>Η μέθοδος που μέχρι τώρα υπήρχε μόνο στο 1-1 coaching.</p>
            <p>Τώρα σε μορφή συστήματος.</p>
          </div>
          <p className="text-lg font-semibold mb-10" style={{ fontFamily: 'Georgia, serif', color: GOLD }}>5 στάδια → 63 πράξεις → 1 νέα ταυτότητα</p>

          <div className="space-y-3 max-w-md mx-auto">
            {[
              { stage: 'AWAKE', desc: 'Βλέπεις καθαρά' },
              { stage: 'PAUSE', desc: 'Σταματάς το νοητικό θόρυβο' },
              { stage: 'REMEMBER', desc: 'Επανασυνδέεσαι με αυτό που είσαι' },
              { stage: 'ALIGN', desc: 'Ευθυγραμμίζεσαι με ό,τι έχει νόημα' },
              { stage: 'EMBODY', desc: 'Ζεις τη νέα σου εκδοχή' },
            ].map((item, i) => (
              <div key={i} className="bg-gray-50 rounded-xl p-5 flex items-center gap-4 text-left">
                <span className="text-xs font-bold tracking-widest" style={{ color: GOLD, minWidth: 90 }}>{item.stage}</span>
                <span className="text-gray-700 text-sm">{item.desc}</span>
              </div>
            ))}
          </div>
          <p className="text-gray-500 text-sm mt-10 tracking-[0.2em] uppercase" style={{ color: GOLD }}>Απλό · Καθαρό · Μεταμορφωτικό</p>
        </div>
      </section>

      {/* VIBER CHANNEL */}
      <section className="py-20 px-6 bg-gray-50">
        <div className="max-w-3xl mx-auto">
          <SectionLabel>Viber broadcast channel</SectionLabel>
          <div className="text-gray-700 leading-relaxed space-y-3 mb-10 text-center">
            <p className="text-2xl font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Δεν θα πορευτείς μόνος σου.</p>
            <p className="text-gray-500">Μπαίνεις σε ένα ιδιωτικό κανάλι όπου λαμβάνεις</p>
          </div>
          <div className="bg-white rounded-2xl p-8 border border-gray-100 shadow-sm max-w-md mx-auto mb-10">
            <div className="space-y-3 text-gray-700 text-sm">
              <div className="flex items-start gap-3"><span style={{ color: GOLD }}>▸</span><span>Καθημερινές υπενθυμίσεις</span></div>
              <div className="flex items-start gap-3"><span style={{ color: GOLD }}>▸</span><span>Μικρά ηχητικά</span></div>
              <div className="flex items-start gap-3"><span style={{ color: GOLD }}>▸</span><span>Νοητικές άγκυρες</span></div>
              <div className="flex items-start gap-3"><span style={{ color: GOLD }}>▸</span><span>Καθοδήγηση για να μην βγεις από τροχιά</span></div>
            </div>
          </div>
          <p className="text-center mb-10">
            <span className="inline-block bg-white rounded-full px-6 py-3 text-sm font-semibold border border-gray-100" style={{ color: GOLD }}>
              Αυξάνει τη συνέπεια ×10
            </span>
          </p>
          <Carousel images={broadcastImages} />
        </div>
      </section>

      {/* ΤΕΛΕΤΗ ΑΠΟΦΟΙΤΗΣΗΣ */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-2xl mx-auto">
          <SectionLabel>Τελετή αποφοίτησης</SectionLabel>
          <p className="text-gray-700 leading-relaxed text-center mb-10">Στο τέλος του προγράμματος υπάρχει online τελετή αποφοίτησης.</p>
          <div className="bg-gray-50 rounded-2xl p-8 mb-8">
            <p className="text-gray-700 font-medium mb-6 text-center">Είναι η στιγμή που</p>
            <div className="space-y-3 text-gray-600 text-sm max-w-md mx-auto">
              <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Κλείνεις έναν κύκλο</span></div>
              <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Βλέπεις τη μεταμόρφωση καθαρά</span></div>
              <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Αναγνωρίζεις τον νέο σου εαυτό</span></div>
              <div className="flex items-start gap-3"><span className="text-gray-500 mt-0.5">•</span><span>Μπαίνεις στην επόμενη φάση της ζωής σου</span></div>
            </div>
          </div>
          <div className="text-center space-y-2 text-gray-700">
            <p>Είναι η απόδειξη ότι ολοκλήρωσες κάτι δύσκολο.</p>
            <p className="text-lg font-semibold" style={{ fontFamily: 'Georgia, serif' }}>Και κανείς δεν μπορεί να στο πάρει.</p>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="py-20 px-6 bg-gray-50">
        <div className="max-w-2xl mx-auto">
          <SectionLabel>Αυτοί το έζησαν</SectionLabel>
          <Carousel images={testimonialImages} />
        </div>
      </section>

      {/* ΓΙΑ ΠΟΙΟΝ ΕΙΝΑΙ */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-2xl mx-auto">
          <SectionLabel>Για ποιον είναι</SectionLabel>
          <p className="text-gray-700 mb-8 text-center font-medium">Για σένα που</p>
          <div className="space-y-3 max-w-md mx-auto mb-10">
            {[
              'Θέλεις πίσω την ψυχική ηρεμία',
              'Θέλεις να σταματήσει η υπερανάλυση',
              'Θέλεις να βάζεις όρια',
              'Θέλεις πειθαρχία χωρίς πίεση',
              'Έχεις κουραστεί να ξεκινάς και να σταματάς',
              'Ψάχνεις μια καθαρή, σταθερή αλλαγή',
            ].map((item, i) => (
              <div key={i} className="bg-gray-50 rounded-xl p-4 flex items-start gap-3">
                <svg className="w-4 h-4 flex-shrink-0 mt-1" viewBox="0 0 20 20" fill="none">
                  <path d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" fill="#C9A96E"/>
                </svg>
                <span className="text-gray-700 text-sm">{item}</span>
              </div>
            ))}
          </div>
          <div className="text-center space-y-2 text-gray-700">
            <p>Αν αυτό σε περιγράφει</p>
            <p className="text-xl font-semibold" style={{ fontFamily: 'Georgia, serif' }}>οι 63 μέρες Ζωής είναι για εσένα.</p>
          </div>
        </div>
      </section>

      {/* ΠΟΙΟΣ ΘΑ ΣΕ ΚΑΘΟΔΗΓΕΙ */}
      <section className="py-20 px-6 bg-black text-white">
        <div className="max-w-3xl mx-auto text-center">
          <div className="flex items-center justify-center gap-3 mb-10">
            <div className="h-px w-8" style={{ backgroundColor: GOLD }} />
            <p className="text-xs font-medium tracking-[0.25em] text-gray-400 uppercase">Ποιος θα σε καθοδηγεί</p>
            <div className="h-px w-8" style={{ backgroundColor: GOLD }} />
          </div>
          <h2 className="text-4xl md:text-5xl font-semibold mb-3" style={{ fontFamily: 'Georgia, serif' }}>Προκόπης Κούκης</h2>
          <p className="text-sm text-gray-400 mb-10">Coach και ιδρυτής του WithinSuccess.<br />Δημιουργός της μεθόδου The Within Path™.</p>
          <div className="grid grid-cols-3 gap-2 md:gap-3 mb-10">
            {['/prokopis_stage_63.webp', '/prokopis_seminar_63.webp', '/prokopis_corporate_63.webp'].map((src) => (
              <img key={src} src={src} alt="Ο Προκόπης Κούκης σε σεμινάριο" loading="lazy" className="w-full aspect-[4/5] object-cover rounded-xl" />
            ))}
          </div>
          <div className="text-gray-300 leading-relaxed space-y-4 mb-12 max-w-xl mx-auto">
            <p>7 χρόνια δουλεύει με ανθρώπους<br />που θέλουν να αλλάξουν τα μοτίβα<br />που τους κρατούν πίσω.</p>
            <p>Σε ατομικές συνεδρίες.<br />Σε σεμινάρια δια ζώσης. Σε εταιρείες.</p>
            <p>Πάνω από 5.000 άνθρωποι<br />έχουν περάσει από τα προγράμματά του.</p>
            <p className="text-white">Το 63 Μέρες Ζωής είναι η μέθοδος<br />που μέχρι τώρα έδινε μόνο στο 1-1.</p>
          </div>
          <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto">
            {[['5.000+', 'στα προγράμματα'], ['900+', 'προσωπικά'], ['192k', 'κοινότητα Instagram']].map(([n, l]) => (
              <div key={l}>
                <p className="text-3xl md:text-4xl font-semibold" style={{ fontFamily: 'Georgia, serif', color: GOLD }}>{n}</p>
                <p className="text-xs text-gray-400 mt-1 uppercase tracking-widest">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Η ΑΠΟΦΑΣΗ */}
      <section id="apofasi" ref={pricingRef} className="py-20 px-6 bg-gray-50 scroll-mt-8">
        <div className="max-w-xl mx-auto text-center">
          <SectionLabel>Η απόφαση</SectionLabel>
          <h2 className="text-4xl md:text-5xl font-semibold mb-10" style={{ fontFamily: 'Georgia, serif' }}>Η στιγμή είναι τώρα.</h2>
          <div className="text-gray-700 leading-relaxed space-y-3 mb-12">
            <p>Το πρόγραμμα ξεκινάει τη Δευτέρα 11/1.</p>
            <p>Από εκεί και πέρα δεν υπάρχει δυνατότητα συμμετοχής.</p>
            <p>Οι θέσεις είναι περιορισμένες.</p>
            <p className="text-lg font-semibold pt-4" style={{ fontFamily: 'Georgia, serif' }}>Η αναβολή είναι η πρώτη σκέψη που πρέπει να νικήσεις.</p>
          </div>
          <div id="waitlist">
            <SixtyThreeCTA source="63days" />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-2xl mx-auto">
          <SectionLabel>Συχνές ερωτήσεις</SectionLabel>
          <div className="space-y-3">
            {[
              { q: 'Τι γίνεται αν χάσω μία μέρα;', a: 'Συνεχίζεις κανονικά. Δεν αναπληρώνεις. Η κατεύθυνση μετράει.' },
              { q: 'Πόσο χρόνο χρειάζεται καθημερινά;', a: '1-2 λεπτά. Η μικρή πράξη νικά την υπερανάλυση.' },
              { q: 'Τι γίνεται αν δεν έχω διάθεση;', a: 'Το πρόγραμμα δουλεύει χωρίς διάθεση. Οι πράξεις εκτελούνται πριν αντισταθεί το μυαλό.' },
              { q: 'Τι γίνεται αν δεν ξέρω από αυτοβελτίωση;', a: 'Δεν χρειάζεται εμπειρία. Κάθε μέρα ένα ξεκάθαρο βήμα. Τίποτα να σκέφτεσαι.' },
              { q: 'Θα χρειαστεί να μιλήσω σε άλλους;', a: 'Όχι. Το Viber channel είναι μονόδρομο. Λαμβάνεις, δεν εκτίθεσαι.' },
              { q: 'Τι γίνεται αν χάσω την τελετή αποφοίτησης;', a: 'Θα έχεις πρόσβαση στην καταγραφή.' },
              { q: 'Θα έχω υποστήριξη σε όλη τη διάρκεια;', a: 'Ναι. Καθημερινή παρουσία στο Viber channel και εβδομαδιαία καθοδήγηση.' },
              { q: 'Πόσο δύσκολο είναι;', a: 'Μία πράξη 1-2 λεπτών τη μέρα. Το πλαίσιο κάνει τη δουλειά, όχι η θέλησή σου.' },
              { q: 'Τι ακριβώς αλλάζει σε 63 μέρες;', a: 'Σκέψη, συμπεριφορά, ταυτότητα. Βήμα βήμα, πράξη πράξη.' },
            ].map((item, i) => (
              <details key={i} className="bg-gray-50 rounded-xl px-6 group">
                <summary className="py-5 cursor-pointer flex items-center justify-between text-sm font-medium text-gray-800 hover:text-black list-none">
                  <span>{item.q}</span>
                  <span className="text-gray-400 group-open:rotate-45 transition-transform text-lg ml-4">+</span>
                </summary>
                <p className="pb-5 text-sm text-gray-600 leading-relaxed">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-20 px-6 bg-gray-50">
        <div className="max-w-xl mx-auto text-center">
          <h2 className="text-3xl font-semibold mb-10" style={{ fontFamily: 'Georgia, serif' }}>Κατοχύρωση θέσης</h2>
          <SixtyThreeCTA source="63days" />
          <p className="text-xs text-gray-400 mt-10">
            Για οποιαδήποτε απορία μη διστάσεις να επικοινωνήσεις μαζί μας στο hello@withinsuccess.gr
          </p>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="py-12 px-6 bg-white border-t border-gray-100">
        <div className="max-w-6xl mx-auto flex flex-col items-center gap-4 text-center">
          <span className="text-lg font-semibold tracking-tight" style={{ fontFamily: 'Georgia, serif' }}>WithinSuccess</span>
          <p className="text-xs text-gray-400">© 2026 WithinSuccess</p>
          <p className="text-xs text-gray-400">hello@withinsuccess.gr</p>
        </div>
      </footer>
    </main>
    </>
  )
}

export default function SixtyThreeDaysPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <PageContent />
    </Suspense>
  )
}