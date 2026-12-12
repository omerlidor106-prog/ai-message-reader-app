// "Choose a file": lets the person bring in a message or document saved as a file (plain text,
// Markdown, HTML or PDF), for when copying and pasting doesn't work on their device.
// A PDF's text is taken out by js/import/pdf-text.js (loaded only when a PDF is chosen).

const ACCEPT = '.txt,.md,.markdown,.html,.htm,.pdf,text/plain,text/markdown,text/html,application/pdf';
const MAX = 5 * 1024 * 1024;
const MAX_PDF = 40 * 1024 * 1024;
const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';

/**
 * Opens the file chooser. Resolves with { html, text }, null if nothing was chosen, 'bad',
 * or 'noText' for a PDF without text (a scan). onPdf() is called while a PDF is being read.
 */
export function pickTextFile(onPdf) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ACCEPT;
    input.style.display = 'none';
    document.body.append(input);
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      input.remove();
      if (!f) { resolve(null); return; }
      if (f.size > (isPdf(f) ? MAX_PDF : MAX)) { resolve('bad'); return; }
      if (isPdf(f)) {
        if (onPdf) onPdf();
        try {
          const { pdfToText } = await import('./pdf-text.js');
          const text = await pdfToText(await f.arrayBuffer());
          resolve(text ? { html: '', text } : 'noText');
        } catch (e) { console.warn('PDF', e); resolve('bad'); }
        return;
      }
      try {
        const body = await f.text();
        const html = /\.html?$/i.test(f.name) || f.type === 'text/html';
        resolve(body.trim() ? { html: html ? body : '', text: html ? '' : body } : 'bad');
      } catch (e) { resolve('bad'); }
    });
    input.addEventListener('cancel', () => { input.remove(); resolve(null); });
    input.click();
  });
}
