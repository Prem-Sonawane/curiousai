// Test only. Reads the text back out of a PDF written by public/engine/pdf.mjs, in order.
// Also runs in the browser tests.

const SPECIAL = { 149: "•", 183: "·", 150: "–", 151: "—", 145: "‘", 146: "’", 147: "“", 148: "”", 133: "…" };

export function pdfStrings(bytes) {
  const file = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  return [...file.matchAll(/ Td \(((?:\\[\s\S]|[^\\()])*)\) Tj ET/g)].map(([, text]) =>
    text.replace(/\\(\d{3}|[\s\S])/g, (_, c) => (c.length === 3 ? SPECIAL[parseInt(c, 8)] ?? String.fromCharCode(parseInt(c, 8)) : c)));
}
