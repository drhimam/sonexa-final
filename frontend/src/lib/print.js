import { slug } from "./format";

const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
})[character]);

export function buildDocumentPrintHtml(title, content) {
  const textTitle = title || "Sonexa document";
  const pageTitle = slug(textTitle) || "sonexa-document";
  return `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>${pageTitle}</title>
        <style>
          @page { margin: 20mm; }
          * { box-sizing: border-box; }
          body { margin: 0; background: #fff; color: #111827; font: 16px/1.65 Arial, sans-serif; }
          .toolbar { position: sticky; top: 0; display: flex; align-items: center; gap: 12px; padding: 12px 24px; background: #f8fafc; border-bottom: 1px solid #cbd5e1; color: #475569; font-size: 13px; }
          .toolbar button { padding: 8px 14px; border: 0; border-radius: 6px; background: #4f46e5; color: #fff; font: inherit; cursor: pointer; }
          main { width: min(100%, 900px); margin: 0 auto; padding: 28px 32px; overflow-wrap: anywhere; }
          h1, h2, h3 { line-height: 1.25; color: #0f172a; page-break-after: avoid; break-after: avoid; }
          h1 { font-size: 1.8rem; }
          h2 { margin-top: 1.5em; font-size: 1.4rem; }
          h3 { margin-top: 1.3em; font-size: 1.15rem; }
          p, ul, ol { margin: .75em 0; }
          li { margin: .25em 0; }
          a { color: #1d4ed8; }
          blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #94a3b8; color: #475569; }
          pre, code { font-family: Consolas, monospace; }
          code { padding: .1em .3em; background: #f1f5f9; }
          pre { padding: 12px; overflow-wrap: anywhere; white-space: pre-wrap; background: #f1f5f9; }
          table { width: 100%; border-collapse: collapse; }
          th, td { padding: 6px 8px; border: 1px solid #cbd5e1; text-align: left; vertical-align: top; }
          th { background: #f1f5f9; }
          tr { break-inside: avoid; page-break-inside: avoid; }
          img { max-width: 100%; }
          @media print { .toolbar { display: none; } main { width: auto; margin: 0; padding: 0; } }
        </style>
      </head>
      <body>
        <div class="toolbar"><button id="print-document">Print / Save as PDF</button><span>Use your browser's print dialog to save this document as PDF.</span></div>
        <main><h1>${escapeHtml(textTitle)}</h1>${content}</main>
      </body>
    </html>`;
}
