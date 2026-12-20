// Writes the report as a PDF on the student's own device: text plus simple vector charts,
// with no outside library and no upload. The same report gives the same bytes, because the
// file holds no date, author or ID.

export const PDF_FILENAME = "curious-minds-career-report.pdf";

const PAGE = { width: 595, height: 842, margin: 56, bottom: 64 };
const CONTENT_WIDTH = PAGE.width - 2 * PAGE.margin;
const INK = "0.110 0.110 0.094";        // #1C1C18
const SOFT = "0.36 0.34 0.28";
const YELLOW = "0.965 0.788 0";         // #F6C900
const LINE = "0.910 0.863 0.659";       // #E8DCA8
const CARD = "1 0.996 0.969";           // #FFFEF7
const TRACK = "0.957 0.937 0.851";
// Donut segments differ in lightness as well as colour, so they also work in grey.
const SEGMENTS = [INK, "0.55 0.48 0.17", YELLOW, "0.80 0.75 0.55"];

const STYLES = {
  title:     { font: "F2", size: 19,   before: 0,  color: INK, keep: true },
  section:   { font: "F2", size: 14.5, before: 26, color: INK, keep: true, rule: true },
  heading:   { font: "F2", size: 11.5, before: 12, color: INK, keep: true },
  label:     { font: "F1", size: 9.5,  before: 2,  color: SOFT, keep: true },
  itemTitle: { font: "F2", size: 9.5,  before: 6,  color: SOFT, keep: true },
  body:      { font: "F1", size: 10.5, before: 4,  color: INK },
  item:      { font: "F1", size: 10.5, before: 3,  color: INK, indent: 14, bullet: true },
  chartText: { font: "F1", size: 9.5,  before: 3,  color: SOFT, keep: true },
  note:      { font: "F1", size: 9.5,  before: 24, color: SOFT },
};
const LEADING = 1.4;

// Character widths of the two built-in fonts, from space (32) to ~ (126), per 1000 units.
const WIDTHS = {
  F1: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  F2: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584],
};
// Characters outside plain ASCII that the fonts can show, as their code in the PDF encoding.
const SPECIAL = { "•": 149, "·": 183, "–": 150, "—": 151, "‘": 145, "’": 146, "“": 147, "”": 148, "…": 133 };
const codeOf = (char) => {
  const code = char.charCodeAt(0);
  if (code >= 32 && code <= 126) return code;
  return SPECIAL[char] ?? (code >= 161 && code <= 255 ? code : 63); // 63 is "?"
};
const widthOf = (text, { font, size }) =>
  [...text].reduce((sum, c) => sum + (WIDTHS[font][codeOf(c) - 32] ?? 556), 0) * size / 1000;

function wrap(text, style, width) {
  const lines = [];
  let line = "";
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (widthOf(word, style) > width) { // a single word too long for a line
      let cut = word.length - 1;
      while (cut > 1 && widthOf(word.slice(0, cut), style) > width) cut--;
      if (line) { lines.push(line); line = ""; }
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const longer = line ? `${line} ${word}` : word;
    if (widthOf(longer, style) <= width) line = longer;
    else { lines.push(line); line = word; }
  }
  return line ? [...lines, line] : lines;
}

const escape = (text) => [...text].map((c) => {
  if (c === "(" || c === ")" || c === "\\") return `\\${c}`;
  const code = codeOf(c);
  return code < 127 ? String.fromCharCode(code) : `\\${code.toString(8)}`;
}).join("");

// ---- Drawing commands. y is the baseline of text, or the top edge of a shape. ----
const n = (v) => Number(v.toFixed(2));
const text = (t, { font, size, color }, x, y) => `BT /${font} ${size} Tf ${color} rg ${n(x)} ${n(y)} Td (${escape(t)}) Tj ET`;
const rect = (x, y, w, h, color) => `${color} rg ${n(x)} ${n(y - h)} ${n(w)} ${n(h)} re f`;
function roundRect(x, y, w, h, r, color, stroke = "") {
  const k = 0.5523 * r, b = y - h;
  const path = [`${n(x + r)} ${n(y)} m`, `${n(x + w - r)} ${n(y)} l`, `${n(x + w - r + k)} ${n(y)} ${n(x + w)} ${n(y - r + k)} ${n(x + w)} ${n(y - r)} c`,
    `${n(x + w)} ${n(b + r)} l`, `${n(x + w)} ${n(b + r - k)} ${n(x + w - r + k)} ${n(b)} ${n(x + w - r)} ${n(b)} c`, `${n(x + r)} ${n(b)} l`,
    `${n(x + r - k)} ${n(b)} ${n(x)} ${n(b + r - k)} ${n(x)} ${n(b + r)} c`, `${n(x)} ${n(y - r)} l`, `${n(x)} ${n(y - r + k)} ${n(x + r - k)} ${n(y)} ${n(x + r)} ${n(y)} c`].join(" ");
  return `${color} rg ${stroke ? `${stroke} RG 0.8 w ` : ""}${path} ${stroke ? "B" : "f"}`;
}
// An arc as cubic curves, each covering at most a quarter turn. Angles in radians, clockwise from 12 o'clock.
function arc(cx, cy, r, from, to) {
  const point = (a) => [cx + r * Math.sin(a), cy + r * Math.cos(a)];
  const parts = [];
  const steps = Math.max(1, Math.ceil((to - from) / (Math.PI / 2)));
  const step = (to - from) / steps;
  const k = (4 / 3) * Math.tan(step / 4);
  for (let i = 0; i < steps; i++) {
    const a = from + i * step, b = a + step;
    const [x0, y0] = point(a), [x3, y3] = point(b);
    const c1 = [x0 + k * r * Math.cos(a), y0 - k * r * Math.sin(a)];
    const c2 = [x3 - k * r * Math.cos(b), y3 + k * r * Math.sin(b)];
    if (i === 0) parts.push(`${n(x0)} ${n(y0)} m`);
    parts.push(`${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(x3)} ${n(y3)} c`);
  }
  return parts.join(" ");
}

// ---- Elements: each has a height and draws itself at a given top y ----

function textElements(name, value, keepWithNext = false) {
  if (!value) return [];
  const style = STYLES[name];
  const indent = style.indent ?? 0;
  return wrap(value, style, CONTENT_WIDTH - indent).map((part, i, all) => {
    const gap = i === 0 ? style.before : 0;
    const height = style.size * LEADING + gap + (style.rule ? 8 : 0);
    return {
      height, gap, keep: style.keep === true || keepWithNext || (i === 0 && all.length > 1),
      draw: (top, atPageTop) => {
        const y = top - (atPageTop ? 0 : gap) - style.size * 1.1;
        return [
          ...(style.bullet && i === 0 ? [text("•", style, PAGE.margin + indent - 11, y)] : []),
          text(part, style, PAGE.margin + indent, y),
          ...(style.rule && i === all.length - 1 ? [rect(PAGE.margin, y - 7, 46, 3, YELLOW)] : []),
        ];
      },
    };
  });
}

function badgeElement({ direction, text: label }) {
  const big = STYLES.heading;
  const pill = { font: "F2", size: 10, color: INK };
  const height = 46;
  return [{
    height, gap: 10, keep: true,
    draw: (top) => {
      const y = top - 10;
      const pillWidth = widthOf(label, pill) + 22;
      return [
        roundRect(PAGE.margin, y, CONTENT_WIDTH, 34, 8, CARD, LINE),
        text(direction, { ...big, size: 13 }, PAGE.margin + 14, y - 22),
        roundRect(PAGE.margin + CONTENT_WIDTH - pillWidth - 10, y - 7, pillWidth, 20, 10, YELLOW, INK),
        text(label, pill, PAGE.margin + CONTENT_WIDTH - pillWidth + 1, y - 21),
      ];
    },
  }];
}

// Tags such as "Chosen by you", drawn as small outlined pills on one line.
function tagsElement(tags) {
  const style = { font: "F2", size: 8.5, color: INK };
  return [{
    height: 22, gap: 6, keep: true,
    draw: (top, atPageTop) => {
      const y = top - (atPageTop ? 0 : 6);
      let x = PAGE.margin;
      return tags.flatMap((tag, i) => {
        const w = widthOf(tag, style) + 16;
        const fill = i === 0 ? YELLOW : CARD;
        const ops = [roundRect(x, y, w, 16, 8, fill, i === 0 ? INK : LINE), text(tag, style, x + 8, y - 11.5)];
        x += w + 6;
        return ops;
      });
    },
  }];
}

function barsElement(chart) {
  const label = { font: "F2", size: 9.5, color: INK };
  const value = { font: "F1", size: 9, color: SOFT };
  const rowHeight = 30;
  return chart.rows.map((row, i) => ({
    height: rowHeight, gap: i === 0 ? 6 : 0, keep: i < chart.rows.length - 1,
    draw: (top) => {
      const y = top - (i === 0 ? 6 : 0);
      const ops = [text(row.label, label, PAGE.margin, y - 11), text(row.valueText, value, PAGE.margin + CONTENT_WIDTH - widthOf(row.valueText, value), y - 11)];
      if (row.value === null) ops.push(roundRect(PAGE.margin, y - 16, CONTENT_WIDTH, 8, 4, CARD, LINE));
      else {
        ops.push(roundRect(PAGE.margin, y - 16, CONTENT_WIDTH, 8, 4, TRACK));
        if (row.value > 0) ops.push(roundRect(PAGE.margin, y - 16, Math.max(8, CONTENT_WIDTH * Math.min(1, row.value)), 8, 4, YELLOW));
      }
      return ops;
    },
  }));
}

function donutElement(chart) {
  const r = 46, thickness = 18, legendX = PAGE.margin + 2 * r + 48;
  const label = { font: "F2", size: 10, color: INK };
  const value = { font: "F1", size: 9.5, color: SOFT };
  const height = Math.max(2 * r + 34, chart.rows.length * 30 + 20);
  return [{
    height, gap: 8, keep: false,
    draw: (top) => {
      const cx = PAGE.margin + r + 12, cy = top - 8 - r - 10;
      const ops = [`${thickness} w 0 J`];
      const drawn = chart.rows.filter((row) => row.value > 0);
      if (chart.mode === "exploring" || !drawn.length) {
        ops.push(`${LINE} RG ${arc(cx, cy, r, 0, 2 * Math.PI - 0.0001)} S`);
      } else {
        let start = 0;
        chart.rows.forEach((row, i) => {
          if (!(row.value > 0)) return;
          const end = start + row.value * 2 * Math.PI;
          const gap = drawn.length > 1 ? 0.02 : 0;
          ops.push(`${SEGMENTS[i % SEGMENTS.length]} RG ${arc(cx, cy, r, start + gap, Math.max(start + gap, end - gap))} S`);
          start = end;
        });
      }
      chart.rows.forEach((row, i) => {
        const y = top - 22 - i * 30;
        const swatch = chart.mode === "exploring" ? LINE : SEGMENTS[i % SEGMENTS.length];
        ops.push(rect(legendX, y + 9, 10, 10, swatch), text(row.label, label, legendX + 18, y), text(row.valueText, value, legendX + 18, y - 12));
      });
      return ops;
    },
  }];
}

/** Returns the pages, each a list of drawing commands, plus the text of each page in order. */
export function layoutReport(report) {
  const elements = [];
  const add = (...items) => elements.push(...items);
  add(...textElements("title", report.title));
  for (const p of [report.intro].flat()) add(...textElements("body", p));
  for (const section of report.sections) {
    add(...textElements("section", section.title));
    if (section.badge) add(...badgeElement(section.badge));
    for (const p of [section.intro ?? []].flat()) add(...textElements("body", p, Boolean(section.chart))); // stays with its chart
    if (section.chart) {
      add(...textElements("heading", section.chart.title), ...textElements("chartText", section.chart.caption));
      add(...(section.chart.kind === "donut" ? donutElement(section.chart) : barsElement(section.chart)));
    }
    for (const block of section.blocks) {
      add(...textElements("heading", block.heading));
      add(...textElements("label", block.label));
      if (block.tags?.length) add(...tagsElement(block.tags));
      for (const p of block.paragraphs ?? []) add(...textElements("body", p));
      add(...textElements("itemTitle", block.itemsTitle));
      const items = block.items ?? [];
      items.forEach((item, i) => add(...textElements("item", typeof item === "string" ? item : item.text, i === items.length - 2)));
    }
  }
  add(...textElements("note", report.disclaimer));

  const pages = [[]];
  let y = PAGE.height - PAGE.margin;
  elements.forEach((el, i) => {
    // Keep an element with the ones after it that it belongs to, such as a heading and its first line.
    let needed = el.height;
    for (let j = i; elements[j].keep && elements[j + 1]; j++) needed += elements[j + 1].height;
    if (y - Math.min(needed, PAGE.height - PAGE.margin - PAGE.bottom) < PAGE.bottom && pages.at(-1).length) {
      pages.push([]);
      y = PAGE.height - PAGE.margin;
    }
    const atTop = pages.at(-1).length === 0;
    pages.at(-1).push(...el.draw(y, atTop));
    y -= atTop ? el.height - el.gap : el.height;
  });
  return pages;
}

/** Returns the PDF file as bytes. */
export function createReportPdf(report) {
  const pages = layoutReport(report);
  const footer = { font: "F1", size: 8.5, color: SOFT };
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Lang (en-IN) /ViewerPreferences << /DisplayDocTitle true >> >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Title (${escape(report.title)}) >>`,
  ];
  pages.forEach((ops, i) => {
    const content = [...ops, rect(PAGE.margin, 46, CONTENT_WIDTH, 0.6, LINE), text(`Page ${i + 1} of ${pages.length}`, footer, PAGE.margin, 34)].join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });
  let file = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(file, (c) => c.charCodeAt(0)); // everything above is plain ASCII
}
