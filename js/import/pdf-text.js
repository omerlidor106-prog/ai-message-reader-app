// Takes the text out of a PDF the person chose (a document saved as PDF), so it can be read
// aloud like pasted text. Uses Mozilla's pdf.js from vendor/pdfjs, loaded
// only when a PDF is chosen. Lines that wrap are joined back into paragraphs; titles, list
// items and new pages start their own. Pictures and scanned pages have no text and are
// skipped (a scanned PDF gives back nothing).

// If the app's own copy can't load, the very same version comes from the public npm mirror.
const HERE = '../../vendor/pdfjs/';
const MIRROR = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/';
const MAX_PAGES = 300;

const load = (base) => import(base + 'pdf.min.mjs')
  .then((m) => { m.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs'; return m; });

let lib = null;
async function pdfjs() {
  if (!lib) {
    lib = load(new URL(HERE, import.meta.url).href).catch(() => load(MIRROR));
    lib.catch(() => { lib = null; });
  }
  return lib;
}

/**
 * Turns one page's text pieces into paragraphs. Exported for the tests.
 * Pieces at the same height make a line (with a space where the pieces don't touch). A line
 * that runs to the full width of the text is a wrapped paragraph and joins the next line;
 * a shorter line (a title, the end of a paragraph, a list item) or a larger gap ends it.
 * @param {Array<{ str: string, hasEOL?: boolean, transform?: number[], width?: number, height?: number }>} items
 * @returns {string}
 */
export function pageText(items) {
  const lines = [];
  let cur = null;
  const end = () => {
    if (cur && cur.text.trim()) lines.push({ ...cur, text: cur.text.replace(/\s+/g, ' ').trim() });
    cur = null;
  };
  for (const it of items) {
    if (!it || typeof it.str !== 'string') continue;
    const tr = it.transform || [1, 0, 0, 1, 0, 0];
    const h = it.height || Math.abs(tr[3]) || 10;
    const x0 = tr[4];
    const x1 = tr[4] + (it.width || 0);
    const y = tr[5];
    if (it.str.trim()) {
      if (cur && Math.abs(y - cur.y) > Math.max(2, Math.min(h, cur.h) * 0.6)) end();
      if (!cur) cur = { text: '', y, h, x0, x1 };
      else {
        // a space between pieces that don't touch (Hebrew next to English often comes in pieces)
        const gap = Math.min(Math.abs(x0 - cur.x1), Math.abs(cur.x0 - x1));
        if (gap > h * 0.15 && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) cur.text += ' ';
        cur.x0 = Math.min(cur.x0, x0);
        cur.x1 = Math.max(cur.x1, x1);
        cur.h = Math.max(cur.h, h);
      }
      cur.text += it.str;
    } else if (cur && it.str) cur.text += ' ';
    if (it.hasEOL) end();
  }
  end();
  if (!lines.length) return '';
  const full = Math.max(...lines.map((l) => l.x1 - l.x0));
  let out = lines[0].text;
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1];
    const b = lines[i];
    const wrapped = a.x1 - a.x0 > full * 0.82 && Math.abs(a.y - b.y) < 1.5 * Math.min(a.h, b.h) && Math.abs(a.h - b.h) < 1.5;
    out += (wrapped ? ' ' : '\n\n') + b.text;
  }
  return out;
}

/** @param {ArrayBuffer} data  @returns {Promise<string>} the PDF's text ('' if it has none) */
export async function pdfToText(data) {
  const m = await pdfjs();
  const task = m.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
  const doc = await task.promise;
  try {
    const pages = [];
    const n = Math.min(doc.numPages, MAX_PAGES);
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      pages.push(pageText(tc.items));
      if (page.cleanup) page.cleanup();
    }
    return pages.filter((p) => p.trim()).join('\n\n').trim();
  } finally {
    // close the reader (newer pdf.js closes through the loading task, older through the document)
    try { (task.destroy ? task : doc).destroy(); } catch (e) { /* already closed */ }
  }
}
