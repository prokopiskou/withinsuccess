// Δεύτερος έλεγχος του αυτόματου άρθρου, πριν πάει για έγκριση.
// Το μοντέλο ΔΕΝ ξαναγράφει το κείμενο: επιστρέφει μικρές διορθώσεις (find → replace) και εδώ
// ελέγχεται η καθεμία. Ό,τι δεν ταιριάζει ακριβώς ή πειράζει HTML, αγνοείται.
const MODELS = ['claude-opus-5-6', 'claude-sonnet-4-6']; // το δεύτερο μόνο αν δεν απαντήσει το πρώτο
const FIELDS = ['title', 'excerpt', 'metaDescription', 'content'];

const PROMPT = `Είσαι επιμελητής ελληνικών κειμένων. Διάβασε το άρθρο πρόταση προς πρόταση και βρες ΟΛΑ τα λάθη.

ΨΑΞΕ ΓΙΑ:
1. Ορθογραφία, τόνους, λέξεις που δεν υπάρχουν ή έχουν άλλη σημασία (π.χ. «αγκυροβόλιο» αντί για «άγκυρα»).
2. Συμφωνία γένους, αριθμού, πτώσης (π.χ. «Τη σκοπό της ζωής» → «Τον σκοπό της ζωής»).
3. Τελικό ν (έναν χωρισμό, μη στέκονται), ότι / ό,τι, κόμματα που χωρίζουν υποκείμενο από ρήμα ή μπαίνουν πριν από το δεύτερο «είτε».
4. Απαρίθμηση: Πρώτον, Δεύτερον, Τρίτον, Τέταρτον.
5. Φράσεις που μυρίζουν μετάφραση από τα αγγλικά (π.χ. «ένας coaching επαγγελματίας»), επαναλήψεις της ίδιας λέξης στην ίδια πρόταση.
6. Αντιφάσεις μέσα στο κείμενο (π.χ. «δεν υπάρχει λύση πέντε βημάτων» και από κάτω πέντε βήματα, ή άλλο στην αρχή και άλλο στις ερωτήσεις).
7. Απόλυτους ή ανακριβείς ισχυρισμούς για την υγεία. Κάν' τους πιο προσεκτικούς.

ΜΗΝ αλλάζεις ό,τι είναι σωστό. Μην προσθέτεις ιδέες, μην αλλάζεις ύφος: μικρές, καθαρές προτάσεις. Καμία παύλα. Μην πειράζεις HTML tags.

ΑΠΑΝΤΗΣΕ ΜΟΝΟ με JSON array, χωρίς άλλο κείμενο:
[{"field":"content","find":"ακριβές απόσπασμα όπως είναι στο κείμενο","replace":"διορθωμένο","reason":"σύντομα γιατί"}]
- field: title, excerpt, metaDescription ή content.
- find: αντιγραφή χαρακτήρα προς χαρακτήρα, αρκετά μεγάλο ώστε να υπάρχει ΜΙΑ φορά, το πολύ μία πρόταση, χωρίς tags.
Αν δεν υπάρχει κανένα λάθος: []`;

async function askModel(article, fetchImpl) {
  const text = FIELDS.map(f => `<${f}>\n${article[f]}\n</${f}>`).join('\n\n');
  let lastError;
  for (const model of MODELS) {
    try {
      const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: 16000, messages: [{ role: 'user', content: `${PROMPT}\n\n${text}` }] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(`${model} ${res.status}: ${JSON.stringify(data.error || data).slice(0, 200)}`);
      const out = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
      const from = out.indexOf('['), to = out.lastIndexOf(']');
      if (from < 0 || to < from) throw new Error(`${model}: όχι JSON`);
      const edits = JSON.parse(out.slice(from, to + 1));
      if (!Array.isArray(edits)) throw new Error(`${model}: όχι λίστα`);
      return edits;
    } catch (e) {
      lastError = e;
      console.warn('Proofread:', e.message);
    }
  }
  throw lastError;
}

function applyEdits(article, edits) {
  const next = { ...article }, applied = [], skipped = [];
  for (const e of edits) {
    const ok = e && FIELDS.includes(e.field) && typeof e.find === 'string' && typeof e.replace === 'string'
      && e.find.trim() && e.replace.trim() && e.find !== e.replace
      && !/[<>`]/.test(e.find + e.replace) && !/[—–]/.test(e.replace)
      && e.replace.length <= e.find.length * 2 + 60
      && next[e.field].split(e.find).length === 2;
    if (!ok) { skipped.push(e); continue; }
    next[e.field] = next[e.field].split(e.find).join(e.replace);
    applied.push(e);
  }
  return { article: next, applied, skipped };
}

// "..." → «...» μόνο στο κείμενο, ποτέ μέσα σε tags. Ανά παράγραφο: αν τα εισαγωγικά δεν είναι ζυγά, δεν την αγγίζει.
function greekQuotes(html) {
  return html.split(/(<\/(?:p|h2|li)>)/i).map(block => {
    const parts = block.split(/(<[^>]+>)/);
    const count = parts.filter(p => !p.startsWith('<')).join('').split('"').length - 1;
    if (count % 2) return block;
    let open = false;
    return parts.map(p => p.startsWith('<') ? p : p.replace(/"/g, () => (open = !open) ? '«' : '»')).join('');
  }).join('');
}

// 200 λέξεις το λεπτό
function readingMinutes(html) {
  return Math.max(1, Math.round(html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length / 200));
}

/** Δύο περάσματα: το δεύτερο πιάνει ό,τι ξέφυγε. Αν το API δεν απαντήσει, το άρθρο προχωράει με ok:false. */
async function proofread(article, fetchImpl = fetch) {
  let current = article, ok = true;
  const applied = [];
  for (let pass = 1; pass <= 2; pass++) {
    let edits;
    try { edits = await askModel(current, fetchImpl); }
    catch (e) { console.warn(`Proofread πέρασμα ${pass} απέτυχε:`, e.message); ok = false; break; }
    const r = applyEdits(current, edits);
    current = r.article;
    applied.push(...r.applied);
    console.log(`Proofread πέρασμα ${pass}: ${r.applied.length} διορθώσεις, ${r.skipped.length} αγνοήθηκαν`);
    r.applied.forEach(e => console.log(`  - «${e.find}» → «${e.replace}» (${e.reason || ''})`));
    if (!r.applied.length) break;
  }
  const out = { ...current };
  for (const f of FIELDS) out[f] = greekQuotes(out[f]);
  out.readTime = readingMinutes(out.content);
  return { article: out, applied, ok };
}

module.exports = { proofread, applyEdits, greekQuotes, readingMinutes };
