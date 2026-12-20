import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import * as vocab from "../../public/engine/vocabulary.mjs";
import { CLUSTERS, CLUSTER_IDS, PART_WEIGHTS, STREAM_SUBJECT_WEIGHTS, validateTaxonomy } from "../../public/engine/taxonomy.mjs";
import { CAREERS, validateCareers } from "../../public/engine/careers.mjs";

test("vocabulary sizes match the specification and IDs are unique", () => {
  const sizes = { INTERESTS: 13, SUBJECTS: 9, WORK_STYLES: 4, MOTIVATIONS: 7, APTITUDES: 6, STREAMS: 4 };
  for (const [name, size] of Object.entries(sizes)) {
    assert.equal(vocab[name].length, size, name);
    assert.equal(new Set(vocab[name]).size, size, name);
  }
  assert.equal(CLUSTER_IDS.length, 12);
});

test("every weight table is valid and adds up to 1", () => {
  assert.deepEqual(validateTaxonomy(), []);
});

test("validation catches a wrong total, an unknown ID and a bad neighbour", () => {
  const broken = structuredClone(CLUSTERS);
  broken.design.weights.interest.visual_design = 0.9;
  broken.media.weights.subject = { astrology: 1 };
  broken.sport.neighbours = ["sport"];
  const problems = validateTaxonomy(broken).join("\n");
  assert.match(problems, /design\.interest: weights add to/);
  assert.match(problems, /media\.subject: unknown ID "astrology"/);
  assert.match(problems, /sport: invalid neighbour/);
  const streams = structuredClone(STREAM_SUBJECT_WEIGHTS);
  streams.PCM.maths = 0.6;
  assert.match(validateTaxonomy(CLUSTERS, streams).join(), /stream PCM/);
});

test("tables cannot be changed at run time", () => {
  assert.throws(() => { CLUSTERS.design.weights.interest.visual_design = 1; }, TypeError);
  assert.throws(() => { PART_WEIGHTS.aptitude = 1; }, TypeError);
  assert.throws(() => { CAREERS[0].streamTags.push("PCM"); }, TypeError);
});

// Compares the code with the tables in the document, so neither can drift unnoticed.
test("weights, relevance and neighbours match CAREER_ENGINE_SPEC.md", () => {
  const spec = readFileSync(new URL("../../CAREER_ENGINE_SPEC.md", import.meta.url), "utf8");
  const rows = (start, end) => spec.slice(spec.indexOf(start), spec.indexOf(end))
    .split("\n").filter((l) => l.startsWith("|")).slice(2)
    .map((l) => l.split("|").slice(1, -1).map((cell) => cell.trim()));

  const names = Object.fromEntries(CLUSTER_IDS.map((id) => [CLUSTERS[id].name, id]));
  const taxonomy = rows("### 5.1 Clusters", "### 5.2 Trait weights");
  assert.equal(taxonomy.length, 12);
  for (const [cluster, , , neighbours, ...relevance] of taxonomy) {
    const id = cluster.match(/`(\w+)`/)[1];
    assert.deepEqual(neighbours.split(", ").map((n) => names[n]), CLUSTERS[id].neighbours, id);
    assert.deepEqual(relevance.map(Number), vocab.STREAMS.map((s) => CLUSTERS[id].streams[s]), id);
  }

  const weights = rows("### 5.2 Trait weights", "### 5.3 Formula");
  assert.equal(weights.length, 12);
  for (const [cluster, ...cells] of weights) {
    const id = cluster.replaceAll("`", "");
    Object.entries(CLUSTERS[id].weights).forEach(([group, expected], i) => {
      const found = Object.fromEntries([...cells[i].matchAll(/`(\w+)` (−?)([\d.]+)/g)]
        .map(([, trait, minus, n]) => [trait, minus ? -n : +n]));
      assert.deepEqual(found, { ...expected }, `${id}.${group}`);
    });
  }
});

test("career catalogue is valid and holds only the allowed fields", () => {
  assert.deepEqual(validateCareers(), []);
  const extra = [...CAREERS, { ...CAREERS[0], salary: 1 }];
  assert.match(validateCareers(extra).join(), /duplicate ID.*field "salary" is not allowed/);
});

test("engine is offline: it imports only its own modules and calls nothing external", () => {
  const dir = new URL("../../public/engine/", import.meta.url);
  for (const file of readdirSync(dir)) {
    const code = readFileSync(new URL(file, dir), "utf8");
    for (const [, from] of code.matchAll(/from\s+"([^"]+)"/g)) assert.match(from, /^\.\/[\w-]+\.mjs$/, file);
    assert.doesNotMatch(code, /fetch\(|import\(|XMLHttpRequest|firebase\.|https?:|Math\.random|Date\.now/, file);
  }
});
