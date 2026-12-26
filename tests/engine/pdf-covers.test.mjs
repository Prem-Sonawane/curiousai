// The downloaded PDF with its two poster pages: front poster, the two report pages exactly as
// without posters, back poster. Reads the files the app ships (public/assets).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { createReportPdf, coverPlacement, readPng } from "../../public/engine/pdf.mjs";
import { buildReport } from "../../public/engine/report.mjs";
import { createInterview } from "../../public/engine/interview.mjs";
import { addAptitude, createActivity } from "../../public/engine/aptitude.mjs";
import { ITEMS } from "../../public/engine/aptitude-items.mjs";
import { STUDENTS } from "./students.mjs";
import { pdfStrings } from "./pdf-reader.mjs";

const asset = (name) => new Uint8Array(readFileSync(new URL(`../../public/assets/${name}`, import.meta.url)));
const FRONT = asset("curious-minds-front-cover.png");
const BACK = asset("curious-minds-back-cover.png");
const COVERS = { front: FRONT, back: BACK };

function report(name = "pcm") {
  const interview = createInterview({ sessionId: name });
  while (interview.current()) interview.answer(STUDENTS[name].script[interview.current().id] ?? { selected: { unsure: true } });
  const { profile, ruledOut } = interview.result();
  const activity = createActivity();
  for (const item of ITEMS) { activity.choose(item.answer); activity.next(); }
  return buildReport({ profile: addAptitude(profile, activity.results()), ruledOut, picks: ["doctor", "software_engineer", "designer", "lawyer", "entrepreneur"] });
}

// A small reader for the PDFs pdf.mjs writes: objects by number, the page list, each page's drawing.
function readPdf(bytes) {
  const file = Buffer.from(bytes).toString("latin1");
  const objects = new Map();
  for (const m of file.matchAll(/(\d+) 0 obj\n([\s\S]*?)\nendobj\n/g)) objects.set(Number(m[1]), m[2]);
  const kids = [...objects.get(2).match(/\/Kids \[([^\]]*)\]/)[1].matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1]));
  const count = Number(objects.get(2).match(/\/Count (\d+)/)[1]);
  const streamOf = (n) => objects.get(n).match(/stream\n([\s\S]*)\nendstream$/)[1];
  const pages = kids.map((n) => {
    const page = objects.get(n);
    const contents = Number(page.match(/\/Contents (\d+) 0 R/)[1]);
    const image = page.match(/\/Cover (\d+) 0 R/);
    return { page, drawing: streamOf(contents), image: image ? { dict: objects.get(Number(image[1])).split("\nstream\n")[0], data: streamOf(Number(image[1])) } : null };
  });
  return { file, objects, kids, count, pages };
}

test("the download has exactly four A4 pages: front poster, report page 1, report page 2, back poster", () => {
  const pdf = readPdf(createReportPdf(report(), { covers: COVERS }));
  assert.equal(pdf.count, 4);
  assert.equal(pdf.kids.length, 4);
  assert.equal(pdf.file.match(/\/Type \/Page\b/g).length, 4);
  assert.ok(pdf.pages.every((p) => p.page.includes("/MediaBox [0 0 595 842]")), "every page A4 portrait");
  assert.deepEqual(pdf.pages.map((p) => !!p.image), [true, false, false, true]);
  assert.match(pdf.pages[1].drawing, /Page 1 of 2/);
  assert.match(pdf.pages[2].drawing, /Page 2 of 2/);
  assert.ok(pdf.file.startsWith("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"), "binary marker for a file holding images");
  assert.match(pdf.file, /startxref\n\d+\n%%EOF\n$/);
});

test("the two report pages are exactly the pages of the PDF without posters", () => {
  const r = report();
  const plain = readPdf(createReportPdf(r));
  const four = readPdf(createReportPdf(r, { covers: COVERS }));
  assert.equal(plain.count, 2);
  assert.deepEqual(four.pages.slice(1, 3).map((p) => p.page), plain.pages.map((p) => p.page), "page objects (size, fonts, resources)");
  assert.deepEqual(four.pages.slice(1, 3).map((p) => p.drawing), plain.pages.map((p) => p.drawing), "every drawing command");
  for (const n of [1, 3, 4, 5]) assert.equal(four.objects.get(n), plain.objects.get(n), `object ${n}`);
  assert.deepEqual(pdfStrings(createReportPdf(r, { covers: COVERS })), pdfStrings(createReportPdf(r)), "the same text, in the same order");
});

test("each poster is the supplied image, byte for byte, and its own page", () => {
  const pdf = readPdf(createReportPdf(report(), { covers: COVERS }));
  for (const [page, png] of [[pdf.pages[0], FRONT], [pdf.pages[3], BACK]]) {
    const image = readPng(png);
    assert.equal(image.width, 1055);
    assert.equal(image.height, 1491);
    assert.match(page.image.dict, new RegExp(`/Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${image.width} >>`));
    assert.ok(Buffer.from(page.image.data, "latin1").equals(Buffer.from(image.data)), "the PNG's own pixel data, not re-encoded");
    assert.match(page.drawing, /^q [\d.]+ 0 0 [\d.]+ [\d.]+ [\d.]+ cm \/Cover Do Q$/);
  }
  assert.notDeepEqual(readPng(FRONT).data, readPng(BACK).data);
});

test("each embedded poster decodes as a PDF reader decodes it: Flate, then one PNG filter byte per row", () => {
  const pdf = readPdf(createReportPdf(report(), { covers: COVERS }));
  for (const page of [pdf.pages[0], pdf.pages[3]]) {
    const pixels = inflateSync(Buffer.from(page.image.data, "latin1"));
    const [width, height] = page.image.dict.match(/\/Width (\d+) \/Height (\d+)/).slice(1).map(Number);
    const row = 1 + width * 3; // filter byte + RGB
    assert.equal(pixels.length, height * row, "exactly the declared width and height of RGB pixels");
    for (let y = 0; y < height; y++) assert.ok(pixels[y * row] <= 4, `row ${y}: a valid PNG predictor`);
    assert.ok(new Set(pixels.subarray(1, row)).size > 8, "a real picture, not a blank page");
  }
});

test("each poster fills the page, keeps its proportions and stays wholly visible", () => {
  const pdf = readPdf(createReportPdf(report(), { covers: COVERS }));
  for (const page of [pdf.pages[0], pdf.pages[3]]) {
    const [w, h, x, y] = page.drawing.match(/^q ([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm/).slice(1).map(Number);
    assert.ok(x >= 0 && y >= 0 && x + w <= 595.01 && y + h <= 842.01, "inside the page: nothing cut off");
    assert.ok(Math.abs(w / h - 1055 / 1491) < 0.0002, "not stretched");
    assert.ok(w >= 594.99 || h >= 841.99, "touches two edges of the page");
    assert.ok(w * h >= 0.998 * 595 * 842, "fills the page");
    assert.ok(Math.abs(x - (595 - w - x)) < 0.02 && Math.abs(y - (842 - h - y)) < 0.02, "centred");
  }
  // Any shape fits whole, without stretching.
  for (const size of [{ width: 2000, height: 1000 }, { width: 500, height: 2000 }]) {
    const p = coverPlacement(size);
    assert.ok(p.x >= 0 && p.y >= 0 && p.w <= 595.001 && p.h <= 842.001 && Math.abs(p.w / p.h - size.width / size.height) < 1e-9);
  }
});

test("without posters the PDF is unchanged; the same report and posters give the same bytes", () => {
  const r = report();
  assert.deepEqual(createReportPdf(r), createReportPdf(r, {}));
  assert.ok(!Buffer.from(createReportPdf(r)).toString("latin1").includes("/XObject"));
  assert.deepEqual(createReportPdf(r, { covers: COVERS }), createReportPdf(r, { covers: COVERS }));
});

test("an unusable poster file is refused plainly, so the page can fall back to the report alone", () => {
  const png = (patch) => { const b = new Uint8Array(FRONT); patch(b); return b; };
  for (const [why, bytes] of [
    ["not a PNG", new Uint8Array([1, 2, 3])],
    ["empty", undefined],
    ["cut short", FRONT.subarray(0, 100)],
    ["16-bit", png((b) => { b[24] = 16; })],
    ["interlaced", png((b) => { b[28] = 1; })],
    ["with transparency (RGBA)", png((b) => { b[25] = 6; })],
  ]) {
    assert.throws(() => createReportPdf(report(), { covers: { front: bytes, back: BACK } }), { code: "BAD_COVER" }, why);
  }
});
