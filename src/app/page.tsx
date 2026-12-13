"use client";
import { useState, useEffect, useRef } from "react";
import Image from 'next/image'
import Footer from "@/components/Footer";
import SiteNav from "@/components/SiteNav";
import { LazyVideo } from "@/components/LazyVideo";
import MetaPixel from "@/components/MetaPixel";
import UTMCapture from '@/components/UTMCapture';
import SixtyThreeHomeBanner from '@/components/SixtyThreeHomeBanner';
import { isSixtyThreeClosed, SIXTY_THREE_START_SHORT } from '@/lib/sixtyThree';

const SEMINAR1 = "https://videos.withinsuccess.gr/seminar1_compressed.mp4";
const SEMINAR2 = "https://videos.withinsuccess.gr/seminar2_compressed.mp4";
const TESTIMONIAL1 = "https://videos.withinsuccess.gr/testimonial1.mp4";
const TESTIMONIAL2 = "https://videos.withinsuccess.gr/testimonial2.mp4";
const GOLD = '#C9A96E';

const reviews = [
  { text: "Όλα ξεκίνησαν πριν 3 χρόνια που έπαθα την πρώτη κρίση πανικού. Σταδιακά άρχισα να μην μπορώ να διαχειριστώ καμία κατάσταση. Μετά από κάθε συνεδρία άρχισα να νιώθω δυνατή όπως παλιά. Σήμερα αισθάνομαι δυνατή, ήρεμη και μπορώ να σταθώ στα πόδια μου.", name: "Ανθούλα Ευαγγελίδη", sub: "Google Review · Local Guide", color: "#4285F4" },
  { text: "Είμαι ευγνώμων με τη συνεργασία μας. Συνιστώ ανεπιφύλακτα το πρόγραμμα των 30 ημερών. Είχα κρίσεις πανικού και αγχώδη διαταραχή και ακολουθώντας το πρόγραμμα κατάφερα να επανέλθω. Οι συνεδρίες με βοήθησαν να συνειδητοποιήσω τι μου δημιουργούσε το άγχος.", name: "Litsa Kafousi", sub: "Google Review", color: "#34A853" },
  { text: "Είναι ο άνθρωπος που θα εμπιστεύομαι κάθε φορά όταν θα νιώθω ότι θέλω καθοδήγηση. Κάθε συνεδρία ήτανε πολύτιμη για εμένα.", name: "Anjeza Lushaj", sub: "Google Review", color: "#EA4335" },
  { text: "Ο Προκόπης με βοήθησε πραγματικά σε μια δύσκολη περίοδο. Είναι άνθρωπος που ακούει, καταλαβαίνει και σε στηρίζει με ουσιαστικό τρόπο. Ειλικρινής, υποστηρικτικός και ανθρώπινος.", name: "Alexandros Neofytos", sub: "Google Review", color: "#FBBC05" },
  { text: "Μέσα σε 3 μήνες με τη βοήθεια του Προκόπη και σίγουρα με προσωπική σκληρή δουλειά άλλαξα συνήθειες και μοτίβα που με πήγαιναν πίσω στη ζωή μου επί χρόνια. Με την καθοδήγησή του δεν έχεις να χάσεις τίποτα παρά μόνο να κερδίσεις.", name: "Λεάνα Μπάκι", sub: "Google Review", color: "#4285F4" },
  { text: "Ανακάλυψα τον Προκόπη μέσω Instagram και από τότε παρακολούθησα σεμινάρια και ατομικές συνεδρίες. Κάθε φορά θέτουμε στόχους και πραγματικά βλέπω εξέλιξη. Μεταδίδει φοβερή ενέργεια, είναι αυθεντικός και τον προτείνω ανεπιφύλακτα!", name: "Αναστασία Λεωνιδοπούλου", sub: "Google Review · Local Guide", color: "#34A853" },
  { text: "Δεν είναι απλώς coach, είναι άνθρωπος που σε βλέπει, σε ακούει και σε βοηθά να θυμηθείς ποιος πραγματικά είσαι. Κάθε συζήτηση μαζί του αφήνει καθαρότητα, ηρεμία και πίστη ότι μπορείς να αλλάξεις ό,τι σε βαραίνει.", name: "Alexandra Skouria", sub: "Google Review · Local Guide", color: "#EA4335" },
  { text: "Εύστοχος, βαθιά ενημερωμένος και ικανός καθοδηγητής στο σωστό τρόπο σκέψης. Άψογος ακροατής που σε βοηθά να ξεδιπλώνεις πτυχές του χαρακτήρα σου και της ζωής σου με άνεση. Κάθε συνάντηση μαζί του είναι μοναδική.", name: "N V", sub: "Google Review", color: "#FBBC05" },
  { text: "Με τον Προκόπη ξεκινήσαμε συνεδρίες με σκοπό ουσιαστικά να ξαναβρώ τον εαυτό μου. Ήταν το καλύτερο δώρο που έκανα στον εαυτό μου. Κατάφερα να νικήσω φόβους και να γίνω πιο δραστήριος και χαρούμενος. Ο Προκόπης θα σου δώσει όλα τα εφόδια για να φτάσεις στον στόχο σου.", name: "Nikos D", sub: "Google Review", color: "#4285F4" },
  { text: "Πραγματικά εξαιρετική εμπειρία. Αυτό το πρόγραμμα σε βοηθάει να χτίσεις συνήθειες βήμα βήμα και με μέθοδο, προκειμένου να επιτύχεις πράγματα που προηγουμένως φάνταζαν αρκετά δύσκολα. Αυτό το πρόγραμμα μπορεί πραγματικά να σε αλλάξει.", name: "Νίκος Ολύμπιος", sub: "Google Review", color: "#34A853" },
];

export default function Home() {
  const [current, setCurrent] = useState(0);
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 3) % reviews.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const prev = () => setCurrent((c) => (c - 3 + reviews.length) % reviews.length);
  const next = () => setCurrent((c) => (c + 3) % reviews.length);
  const prevOne = () => setCurrent((c) => (c - 1 + reviews.length) % reviews.length);
  const nextOne = () => setCurrent((c) => (c + 1) % reviews.length);

  const handleTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.changedTouches[0].screenX; };
  const handleTouchEnd = (e: React.TouchEvent) => {
    touchEndX.current = e.changedTouches[0].screenX;
    if (touchStartX.current - touchEndX.current > 50) nextOne();
    if (touchEndX.current - touchStartX.current > 50) prevOne();
  };

  const visible = [
    reviews[current % reviews.length],
    reviews[(current + 1) % reviews.length],
    reviews[(current + 2) % reviews.length],
  ];

  return (
    <main className="min-h-screen bg-white text-black font-sans">
      <UTMCapture />
      <MetaPixel />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Person",
              "@id": "https://withinsuccess.gr/#prokopis",
              "name": "Προκόπης Κούκης",
              "url": "https://withinsuccess.gr",
              "image": "https://withinsuccess.gr/prokopis_about.webp",
              "jobTitle": "Life Coach & Personal Development Expert",
              "description": "Life Coach και ειδικός προσωπικής ανάπτυξης. Ιδρυτής του WithinSuccess. 7+ χρόνια εμπειρία, 900+ άνθρωποι.",
              "worksFor": { "@id": "https://withinsuccess.gr/#org" },
              "sameAs": [
                "https://www.instagram.com/withinsuccess/",
                "https://www.youtube.com/@Prokopiskoukis",
                "https://open.spotify.com/show/3j08JeSsHOAoEWUnhiRjYy"
              ]
            },
            {
              "@type": "Organization",
              "@id": "https://withinsuccess.gr/#org",
              "name": "WithinSuccess",
              "url": "https://withinsuccess.gr",
              "logo": "https://withinsuccess.gr/logo.png",
              "description": "Ελληνική πλατφόρμα προσωπικής ανάπτυξης. Coaching, σεμινάρια και digital προγράμματα για αλλαγή νοοτροπίας και εσωτερικής ιστορίας.",
              "founder": { "@id": "https://withinsuccess.gr/#prokopis" },
              "email": "hello@withinsuccess.gr",
              "sameAs": [
                "https://www.instagram.com/withinsuccess/",
                "https://www.youtube.com/@Prokopiskoukis",
                "https://open.spotify.com/show/3j08JeSsHOAoEWUnhiRjYy"
              ]
            }
          ]
        }) }}
      />

      <SiteNav ctaHref="/assessment" ctaLabel="Ξεκίνα εδώ →" banner={<SixtyThreeHomeBanner />} />

      {/* HERO */}
      <section className={`${isSixtyThreeClosed() ? "pt-32" : "pt-44"} pb-16 px-6 max-w-6xl mx-auto`}>
        <div className="grid md:grid-cols-2 gap-16 items-center">
          <div className="flex flex-col gap-8">
            <h1 className="text-4xl md:text-5xl font-semibold leading-tight tracking-tight" style={{fontFamily: 'Georgia, serif'}}>
              Η ζωή αλλάζει<br />όταν αλλάξει<br />η εσωτερική ιστορία.
            </h1>
            <p className="text-lg text-gray-500 leading-relaxed">
              Δεν έχεις χαθεί. Απλώς κανείς δεν σου είπε ποτέ ότι η ιστορία που λες στον εαυτό σου μπορεί να αλλάξει.
            </p>
            <div className="flex flex-col gap-3">
              {isSixtyThreeClosed() ? (
                <a href="https://calendly.com/withinsuccess1/withinsuccess?a1=%CE%91%CF%84%CE%BF%CE%BC%CE%B9%CE%BA%CE%AD%CF%82%20%CF%83%CF%85%CE%BD%CE%B5%CE%B4%CF%81%CE%AF%CE%B5%CF%82" target="_blank" rel="noopener noreferrer" className="self-start text-[#0D0D0D] px-8 py-4 rounded-full text-sm font-medium hover:opacity-90 transition-opacity" style={{backgroundColor: GOLD}}>
                  Κλείσε δωρεάν συνεδρία ενημέρωσης →
                </a>
              ) : (
                <>
                  <a href="/63days" className="self-start text-[#0D0D0D] px-8 py-4 rounded-full text-sm font-medium hover:opacity-90 transition-opacity" style={{backgroundColor: GOLD}}>
                    63 Μέρες Ζωής · Έναρξη {SIXTY_THREE_START_SHORT} →
                  </a>
                  <a href="https://calendly.com/withinsuccess1/withinsuccess?a1=%CE%91%CF%84%CE%BF%CE%BC%CE%B9%CE%BA%CE%AD%CF%82%20%CF%83%CF%85%CE%BD%CE%B5%CE%B4%CF%81%CE%AF%CE%B5%CF%82" target="_blank" rel="noopener noreferrer" className="self-start text-sm text-gray-500 underline underline-offset-4 hover:text-black transition-colors">
                    ή κλείσε δωρεάν συνεδρία ενημέρωσης
                  </a>
                </>
              )}
            </div>
            <div className="flex gap-8 pt-4 border-t border-gray-100">
              <div><span className="text-2xl font-semibold">900+</span><p className="text-xs text-gray-500 mt-1">Άτομα</p></div>
              <div><span className="text-2xl font-semibold">300.000+</span><p className="text-xs text-gray-500 mt-1">Community</p></div>
              <div><span className="text-2xl font-semibold">173k</span><p className="text-xs text-gray-500 mt-1">Instagram</p></div>
              <div><span className="text-2xl font-semibold">7+</span><p className="text-xs text-gray-500 mt-1">Χρόνια</p></div>
            </div>
          </div>
          <div className="relative rounded-2xl overflow-hidden aspect-[4/5]">
            <Image src="/withinsuccess_head.webp" alt="Προκόπης Κούκης - Life Coach WithinSuccess" className="w-full h-full object-cover object-center" fill priority sizes="(max-width: 768px) 100vw, 50vw"/>
          </div>
        </div>
      </section>

      {/* WITHIN PATH */}
      <section id="within-path" className="py-16 px-6 bg-gray-50">
        <div className="max-w-6xl mx-auto">
          <div className="mb-12">
            <p className="text-sm font-medium tracking-widest text-gray-500 uppercase mb-3">The Within Path</p>
            <h2 className="text-3xl md:text-4xl font-semibold leading-tight" style={{fontFamily: 'Georgia, serif'}}>
              Η αλλαγή έχει δρόμο.
            </h2>
            <p className="text-lg text-gray-500 mt-4 max-w-xl">
              Το Within Path™ είναι η μέθοδος που έχει βοηθήσει 900+ ανθρώπους να περάσουν από το φόβο στη δύναμη.
            </p>
          </div>
          <div className="grid md:grid-cols-5 gap-4">
            {[
              { num: '01', title: 'Awake', desc: 'Βλέπεις τι πραγματικά συμβαίνει.' },
              { num: '02', title: 'Pause', desc: 'Σταματάς τον αυτόματο πιλότο.' },
              { num: '03', title: 'Remember', desc: 'Επιστρέφεις σε αυτό που ξέρεις ήδη.' },
              { num: '04', title: 'Align', desc: 'Συγχρονίζεις σκέψη, συναίσθημα, πράξη.' },
              { num: '05', title: 'Embody', desc: 'Ζεις διαφορετικά.' },
            ].map((step) => (
              <div key={step.num} className="flex flex-col gap-3 p-6 border border-gray-100 rounded-2xl hover:border-gray-300 transition-colors">
                <span className="text-xs font-medium text-gray-500 tracking-widest">{step.num}</span>
                <h3 className="text-lg font-semibold" style={{fontFamily: 'Georgia, serif'}}>{step.title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ABOUT TEASER */}
      <section className="py-16 px-6 bg-white">
        <div className="max-w-6xl mx-auto">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <div className="relative rounded-2xl overflow-hidden aspect-[4/5]">
              <Image src="/prokopis_about.webp" alt="Προκόπης Κούκης - Personal Development Coach Αθήνα" className="w-full h-full object-cover object-[right_top]" fill sizes="(max-width: 768px) 100vw, 50vw"/>
            </div>
            <div className="flex flex-col gap-6">
              <p className="text-sm font-medium tracking-widest text-gray-500 uppercase">Ο Προκοπης Κουκης</p>
              <h2 className="text-3xl md:text-4xl font-semibold leading-tight" style={{fontFamily: 'Georgia, serif'}}>
                Δεν το επέλεξα.
              </h2>
              <div className="flex flex-col gap-3 text-lg text-gray-500 leading-relaxed">
                <p>Κάποια στιγμή με χρειάστηκε ένας δικός μου άνθρωπος.</p>
                <p>Έπρεπε να βρω τον τρόπο να βοηθήσω.</p>
                <p>Και δεν σταμάτησα από τότε.</p>
              </div>
              <a href="/about" className="self-start text-sm font-medium border border-black px-6 py-3 rounded-full hover:bg-black hover:text-white transition-all">
                Μάθε περισσότερα →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SEMINAR */}
      <section className="py-16 px-6 bg-gray-50">
        <div className="max-w-6xl mx-auto">
          <div className="mb-12">
            <p className="text-sm font-medium tracking-widest text-gray-500 uppercase mb-3">Live Experience</p>
            <h2 className="text-3xl md:text-4xl font-semibold leading-tight" style={{fontFamily: 'Georgia, serif'}}>
              Δες τι συμβαίνει σε ένα seminar.
            </h2>
            <p className="text-lg text-gray-500 mt-4">2.5 ώρες. Καμία θεωρία. Μόνο αλλαγή.</p>
          </div>
          <div className="grid grid-cols-2 gap-4 md:gap-8">
            <div className="relative rounded-2xl overflow-hidden aspect-[9/16]">
              <LazyVideo src={SEMINAR1} className="w-full h-full object-cover">
                <track kind="captions" srcLang="el" label="Ελληνικά" default />
              </LazyVideo>
            </div>
            <div className="relative rounded-2xl overflow-hidden aspect-[9/16]">
              <LazyVideo src={SEMINAR2} className="w-full h-full object-cover">
                <track kind="captions" srcLang="el" label="Ελληνικά" default />
              </LazyVideo>
            </div>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="py-16 px-6 bg-white">
        <div className="max-w-6xl mx-auto">
          <div className="mb-12">
            <p className="text-sm font-medium tracking-widest text-gray-500 uppercase mb-3">Αυτοι το εζησαν</p>
            <h2 className="text-3xl md:text-4xl font-semibold leading-tight" style={{fontFamily: 'Georgia, serif'}}>
              Πραγματικές ιστορίες.
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-4 md:gap-8 mb-16">
            <div className="relative rounded-2xl overflow-hidden aspect-[9/16]">
              <LazyVideo src={TESTIMONIAL1} className="w-full h-full object-cover">
                <track kind="captions" srcLang="el" label="Ελληνικά" default />
              </LazyVideo>
            </div>
            <div className="relative rounded-2xl overflow-hidden aspect-[9/16]">
              <LazyVideo src={TESTIMONIAL2} className="w-full h-full object-cover">
                <track kind="captions" srcLang="el" label="Ελληνικά" default />
              </LazyVideo>
            </div>
          </div>
          <div className="hidden md:grid md:grid-cols-3 gap-8">
            {visible.map((review, i) => (
              <div key={i} className="flex flex-col gap-4 p-8 bg-white rounded-2xl border border-gray-100">
                <div className="flex gap-1 text-yellow-400 text-sm">★★★★★</div>
                <p className="text-gray-600 leading-relaxed text-sm">"{review.text}"</p>
                <div className="flex items-center gap-2 mt-auto">
                  <div className="w-5 h-5 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{background: review.color}}>G</div>
                  <p className="text-sm font-medium text-gray-900">{review.name}</p>
                </div>
                <p className="text-xs text-gray-500">{review.sub}</p>
              </div>
            ))}
          </div>
          <div className="md:hidden" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
            <div className="flex flex-col gap-4 p-8 bg-white rounded-2xl border border-gray-100">
              <div className="flex gap-1 text-yellow-400 text-sm">★★★★★</div>
              <p className="text-gray-600 leading-relaxed text-sm">"{reviews[current].text}"</p>
              <div className="flex items-center gap-2 mt-auto">
                <div className="w-5 h-5 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0" style={{background: reviews[current].color}}>G</div>
                <p className="text-sm font-medium text-gray-900">{reviews[current].name}</p>
              </div>
              <p className="text-xs text-gray-500">{reviews[current].sub}</p>
            </div>
            <p className="text-center text-xs text-gray-500 mt-3">← σύρε για περισσότερα →</p>
          </div>
          <div className="flex items-center justify-center gap-4 mt-8">
            <button onClick={prev} aria-label="Προηγούμενη μαρτυρία" className="hidden md:flex w-8 h-8 rounded-full border border-gray-200 items-center justify-center text-gray-400 hover:border-gray-400 hover:text-black transition-all text-sm">←</button>
            <div className="flex gap-2">
              {reviews.map((_, i) => (
                <button key={i} onClick={() => setCurrent(i)} aria-label={`Μαρτυρία ${i + 1}`} className="flex items-center justify-center min-h-[24px] min-w-[24px]"><span className={`block h-1.5 rounded-full transition-all ${current === i ? 'bg-black w-4' : 'bg-gray-300 w-1.5'}`} /></button>
              ))}
            </div>
            <button onClick={next} aria-label="Επόμενη μαρτυρία" className="hidden md:flex w-8 h-8 rounded-full border border-gray-200 items-center justify-center text-gray-400 hover:border-gray-400 hover:text-black transition-all text-sm">→</button>
          </div>
        </div>
      </section>

      {/* HOW I WORK */}
      <section className="py-16 px-6 bg-gray-50">
        <div className="max-w-6xl mx-auto">
          <div className="mb-12">
            <p className="text-sm font-medium tracking-widest text-gray-500 uppercase mb-3">Πως δουλευουμε μαζι</p>
            <h2 className="text-3xl md:text-4xl font-semibold leading-tight" style={{fontFamily: 'Georgia, serif'}}>
              Διάλεξε το επόμενο βήμα σου.
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="flex flex-col gap-4 p-8 border border-gray-100 rounded-2xl hover:border-gray-300 transition-colors">
              <span className="text-xs font-medium tracking-widest text-gray-500 uppercase">Coaching</span>
              <h3 className="text-xl font-semibold" style={{fontFamily: 'Georgia, serif'}}>1:1 Συνεδρίες</h3>
              <p className="text-gray-500 leading-relaxed text-sm">Βαθιά, εξατομικευμένη δουλειά. Για όσους θέλουν πραγματική αλλαγή, όχι γενικές συμβουλές.</p>
              <a href="/apply" className="mt-auto self-start text-sm font-medium border border-black px-5 py-2.5 rounded-full hover:bg-black hover:text-white transition-all">Κάνε αίτηση →</a>
            </div>
            <div className="flex flex-col gap-4 p-8 bg-black text-white rounded-2xl">
              <span className="text-xs font-medium tracking-widest text-gray-400 uppercase">Seminars</span>
              <h3 className="text-xl font-semibold" style={{fontFamily: 'Georgia, serif'}}>Live Εμπειρίες</h3>
              <p className="text-gray-400 leading-relaxed text-sm">2.5 ώρες βιωματικής αλλαγής. Όχι διαλέξεις, εμπειρίες που μένουν.</p>
              <a href="/waitlist" className="mt-auto self-start text-sm font-medium border border-white px-5 py-2.5 rounded-full hover:bg-white hover:text-black transition-all">Λίστα αναμονής →</a>
            </div>
            <div className="flex flex-col gap-4 p-8 border border-gray-100 rounded-2xl hover:border-gray-300 transition-colors">
              <span className="text-xs font-medium tracking-widest text-gray-500 uppercase">Αυτογνωσία</span>
              <h3 className="text-xl font-semibold" style={{fontFamily: 'Georgia, serif'}}>Δωρεάν Quiz Αυτογνωσίας</h3>
              <p className="text-gray-500 leading-relaxed text-sm">3 λεπτά · Δωρεάν. Μάθε σε ποιο στάδιο βρίσκεσαι και ποιο είναι το επόμενο βήμα.</p>
              <a href="/assessment" className="mt-auto self-start text-sm font-medium border border-black px-5 py-2.5 rounded-full hover:bg-black hover:text-white transition-all">Κάνε το quiz →</a>
            </div>
          </div>
        </div>
      </section>

      {/* EMAIL OPT-IN */}
      <section className="py-16 px-6 bg-white">
        <div className="max-w-2xl mx-auto text-center">
          <p className="text-sm font-medium tracking-widest text-gray-500 uppercase mb-4">Within Assessment</p>
          <h2 className="text-3xl md:text-4xl font-semibold leading-tight mb-4" style={{fontFamily: 'Georgia, serif'}}>
            Ανακάλυψε σε ποιο στάδιο βρίσκεσαι.
          </h2>
          <p className="text-lg text-gray-500 mb-8">
            Κάνε το Within Assessment δωρεάν. 3 λεπτά. Αποτέλεσμα που σου λέει ακριβώς πού είσαι και ποιο είναι το επόμενο βήμα.
          </p>
          <a href="/assessment" className="inline-block text-[#0D0D0D] px-8 py-4 rounded-full text-sm font-medium hover:opacity-90 transition-opacity" style={{backgroundColor: GOLD}}>
            Κάνε το δωρεάν quiz αυτογνωσίας
          </a>
          <p className="text-xs text-gray-500 mt-4">9.000+ άνθρωποι που επέλεξαν την αλλαγή.</p>
        </div>
      </section>

      <Footer />

    </main>
  );
}