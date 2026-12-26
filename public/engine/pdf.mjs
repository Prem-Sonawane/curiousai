// Writes the report as an A4 PDF on the student's own device: text plus vector charts,
// with no outside library and no upload. The same report gives the same bytes, because the
// file holds no date, author or ID.

import { careerText } from "./report.mjs";

export const PDF_FILENAME = "curious-minds-career-report.pdf";

const PAGE = { width: 595, height: 842, margin: 34, top: 26, bottom: 32 };
const CONTENT_WIDTH = PAGE.width - 2 * PAGE.margin;
// A light page in both app themes, because it is meant for printing.
const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
const INK = rgb("#1C1C18");
const SOFT = rgb("#5C5747");
const YELLOW = rgb("#F6C900");
const PALE = rgb("#FFF1B8");
const LINE = rgb("#E8DCA8");
const WHITE = rgb("#FFFFFF");
const CREAM = rgb("#FFF9E8");
const TRACK = rgb("#D9D2B8");
/** One colour per career area, the same as in style.css. */
export const AREA_COLOURS = Object.freeze({
  engineering: "#f08a24", tech_data: "#3d8bfd", natural_sci: "#35a853", health: "#e5484d", design: "#d6409f", media: "#8e6cf0",
  business: "#c99a00", finance: "#0f9d8a", humanities: "#e0703a", law_policy: "#6478a8", skilled: "#a5713d", sport: "#1aa6c4",
});
// The donut goes from the most support to the least, so it uses one colour from dark to light. The
// area colours above are too alike in places to tell apart in one ring.
const RAMP = ["#332B0C", "#6B5711", "#A3850D", "#D9B000", "#F5DA66"].map(rgb);
const areaColour = (id) => rgb(AREA_COLOURS[id] ?? "#8a8a78");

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
/** The exact printed width of a line, in points. */
export const widthOf = (text, { font, size }) =>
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

const line = (x1, y1, x2, y2, color, width = 0.6, dash = "") => `${dash ? `[${dash}] 0 d ` : ""}${color} RG ${width} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S${dash ? " [] 0 d" : ""}`;
const polygon = (points, paint) => `${points.map(([x, y], i) => `${n(x)} ${n(y)} ${i ? "l" : "m"}`).join(" ")} h ${paint}`;
const circle = (cx, cy, r, paint) => `${arc(cx, cy, r, 0, 2 * Math.PI)} h ${paint}`;

// ---- Boxes: { h, draw(x, top) }. Every box knows its height before anything is drawn, so
//      the page can be checked for fit first and nothing is ever cut off. ----

const LEADING = 1.32;
const space = (h) => ({ h, draw: () => [] });
const stack = (boxes, gap = 0) => {
  const list = boxes.filter(Boolean);
  return {
    h: list.reduce((sum, b) => sum + b.h, 0) + gap * Math.max(0, list.length - 1),
    draw(x, top) { let y = top; return list.flatMap((b) => { const ops = b.draw(x, y); y -= b.h + gap; return ops; }); },
  };
};
const columns = (cells, gap) => ({ // cells: [box, width]
  h: Math.max(...cells.map(([b]) => b.h)),
  draw(x, top) { let at = x; return cells.flatMap(([b, w]) => { const ops = b.draw(at, top); at += w + gap; return ops; }); },
});
const panel = (box, w, { pad = 9, fill = WHITE, stroke = LINE, accent, minH = 0 } = {}) => {
  const h = Math.max(minH, box.h + 2 * pad);
  return { h, draw: (x, top) => [
    roundRect(x, top, w, h, 7, fill, stroke), ...(accent ? [roundRect(x, top - 8, 3, h - 16, 1.5, accent)] : []), ...box.draw(x + pad, top - pad)] };
};
// Panels side by side, all as tall as the tallest.
const panels = (boxes, w, gap, options = () => ({})) => {
  const tallest = Math.max(...boxes.map((b, i) => panel(b, w, options(i)).h));
  return columns(boxes.map((b, i) => [panel(b, w, { ...options(i), minH: tallest }), w]), gap);
};

/** Everything that draws text, at one size. scale 1 is 9 point body text. */
function writer(scale) {
  const s = (size) => size * scale;
  const words = (value, { bold = false, size = 9, color = INK, indent = 0, align = "left" } = {}, w = CONTENT_WIDTH) => {
    if (!value) return null;
    const style = { font: bold ? "F2" : "F1", size: s(size), color };
    const lines = wrap(value, style, w - indent);
    const step = style.size * LEADING;
    return { h: lines.length * step, draw: (x, top) => lines.map((l, i) =>
      text(l, style, x + indent + (align === "center" ? (w - indent - widthOf(l, style)) / 2 : 0), top - i * step - style.size * 0.98)) };
  };
  const heading = (value) => {
    const title = words(value, { bold: true, size: 11.5 });
    return { h: title.h + 6, draw: (x, top) => [...title.draw(x, top), rect(x, top - title.h - 1, 30, 2.2, YELLOW)] };
  };
  // A heading with a short remark on the same line.
  const headingRow = (value, remark, w) => {
    const title = heading(value), side = widthOf(value, { font: "F2", size: s(11.5) }) + 14;
    return columns([[title, side], [stack([space(s(2.5)), words(remark, { size: 8.5, color: SOFT }, w - side)]), w - side]], 0);
  };
  const bullet = (value, w) => {
    const body = words(value, { indent: s(10) }, w);
    return { h: body.h, draw: (x, top) => [text("•", { font: "F2", size: s(9), color: INK }, x + 1, top - s(9) * 0.98), ...body.draw(x, top)] };
  };
  const pill = (value, { size = 8.5, bold = false, fill = CREAM, stroke = LINE, color = INK } = {}) => {
    const style = { font: bold ? "F2" : "F1", size: s(size), color };
    const h = s(size) * 1.75, w = widthOf(value, style) + s(size) * 1.5;
    return { h, w, draw: (x, top) => [roundRect(x, top, w, h, h / 2, fill, stroke), text(value, style, x + s(size) * 0.75, top - h / 2 - s(size) * 0.35)] };
  };
  return { s, words, heading, headingRow, bullet, pill };
}

// ---- Sections ----

function verdictBox(v, { s, words, pill, bullet, heading }) {
  const inner = CONTENT_WIDTH - 24, gap = 18;
  const left = inner * 0.5, right = inner - left - gap;
  const badge = pill(v.badge, { size: 9.5, bold: true, fill: YELLOW, stroke: INK });
  const main = columns([
    [stack([
      words(v.title, { size: 9.5, bold: true, color: SOFT }, left), space(3),
      words(v.direction, { size: 18, bold: true }, left), space(5),
      badge, space(5),
      words(v.summary, { size: 10 }, left), space(4),
      words(v.meaning, { size: 8.5, color: SOFT }, left), space(3),
      words(v.preference, { size: 8.5 }, left),
    ]), left],
    [stack([words(v.reasonsTitle, { bold: true, size: 9.5 }, right), space(1), ...v.reasons.map((r) => bullet(r.text, right))], s(2)), right],
  ], gap);
  const listPanel = (title, list) => list.length && panel(stack([words(title, { bold: true, size: 9.5 }, inner - 18), ...list.map((r) => bullet(r.text, inner - 18))], 1), inner, { pad: 7, fill: WHITE });
  return panel(stack([main, listPanel(v.cautionsTitle, v.cautions), listPanel(v.limitationsTitle, v.limitations)].filter(Boolean), 8), CONTENT_WIDTH, { pad: 12, fill: PALE, stroke: YELLOW });
}

// Each question is one part of the bar, so a skipped question never looks like a wrong answer.
function aptitudeBox(a, { s, words, heading }) {
  const width = CONTENT_WIDTH - 24, labelW = s(158), noteW = s(118), scoreW = s(60), barH = s(9);
  const barW = width - labelW - noteW - scoreW;
  const bar = (row) => ({ h: s(16), draw: (x, top) => {
    const y = top - (s(13) - barH) / 2, w = barW / row.total - 2;
    return Array.from({ length: row.total }, (_, i) => part(x + i * (w + 2), y, w, barH, i < row.correct ? "correct" : i < row.attempted ? "wrong" : "open"));
  } });
  const part = (x, y, w, h, kind) => (kind === "open" ? `[2 2] 0 d ${roundRect(x, y, w, h, 2, WHITE, TRACK)} [] 0 d` : roundRect(x, y, w, h, 2, kind === "correct" ? YELLOW : TRACK, kind === "correct" ? INK : TRACK));
  const legend = { h: s(12), draw: (x, top) => { let at = x; return a.legend.flatMap((label, i) => {
    const style = { font: "F1", size: s(8.5), color: SOFT };
    const ops = [part(at, top - s(1.5), 14, s(8), ["correct", "wrong", "open"][i]), text(label, style, at + 19, top - s(8.6))];
    at += 19 + widthOf(label, style) + 16;
    return ops;
  }); } };
  return panel(stack([
    columns([[heading(a.title), s(190)], [legend, width - s(190)]], 0), space(5),
    ...a.rows.map((row) => columns([[words(row.label, {}, labelW), labelW], [bar(row), barW + 8],
      [words(row.valueText, { bold: true }, scoreW), scoreW], [words(row.note, { size: 8.5, color: SOFT }, noteW) ?? space(0), noteW - 8]], 0)),
    space(4), words(a.note, { size: 8.5, color: SOFT }, width),
  ]), CONTENT_WIDTH, { pad: 12 });
}

function donut(chart, w, { s, words }) {
  const r = s(35), thick = s(15);
  const drawn = chart.rows.filter((row) => row.value > 0);
  const ring = { h: 2 * r + thick + 6, draw: (x, top) => {
    const cx = x + w / 2, cy = top - r - thick / 2 - 2;
    if (!drawn.length) return [`${s(15)} w 0 J ${LINE} RG ${arc(cx, cy, r, 0, 2 * Math.PI - 0.0001)} S`];
    let start = 0;
    return drawn.map((row, i) => {
      const from = start; start += row.value * 2 * Math.PI;
      const gap = drawn.length > 1 ? 0.025 : 0;
      return `${n(thick)} w 0 J ${RAMP[i]} RG ${arc(cx, cy, r, from + gap, Math.max(from + gap + 0.001, start - gap))} S`;
    });
  } };
  const valueW = s(48);
  const legend = chart.rows.map((row, i) => columns([
    [{ h: s(11), draw: (x, top) => [roundRect(x, top - s(1.8), s(7), s(7), 2, RAMP[i])] }, s(11)],
    [words(row.label, { size: 8.5 }, w - valueW - s(11)), w - valueW - s(11)],
    [words(row.valueText, { size: 8.5, color: SOFT }, valueW), valueW]], 0));
  return stack([ring, ...legend], s(1.5));
}

function radar(chart, w, { s }) {
  const r = s(47), label = { font: "F1", size: s(8.5), color: INK };
  const count = chart.rows.length;
  return { h: 2 * r + s(38), draw: (x, top) => {
    const cx = x + w / 2, cy = top - r - s(19);
    const at = (i, value) => { const a = (i % count) * 2 * Math.PI / count; return [cx + value * r * Math.sin(a), cy + value * r * Math.cos(a)]; };
    const known = (i) => chart.rows[i % count].value !== null;
    const wedges = chart.rows.flatMap((_, i) => (known(i) && known(i + 1) ? [[at(i, chart.rows[i].value), at(i + 1, chart.rows[(i + 1) % count].value)]] : []));
    return [
      ...wedges.map(([a, b]) => `${PALE} rg ${polygon([[cx, cy], a, b], "f")}`),
      ...[0.5, 1].map((level) => `${LINE} RG 0.7 w ${polygon(chart.rows.map((_, i) => at(i, level)), "S")}`),
      ...chart.rows.map((_, i) => line(cx, cy, ...at(i, 1), known(i) ? LINE : TRACK, 0.7, known(i) ? "" : "2 2")),
      ...wedges.map(([a, b]) => line(...a, ...b, INK, 1.2)),
      ...chart.rows.flatMap((row, i) => (row.used ? [`${INK} RG 1.1 w ${circle(...at(i, 1), 4.4, "S")}`] : [])),
      ...chart.rows.flatMap((row, i) => (known(i) ? [`${YELLOW} rg ${INK} RG 0.8 w ${circle(...at(i, row.value), 2.6, "B")}`] : [])),
      ...chart.rows.map((row, i) => {
        const [px, py] = at(i, 1), wide = widthOf(row.label, label), a = i * 2 * Math.PI / count;
        const side = Math.sin(a);
        const lx = Math.abs(side) < 0.01 ? px - wide / 2 : side > 0 ? Math.min(px - s(6), x + w - wide) : Math.max(px + s(6) - wide, x);
        const down = Math.cos(a) < 0;
        return text(row.label, label, lx, py + (down ? -s(14) : s(8)));
      }),
    ];
  } };
}

function directionBars(chart, w, { s, words }) {
  return stack(chart.rows.map((row) => stack([
    words(row.label, { size: 8.5, bold: row.lead }, w),
    { h: s(9), draw: (x, top) => [roundRect(x, top - 1, w, s(7), 3, CREAM, LINE),
      ...(row.value > 0 ? [roundRect(x, top - 1, Math.max(s(7), w * row.value), s(7), 3, row.lead ? YELLOW : TRACK, INK)] : [])] },
    words(row.valueText, { size: 8.5, color: SOFT }, w),
  ], 1)), s(4));
}

function chartsBox(charts, kit, extra) {
  const { words } = kit, gap = 9, w = (CONTENT_WIDTH - 2 * gap) / 3, inner = w - 18;
  const draw = { donut, radar, bars: directionBars };
  const tops = charts.map((c) => stack([words(c.title, { bold: true, size: 10.5 }, inner), words(c.about, { size: 8.5, color: SOFT }, inner)], 3));
  const top = Math.max(...tops.map((b) => b.h));
  const plots = charts.map((c) => draw[c.kind](c, inner, kit));
  const plot = Math.max(...plots.map((b) => b.h));
  const boxes = charts.map((c, i) => stack([
    { h: top + 8, draw: tops[i].draw }, // so the three drawings start level
    { h: plot + 8 + extra, draw: (x, y) => plots[i].draw(x, y - extra / 2) },
    words(c.reading, { bold: true, size: 8.5 }, inner)]));
  return panels(boxes, w, gap, () => ({ pad: 9 }));
}

// ---- Page 2 and later ----

const pairs = (list) => list.reduce((rows, item, i) => { if (i % 2) rows.at(-1).push(item); else rows.push([item]); return rows; }, []);

// One line per group: the label, then its items.
function groupsBox(p, { s, words, headingRow }) {
  const w = CONTENT_WIDTH - 24, label = s(140);
  const rows = p.groups.map((g) => columns([[words(g.label, { bold: true, size: 8.5, color: SOFT }, label - 6), label], [words(g.items.map((x) => x.text).join(" · "), {}, w - label), w - label]], 0));
  return panel(stack([headingRow(p.title, p.intro, w), stack(rows, 2.5)], 5), CONTENT_WIDTH, { pad: 10, ...(p.id === "overview" ? { fill: PALE, stroke: YELLOW } : {}) });
}

function careersBox(c, kit) {
  const { s, words, heading } = kit, gap = 9, w = (CONTENT_WIDTH - gap) / 2, inner = w - 22;
  const tag = (career) => ({ h: s(11.5), draw: (x, top) => [roundRect(x, top - s(2), s(7), s(7), 2, areaColour(career.areaId)), text(career.area, { font: "F1", size: s(8.5), color: SOFT }, x + s(11), top - s(8.4))] });
  const card = (career) => {
    const lines = careerText(career); // area, title, status, then the rest, in the report's own order
    return stack([tag(career), words(lines[1], { bold: true, size: 11 }, inner), words(lines[2], { bold: true, size: 8.5, color: SOFT }, inner),
      ...lines.slice(3).map((l) => words(l, { size: 8.5 }, inner))], 1);
  };
  const label = s(170), rest = CONTENT_WIDTH - 24 - label;
  const chosen = c.chosen.map((x) => columns([[words(`${x.place}. ${x.title}`, { bold: true }, label - 6), label], [words(x.statusLabel, { size: 8.5 }, rest), rest]], 0));
  const explore = c.explore.map((x) => stack([words(x.title, { bold: true }, CONTENT_WIDTH - 24), words(x.statusLabel, { size: 8.5, color: SOFT }, CONTENT_WIDTH - 24), words(x.text, { size: 8.5 }, CONTENT_WIDTH - 24)], 0.5));
  return [
    panel(stack([heading(c.title), words(c.chosenTitle, { bold: true, size: 10 }), words(c.chosenIntro, { size: 8.5, color: SOFT }), ...chosen], 4), CONTENT_WIDTH, { pad: 10, fill: PALE, stroke: YELLOW }),
    { ...stack([words(c.alignedTitle, { bold: true, size: 10.5 }), words(c.alignedIntro, { size: 8.5, color: SOFT })], 2), keepWithNext: true }, // never left alone at the foot of a page
    ...pairs(c.aligned).map((row) => panels(row.map(card), w, gap, (i) => ({ pad: 7.5, accent: areaColour(row[i].areaId) }))),
    c.explore.length && panel(stack([words(c.exploreTitle, { bold: true, size: 10 }), ...explore], 4), CONTENT_WIDTH, { pad: 10 }),
  ].filter(Boolean);
}
function stepsBox(steps, kit) {
  const { s, words, headingRow } = kit, gap = 16, w = (CONTENT_WIDTH - 24 - gap) / 2, indent = s(20);
  const step = ({ title, text: body }, i) => {
    const copy = stack([words(title, { bold: true }, w - indent), words(body, {}, w - indent)], 1);
    return { h: copy.h, draw: (x, top) => [`${YELLOW} rg ${INK} RG 0.8 w ${circle(x + s(6.5), top - s(8), s(5), "B")}`, ...copy.draw(x + indent, top)] };
  };
  return panel(stack([headingRow(steps.title, steps.intro, CONTENT_WIDTH - 24),
    ...pairs(steps.items.map(step)).map((row) => columns(row.map((b) => [b, w]), gap))], 5), CONTENT_WIDTH, { pad: 10 });
}

// ---- Fitting: sections flow from sheet to sheet. A section that does not fit moves to the next
//      sheet whole, so nothing is ever cut off. ----

const SCALES = [1.06, 1.04, 1.02, 1, 0.98, 0.96, 0.94, 0.92, 0.9];
const ROOM = PAGE.height - PAGE.top - PAGE.bottom;
const MIN_GAP = 9;
export const MAX_PAGES = 6;

const masthead = (report, page, { words }) => columns([
  [stack([words(report.brand, { bold: true, size: 9, color: SOFT }, 290), words(report.title, { bold: true, size: 17 }, 290)], 0), 290],
  [stack([space(12), words(report.intro, { size: 8.5, color: SOFT }, CONTENT_WIDTH - 290), words(page.title, { bold: true, size: 9 }, CONTENT_WIDTH - 290)], 1), CONTENT_WIDTH - 290]], 0);

function sectionBoxes(section, kit) {
  if (section.kind === "groups") return [groupsBox(section, kit)];
  if (section.kind === "verdict") return [verdictBox(section, kit)];
  if (section.kind === "charts") return [stack([kit.heading(section.title), chartsBox(section.charts, kit, 0)], 4)];
  if (section.kind === "aptitude") return [aptitudeBox(section, kit)];
  if (section.kind === "careers") return careersBox(section, kit);
  if (section.kind === "steps") return [stepsBox(section, kit)];
  throw new Error(`Unknown section kind: ${section.kind}`);
}

// The whole report as one list of boxes, in reading order. A page title is kept with what follows it.
function reportBoxes(report, kit) {
  return report.pages.flatMap((page, i) => [
    i === 0 ? masthead(report, page, kit) : { ...kit.words(page.title, { bold: true, size: 14 }), keepWithNext: true },
    ...page.sections.flatMap((section) => sectionBoxes(section, kit)),
    ...(i === report.pages.length - 1 ? [kit.words(report.disclaimer, { size: 8.5, color: SOFT })] : []),
  ]);
}

// Puts boxes on sheets in order, moving a box that does not fit to the next sheet whole.
function paginate(boxes) {
  const sheets = [];
  let sheet = [], used = 0;
  boxes.forEach((box, i) => {
    const next = box.keepWithNext ? boxes[i + 1] : null;
    const need = box.h + (next ? MIN_GAP + next.h : 0) + (sheet.length ? MIN_GAP : 0);
    if (used + need > ROOM && sheet.length) { sheets.push(sheet); sheet = []; used = 0; }
    used += box.h + (sheet.length ? MIN_GAP : 0);
    sheet.push(box);
  });
  if (sheet.length) sheets.push(sheet);
  return sheets;
}

/**
 * Returns { scale, pages }: lists of drawing commands, one per sheet, using the fewest sheets and
 * then the largest text that keeps that number. If a section cannot fit on one sheet, or the report
 * needs more than MAX_PAGES, even at the smallest readable size, it throws, so nothing is cut off.
 */
export function layoutReport(report) {
  const options = SCALES.map((scale) => {
    const boxes = reportBoxes(report, writer(scale));
    return boxes.some((b) => b.h > ROOM) ? null : { scale, sheets: paginate(boxes) };
  }).filter((o) => o && o.sheets.length <= MAX_PAGES);
  if (!options.length) throw Object.assign(new Error("The report does not fit"), { code: "TOO_LONG" });
  const fewest = Math.min(...options.map((o) => o.sheets.length));
  const { scale, sheets } = options.find((o) => o.sheets.length === fewest); // SCALES runs from largest to smallest
  const pages = sheets.map((boxes) => [
    rect(0, PAGE.height, PAGE.width, PAGE.height, CREAM), rect(0, PAGE.height, PAGE.width, 6, YELLOW),
    ...stack(boxes, MIN_GAP).draw(PAGE.margin, PAGE.height - PAGE.top),
  ]);
  return { scale, pages };
}

/** Returns the PDF file as bytes. */
export function createReportPdf(report) {
  const { pages } = layoutReport(report);
  const footer = { font: "F1", size: 8.5, color: SOFT };
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Lang (en-IN) /ViewerPreferences << /DisplayDocTitle true >> >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Title (${escape(report.title)}) >>`,
  ];
  pages.forEach((ops, i) => {
    const content = [...ops, text(`Page ${i + 1} of ${pages.length}`, footer, PAGE.margin, 17)].join("\n");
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
