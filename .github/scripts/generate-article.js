const fs = require('fs');
const { proofread } = require('./proofread');

const KEYWORDS = [
  // ---- SEO PRIORITY (από το weekly Page-2 SEO audit, Οκτ 2026) ----
  // Γράφονται με τη σειρά (κορυφή πρώτα). Πρόσθεσε νέα targets εδώ πάνω.
  "κρίσεις πανικού",
  "τοξικές σχέσεις",
  "χαμηλή αυτοεκτίμηση",
  "πώς να αγαπήσω τον εαυτό μου",
  "νιώθω χαμένη",
  "overthinking",
  "διαχείριση άγχους",
  "αναβλητικότητα",
  "όρια στις σχέσεις",
  "συναισθηματική νοημοσύνη",
  "φόβος αποτυχίας",
  "αυτοεκτίμηση",
  // ---- BACKLOG (ευρύτερα θέματα, μετά την προτεραιότητα) ----
  "αλλαγή νοοτροπίας",
  "προσωπική ανάπτυξη",
  "αυτογνωσία",
  "ψυχική ανθεκτικότητα",
  "εσωτερική γαλήνη",
  "αυτοπειθαρχία",
  "αντιμετώπιση burnout",
  "συνειδητότητα",
  "καθοδήγηση ζωής",
  "εσωτερική δύναμη",
  "αλλαγή συνηθειών",
  "ψυχολογία επιτυχίας",
  "εσωτερική ιστορία",
  "ταυτότητα και αλλαγή",
  "αυτοσαμποτάζ",
  "υπερανάλυση",
  "τελειομανία",
  "σχέση με τον εαυτό",
  "αίσθηση σκοπού",
  "αποδοχή εαυτού",
  "διαχείριση θυμού"
];

const CATEGORIES = [
  "ΠΡΟΣΩΠΙΚΗ ΑΝΑΠΤΥΞΗ",
  "ΨΥΧΟΛΟΓΙΑ",
  "COACHING"
];

// ============================================================
// SANITIZATION - Strip invisible/problematic Unicode characters
// ============================================================
function sanitizeText(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, '')   // Zero-width chars + BOM
    .replace(/[\u201C\u201D]/g, '"')          // Smart double quotes
    .replace(/[\u2018\u2019]/g, "'")          // Smart single quotes
    .replace(/\u037E/g, ';')                  // Greek question mark
    .replace(/\u00A0/g, ' ')                  // Non-breaking space
    .replace(/\s*[—–―]\s*/g, ', ').replace(/ - /g, ', ').replace(/^\uFEFF/, '');                  // BOM at start
}

function asciiSlug(text){ if (typeof text !== 'string') return text; var cyr={'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ж':'zh','з':'z','и':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'y','ф':'f','х':'x','ц':'ts','ч':'ch','ш':'sh','щ':'sch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'}; return text.toLowerCase().split('').map(function(c){ return (c in cyr)?cyr[c]:c; }).join('').replace(/[^a-z0-9-]+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,''); } function sanitizeArticle(article) {
  return {
    slug: asciiSlug(article.slug),
    title: sanitizeText(article.title),
    excerpt: sanitizeText(article.excerpt),
    metaDescription: sanitizeText(article.metaDescription),
    category: sanitizeText(article.category),
    date: article.date,
    readTime: article.readTime,
    keywords: article.keywords.map(sanitizeText),
    content: sanitizeText(article.content)
  };
}

// ============================================================
// DUPLICATE DETECTION
// ============================================================
function extractExistingArticles(fileContent) {
  const slugs = [];
  const titles = [];
  const keywords = [];

  const slugMatches = fileContent.matchAll(/slug:\s*["']([^"']+)["']/g);
  for (const m of slugMatches) slugs.push(m[1]);

  const titleMatches = fileContent.matchAll(/title:\s*["']([^"']+)["']/g);
  for (const m of titleMatches) titles.push(m[1]);

  const primaryMatches = fileContent.match(/keywords:\s*\[([^\]]+)\]/g) || [];
  primaryMatches.forEach(m => {
    const kws = m.match(/"([^"]+)"/g) || [];
    if (kws.length > 0) {
      keywords.push(kws[0].replace(/"/g, ''));
    }
  });

  return { slugs, titles, keywords };
}

function similarity(s1, s2) {
  const set1 = new Set(s1.toLowerCase().split(/\s+/).filter(w => w.length > 2));
  const set2 = new Set(s2.toLowerCase().split(/\s+/).filter(w => w.length > 2));
  if (set1.size === 0 || set2.size === 0) return 0;
  const intersection = new Set([...set1].filter(x => set2.has(x)));
  const union = new Set([...set1, ...set2]);
  return intersection.size / union.size;
}

function checkDuplicate(existing, newArticle) {
  if (existing.slugs.includes(newArticle.slug)) {
    return `Slug "${newArticle.slug}" already exists`;
  }
  for (const t of existing.titles) {
    const sim = similarity(t, newArticle.title);
    if (sim > 0.6) {
      return `Title too similar: "${t}" (${Math.round(sim * 100)}% match)`;
    }
  }
  for (const s of existing.slugs) {
    const sim = similarity(s.replace(/-/g, ' '), newArticle.slug.replace(/-/g, ' '));
    if (sim > 0.7) {
      return `Slug too similar: "${s}"`;
    }
  }
  return null;
}

// ============================================================
// INTERNAL LINKING - auto-link new article to related existing ones
// ============================================================
function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Pull {slug, primary keyword} for every existing article (order-independent:
// relies only on slug appearing before its keywords array).
function extractSlugKeyword(fileContent) {
  const out = [];
  const re = /slug:\s*"([^"]+)"[\s\S]*?keywords:\s*\[\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(fileContent)) !== null) {
    out.push({ slug: m[1], keyword: m[2] });
  }
  return out;
}

// Wrap the FIRST plain-text mention of each related article's primary keyword
// in a link to that article. Never links inside existing <a> or <h2> blocks,
// never links the same target twice, caps total links. Deterministic + safe:
// only ever produces hrefs for slugs that already exist.
function addInternalLinks(content, selfSlug, targets, maxLinks) {
  maxLinks = maxLinks || 4;
  const candidates = targets
    .filter(t => t.slug !== selfSlug && t.keyword && t.keyword.trim().length >= 5)
    .sort((a, b) => b.keyword.length - a.keyword.length); // match longer phrases first

  // Isolate anchors and headings so we never nest a link or touch a title.
  const parts = content.split(/(<a\b[^>]*>[\s\S]*?<\/a>|<h2\b[^>]*>[\s\S]*?<\/h2>)/gi);
  const isProtected = s => /^<a\b/i.test(s) || /^<h2\b/i.test(s);

  const usedSlugs = new Set();
  let added = 0;

  for (const t of candidates) {
    if (added >= maxLinks) break;
    if (usedSlugs.has(t.slug)) continue;
    const re = new RegExp(
      '(^|[^\\p{L}\\p{M}])(' + escapeRegExp(t.keyword.trim()) + ')(?![\\p{L}\\p{M}])',
      'iu'
    );
    for (let i = 0; i < parts.length; i++) {
      if (isProtected(parts[i])) continue;
      if (re.test(parts[i])) {
        parts[i] = parts[i].replace(re, (full, pre, kw) =>
          pre + '<a href="/insights/' + t.slug + '">' + kw + '</a>');
        usedSlugs.add(t.slug);
        added++;
        break;
      }
    }
  }
  return { content: parts.join(''), added };
}

// ============================================================
// UTILITIES
// ============================================================
function getDateString() {
  const today = new Date();
  const months = ["Ιανουαρίου","Φεβρουαρίου","Μαρτίου","Απριλίου","Μαΐου","Ιουνίου","Ιουλίου","Αυγούστου","Σεπτεμβρίου","Οκτωβρίου","Νοεμβρίου","Δεκεμβρίου"];
  return `${today.getDate()} ${months[today.getMonth()]} ${today.getFullYear()}`;
}

async function getTrendingTopic() {
  try {
    const response = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': process.env.SERPER_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        q: "αυτοβελτίωση ψυχολογία τάσεις 2026 Ελλάδα",
        gl: "gr",
        hl: "el",
        num: 5
      })
    });
    const data = await response.json();
    const results = data.organic?.map(r => r.title).join(', ') || '';
    return results;
  } catch (e) {
    return "αυτοβελτίωση, ψυχολογία, εσωτερική αλλαγή";
  }
}

async function generateArticle(trendingContext, keyword, dateStr, existingTitles) {
  const avoidTopics = existingTitles.length > 0
    ? `\n\nΣΗΜΑΝΤΙΚΟ - ΥΠΑΡΧΟΥΝ ΗΔΗ ΤΑ ΕΞΗΣ ΑΡΘΡΑ:\n${existingTitles.map(t => `- ${t}`).join('\n')}\n\nΤο νέο άρθρο πρέπει να έχει ΔΙΑΦΟΡΕΤΙΚΗ γωνία/προσέγγιση από τα παραπάνω. Όχι ίδιο topic.`
    : '';

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 8000,
      messages: [{
        role: 'user',
        content: `Είσαι ο content assistant του Προκόπη Κούκη, founder του WithinSuccess.

TRENDING CONTEXT: ${trendingContext}
ΣΗΜΕΡΙΝΗ ΗΜΕΡΟΜΗΝΙΑ: ${dateStr}

Γράψε ένα άρθρο για το blog withinsuccess.gr με primary keyword: "${keyword}"${avoidTopics}

BRAND VOICE (CRITICAL — strict adherence required):
- Γράφεις σε απλά, σωστά ελληνικά
- Έλεγξε ΓΡΑΜΜΑΤΙΚΗ: συμφωνία γένους/αριθμού/πτώσης σε κάθε πρόταση (πχ "οι ψεύτικες επιθυμίες" όχι "τα ψεύτικα επιθυμία")
- Έλεγξε χρήση "ότι" vs "ό,τι" (αν εννοεί "whatever" χρησιμοποίησε ό,τι με κόμμα)
- ΑΠΑΓΟΡΕΥΟΝΤΑΙ ΠΛΗΡΩΣ: μαλακίες, σκατά, γαμώτο, βλακείες, χάλια, και κάθε αργκό/χυδαία λέξη. Το brand είναι premium.
- ΑΠΑΓΟΡΕΥΟΝΤΑΙ: μεταφρασμένες αγγλικές εκφράσεις (πχ "τραβάς τον εαυτό σου από τα μαλλιά"). Χρησιμοποίησε αυθεντικές ελληνικές εκφράσεις.
- ΑΠΑΓΟΡΕΥΟΝΤΑΙ clichés αυτοβελτίωσης τύπου: "ψεύτικες επιθυμίες", "δύναμη θέλησης", "comfort zone", "βγες έξω από τη ζώνη άνεσης"
- Τόνος: άμεσος, σοβαρός, calm power. ΟΧΙ φιλικά κλισέ.
- Μικρές προτάσεις. Καθαρές. ΚΑΜΙΑ παύλα καθόλου (ούτε -, ούτε —, ούτε –). Χρησιμοποίησε κόμμα ή τελεία.
- Χρησιμοποίησε: "ταυτότητα", "εσωτερική ιστορία", "πραγματικός εαυτός" (όχι: "πειθαρχία", "συνέπεια")
- ΠΟΤΕ μην ξεκινάς πρόταση με "Είναι μαλακίες" ή παρόμοιες εκφράσεις
- ΠΟΤΕ generic παραδείγματα (μουσικός, αθλητής). Αν χρειαστείς παράδειγμα, κάν' το συγκεκριμένο και πιστευτό.

CRITICAL - ΧΑΡΑΚΤΗΡΕΣ:
- ΧΡΗΣΙΜΟΠΟΙΗΣΕ ΜΟΝΟ regular ASCII quotes (") και (')
- ΟΧΙ smart quotes
- ΟΧΙ em-dashes, χρησιμοποίησε regular dash (-)
- ΟΧΙ zero-width spaces ή invisible Unicode
- Χρησιμοποίησε regular semicolon (;) όχι ελληνικό ερωτηματικό

ΜΗΚΟΣ: τουλάχιστον 1000 λέξεις στο content.

ΔΟΜΗ:
1. Εισαγωγή
2. H2: Τι είναι ${keyword}
3. H2: Γιατί το πρόβλημα υπάρχει
4. H2: Πρακτικά βήματα (3-5)
5. H2: Συμπέρασμα
6. H2: Συχνές ερωτήσεις (5+ ερωτήσεις)

HTML RULES:
- Χρησιμοποίησε: <p>, <h2>, <strong>, <ul>, <li>
- ΜΗΝ χρησιμοποιείς: <h1>, <h3>, backticks, double quotes μέσα στο HTML

ΤΕΛΙΚΟΣ ΕΛΕΓΧΟΣ (υποχρεωτικός): ξαναδιάβασε ΟΛΟ το άρθρο και διόρθωσε γραμματική (συμφωνία γένους/αριθμού/πτώσης, υπαρκτά ρήματα), ορθογραφία, τονισμό, ότι/ό,τι. Καμία παύλα. Όλα τα εισαγωγικά σε «...». Κάθε απόδοση σε πρόσωπο ή γεγονός να είναι ακριβής, αλλιώς κάνε τη διατύπωση γενική. Επίστρεψε μόνο αφού το άρθρο είναι άψογο. ΕΠΕΣΤΡΕΨΕ ΤΗΝ ΑΠΑΝΤΗΣΗ ΣΟΥ ΣΕ ΑΥΤΗ ΤΗ ΜΟΡΦΗ (XML tags):

<SLUG>lowercase-me-paules</SLUG>
<TITLE>Τίτλος άρθρου</TITLE>
<EXCERPT>1-2 προτάσεις excerpt.</EXCERPT>
<META>120-160 chars meta description με το keyword</META>
<CATEGORY>Διάλεξε ΑΚΡΙΒΩΣ ΜΙΑ από αυτές τις 3 κατηγορίες - όχι κάτι άλλο: ΠΡΟΣΩΠΙΚΗ ΑΝΑΠΤΥΞΗ, ΨΥΧΟΛΟΓΙΑ, COACHING. Επέστρεψε ΜΟΝΟ τη μία λέξη/φράση χωρίς εισαγωγικά.</CATEGORY>
<KEYWORDS>keyword1,keyword2,keyword3</KEYWORDS>
<CONTENT>
HTML content εδώ...
</CONTENT>`
      }]
    })
  });

  const data = await response.json();
  if (!response.ok || !data.content || !data.content[0]) {
    throw new Error(`Anthropic API error (${response.status}): ${JSON.stringify(data.error || data)}`);
  }
  const text = data.content[0].text.trim();

  const get = (tag) => {
    const match = text.match(new RegExp(`<${tag}>[\\s\\S]*?<\\/${tag}>`));
    if (!match) throw new Error(`Missing <${tag}> tag`);
    return match[0].replace(new RegExp(`^<${tag}>\\s*`), '').replace(new RegExp(`\\s*<\\/${tag}>$`), '').trim();
  };

  return {
    slug: get('SLUG'),
    title: get('TITLE'),
    excerpt: get('EXCERPT'),
    metaDescription: get('META'),
    category: get('CATEGORY'),
    date: dateStr,
    readTime: 6, // προσωρινό: υπολογίζεται από τις λέξεις στο proofread
    keywords: get('KEYWORDS').split(',').map(k => k.trim()),
    content: get('CONTENT')
  };
}

// ============================================================
// MAIN
// ============================================================
async function main() {
  const dateStr = getDateString();

  const currentFile = fs.readFileSync('src/app/insights/articles.ts', 'utf8');
  const existing = extractExistingArticles(currentFile);

  const slugMatches = currentFile.match(/slug:\s*"([^"]+)"/g) || [];
  console.log('Existing:', slugMatches.length, 'slugs', slugMatches.length, 'titles');
  console.log('Used keywords:', existing.keywords);

  // Skip if all keywords used (no random fallback that creates duplicates)
  const availableKeywords = KEYWORDS.filter(k => !existing.keywords.includes(k));

  if (availableKeywords.length === 0) {
    console.log('All keywords used. Skipping generation. Add more topics to KEYWORDS array.');
    process.exit(0);
  }

  // Προτεραιότητα, όχι τυχαία: παίρνει το κορυφαίο αχρησιμοποίητο keyword
  // (η availableKeywords διατηρεί τη σειρά του KEYWORDS array).
  const keyword = availableKeywords[0];

  console.log('Date:', dateStr);
  console.log('Keyword:', keyword);

  console.log('Getting trending topics...');
  const trending = await getTrendingTopic();
  console.log('Trending:', trending);

  console.log('Generating article...');
  let newArticle = await generateArticle(trending, keyword, dateStr, existing.titles);

  // SANITIZE - Remove invisible Unicode chars
  newArticle = sanitizeArticle(newArticle);

  console.log('Article generated:', newArticle.title);
  console.log('Slug:', newArticle.slug);

  // DUPLICATE CHECK
  const duplicate = checkDuplicate(existing, newArticle);
  if (duplicate) {
    console.log(`DUPLICATE DETECTED: ${duplicate}`);
    console.log('Skipping. Will retry next Monday.');
    process.exit(0);
  }

  // ΔΕΥΤΕΡΟΣ ΕΛΕΓΧΟΣ: ορθογραφία, γραμματική, αντιφάσεις, εισαγωγικά «», χρόνος ανάγνωσης.
  console.log('Proofreading...');
  const checked = await proofread(newArticle);
  newArticle = checked.article;

  // AUTO INTERNAL LINKS - link this article to related existing ones by keyword.
  // Runs after sanitize so anchors (ascii slug, straight quotes) survive the final pass.
  const linkTargets = extractSlugKeyword(currentFile);
  const linkResult = addInternalLinks(newArticle.content, newArticle.slug, linkTargets, 4);
  newArticle.content = linkResult.content;
  console.log('Internal links added:', linkResult.added);

  console.log('No duplicates. Adding article...');

  // Safe content escaping for template literal
  const safeContent = newArticle.content
    .replace(/\\/g, '\\\\')
    .replace(/`/g, "'")
    .replace(/\$\{/g, '\\${');

  // Use JSON.stringify for safe string fields
  const articleEntry = `  {
    slug: ${JSON.stringify(newArticle.slug)},
    title: ${JSON.stringify(newArticle.title)},
    excerpt: ${JSON.stringify(newArticle.excerpt)},
    metaDescription: ${JSON.stringify(newArticle.metaDescription)},
    category: ${JSON.stringify(newArticle.category)},
    date: ${JSON.stringify(newArticle.date)},
    readTime: ${newArticle.readTime},
    keywords: ${JSON.stringify(newArticle.keywords)},
    content: \`${safeContent}\`
  }`;

  if (!currentFile.match(/\];\s*$/)) {
    throw new Error('Could not find end of articles array');
  }

  // Find last `];` and insert before it
  const marker = '];';
  const lastIndex = currentFile.lastIndexOf(marker);
  if (lastIndex === -1) throw new Error('Cannot find end of articles array');

  const beforeMarker = currentFile.slice(0, lastIndex).trimEnd();
  const needsComma = beforeMarker.endsWith('}');

  let updatedFile = beforeMarker
    + (needsComma ? ',' : '')
    + '\n' + articleEntry + '\n'
    + marker + '\n';

  // Final sanity sanitization on whole file
  updatedFile = sanitizeText(updatedFile);

  fs.writeFileSync('src/app/insights/articles.ts', updatedFile);
  // Για το email ειδοποίησης (εκτός repo, ώστε να μη μπει στο PR)
  if (process.env.RUNNER_TEMP) {
    const { title, excerpt, content } = newArticle;
    fs.writeFileSync(
      `${process.env.RUNNER_TEMP}/new-article.json`,
      JSON.stringify({
        title: sanitizeText(title), excerpt: sanitizeText(excerpt || ''), content: sanitizeText(content),
        proofreadOk: checked.ok,
        edits: checked.applied.slice(0, 40).map(e => ({ find: e.find, replace: e.replace })),
      })
    );
  }

  console.log('articles.ts updated successfully!');
  console.log(`Added: "${newArticle.title}"`);
}

main().catch(err => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
