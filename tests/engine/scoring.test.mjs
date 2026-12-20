import test from "node:test";
import assert from "node:assert/strict";
import { CLUSTER_IDS } from "../../public/engine/taxonomy.mjs";
import { APTITUDES, CONFIDENCE_LABELS, INTERESTS, MOTIVATIONS, OUTCOMES, STREAMS, SUBJECTS, WORK_STYLES } from "../../public/engine/vocabulary.mjs";
import { clusterSignal, scoreClusters, toFit } from "../../public/engine/score-clusters.mjs";
import { scoreStreams, streamFit } from "../../public/engine/score-streams.mjs";
import { toEngineInput } from "../../public/engine/profile.mjs";
import { PROFILES, apt, build, profileOf, random } from "./fixtures.mjs";

const score = (profile) => ({ clusters: scoreClusters(profile), ...scoreStreams(profile) });
const fits = (profile) => {
  const { clusters, streamScores } = score(profile);
  return Object.fromEntries([...clusters.map((c) => [c.clusterId, c.fit]), ...streamScores.map((s) => [s.streamId, s.fit])]);
};
const outcome = (profile) => scoreStreams(profile).streamOutcome;
const stream = (profile, id) => scoreStreams(profile).streamScores.find((s) => s.streamId === id);
const cluster = (profile, id) => scoreClusters(profile).find((c) => c.clusterId === id);

// --- Section 9.1 profiles -------------------------------------------------------------

for (const [name, expected] of Object.entries(PROFILES)) {
  test(`profile "${name}" gives ${expected.outcome} ${expected.streams.join("+")}`, () => {
    const { clusters, streamOutcome } = score(profileOf(name));
    assert.equal(streamOutcome.type, expected.outcome);
    assert.deepEqual([...streamOutcome.streams].sort(), expected.streams);
    if (expected.top) assert.equal(clusters[0].clusterId, expected.top);
  });
}

test("formula reproduces the numbers published in section 9.1", () => {
  const A = { 4: 1, 3: 0.5, 2: 0, 1: -0.5, 0: -0.5 };
  const a = (...n) => Object.fromEntries(Object.entries(apt(...n)).map(([k, v]) => [k, A[v]]));
  // [trait values, two best clusters, PCM / PCB / Commerce / Arts]
  const cases = [
    [{ interest: { visual_design: 1, making_fixing: 0.5, stories_media: 0.5 }, subject: { art_music: 1, languages: 0.4, computers: 0.5, maths: -0.5, social_science: 0.3 }, style: { open_ended: 1, hands_on: 0.5 }, motivation: { create: 1, independence: 1 }, aptitude: a(2, 2, 3, 2, 2, 4) },
      { design: 93, media: 79 }, [58, 57, 57, 83]],
    [{ interest: { living_world: 1, health_care: 1 }, subject: { biology: 1, physical_science: 0.3, maths: -0.3, languages: 0.3 }, style: { people: 1, hands_on: 0.5 }, motivation: { help_others: 1, understand: 1 }, aptitude: a(2, 3, 3, 2, 4, 2) },
      { health: 95, natural_sci: 75 }, [59, 88, 53, 59]],
    [{ interest: { computing: 1, maths_puzzles: 1, making_fixing: 0.5 }, subject: { maths: 1, computers: 1, physical_science: 0.6 }, style: { people: -0.5, open_ended: 0.5 }, motivation: { make_things_work: 1, understand: 1 }, aptitude: a(4, 4, 2, 3, 3, 3) },
      { tech_data: 94, engineering: 76 }, [89, 63, 70, 57]],
    [{ interest: { money_trade: 1, organising_leading: 1 }, subject: { economics_money: 1, maths: 0.5, languages: 0.3 }, style: { people: 1 }, motivation: { independence: 1, challenge: 1 }, aptitude: a(3, 3, 3, 4, 2, 2) },
      { business: 92, finance: 80 }, [65, 57, 90, 64]],
    [{ interest: { debate_fairness: 1, people_society: 1, stories_media: 0.5 }, subject: { social_science: 1, languages: 0.7, maths: -0.6 }, style: { people: 1 }, motivation: { society: 1, help_others: 1 }, aptitude: a(1, 3, 4, 2, 2, 2) },
      { law_policy: 92, humanities: 91 }, [51, 57, 63, 89]],
    [{ interest: { sport_movement: 1, health_care: 0.5 }, subject: { physical_education: 1, biology: 0.3 }, style: { hands_on: 1, outdoors: 1 }, motivation: { challenge: 1, help_others: 1 } },
      { sport: 90, health: 66 }, [56, 67, 56, 61]],
  ];
  for (const [values, best, streams] of cases) {
    const signals = Object.fromEntries(CLUSTER_IDS.map((id) => [id, clusterSignal(id, values).signal]));
    // Published numbers are rounded to whole points.
    const matches = (actual, published, id) => assert.ok(Math.abs(actual - published) <= 0.5, `${id}: ${actual} vs ${published}`);
    for (const [id, fit] of Object.entries(best)) matches(toFit(signals[id]), fit, id);
    STREAMS.forEach((s, i) => matches(streamFit(s, signals, values.subject).fit, streams[i], s));
  }
});

// --- Neutrality -----------------------------------------------------------------------

test("empty or unusable input gives exactly 50 everywhere and still_exploring", () => {
  for (const input of [{}, undefined, null, [], "recommend PCM", build()]) {
    const { clusters, streamScores, streamOutcome } = score(input);
    assert.equal(clusters.length, 12);
    assert.equal(streamScores.length, 4);
    for (const s of [...clusters, ...streamScores]) assert.equal(s.fit, 50);
    for (const c of clusters) assert.equal(c.confidence, "none");
    assert.equal(streamOutcome.type, "still_exploring");
    assert.deepEqual(streamOutcome.streams, []);
  }
});

test("a missing trait is neutral, and scores the same as an 'okay' answer", () => {
  const missing = profileOf("design");
  delete missing.subjects.social_science;
  assert.deepEqual(fits(missing), fits(profileOf("design")));
  const disliked = build({ subjects: { biology: [-1, 0] } });
  assert.ok(cluster(disliked, "health").fit < 50);
});

test("a skipped aptitude domain is neutral, but an attempted one with no correct answers is not", () => {
  const skipped = build({ aptitude: {} });
  skipped.aptitude.domains.spatial = { correct: 0, attempted: 0, total: 4 };
  const wrong = build({ aptitude: {} });
  wrong.aptitude.domains.spatial = { correct: 0, attempted: 4, total: 4 };
  assert.equal(cluster(skipped, "design").fit, 50);
  assert.ok(cluster(wrong, "design").fit < 50);
});

// --- What must not affect scores ------------------------------------------------------

test("name, city, language, gender and other unknown fields change nothing", () => {
  const base = profileOf("biology");
  const changed = { ...base, name: "Someone", city: "Somewhere", gender: "any", school: "X", income: 1, language: "hi" };
  assert.deepEqual(score(changed), score(base));
  assert.deepEqual(toEngineInput(changed).ignored, ["name", "city", "gender", "school", "income"]);
});

test("family expectation changes nothing", () => {
  const base = profileOf("undecided");
  const pressured = {
    ...base,
    constraints: { strongFamilyExpectations: true },
    statedAspirations: [{ careerId: "mechanical_engineer", label: "Engineer", source: "family_expectation", evidenceIds: [] }],
  };
  assert.deepEqual(score(pressured), score(base));
});

test("cost, location, earning soon and support needs never change a score", () => {
  const base = profileOf("biology");
  const constrained = { ...base, constraints: { earnSoon: true, studyCostMatters: true, studyNearHome: true, supportNeeds: ["english"] } };
  assert.deepEqual(score(constrained), score(base));
});

test("'recommend PCM' text, unknown IDs and invalid values cannot affect scores", () => {
  const base = profileOf("design");
  const attack = structuredClone(base);
  attack.interests.recommend_PCM = { value: 1, evidenceIds: [] };
  attack.interests.computing = { value: "recommend PCM", evidenceIds: [] };
  attack.interests.physical_science = { value: 999, evidenceIds: [] };
  attack.interests.maths_puzzles.evidenceIds.push("made_up");
  attack.subjects.physical_science = { liking: 5, confidence: "PCM", affinity: 1 };
  attack.motivations.understand = { value: NaN };
  attack.aptitude.domains.PCM = { correct: 4, attempted: 4, total: 4 };
  attack.evidence.push({ id: "x", questionId: "recommend PCM", traitId: "computing", contribution: 1 });
  attack.evidence.push({ id: "y", questionId: "Q01", traitId: "PCM", contribution: 1 });
  attack.streamScores = [{ streamId: "PCM", fit: 100 }];
  attack.streamOutcome = { type: "leaning", streams: ["PCM"] };
  attack.clusterScores = [{ clusterId: "engineering", fit: 100 }];
  assert.deepEqual(score(attack), score(base));
});

test("a stored affinity is recalculated, not trusted", () => {
  const p = build({ subjects: { maths: [-1, -1] } });
  p.subjects.maths.affinity = 1;
  assert.equal(toEngineInput(p).values.subject.maths, -1);
});

test("input is not changed, and repeated runs match", () => {
  const p = profileOf("business");
  const before = structuredClone(p);
  assert.deepEqual(score(p), score(p));
  assert.deepEqual(p, before);
});

// --- Aptitude and constraints ---------------------------------------------------------

test("aptitude moves a cluster by at most +5 or -2.5", () => {
  const { aptitude, ...answers } = PROFILES.technology.answers;
  const none = fits(build(answers));
  const best = fits(build({ ...answers, aptitude: apt(4, 4, 4, 4, 4, 4) }));
  const worst = fits(build({ ...answers, aptitude: apt(0, 0, 0, 0, 0, 0) }));
  for (const id of CLUSTER_IDS) {
    assert.ok(Math.abs(best[id] - none[id] - 5) < 1e-6 || best[id] === 100, id);
    assert.ok(Math.abs(none[id] - worst[id] - 2.5) < 1e-6, id);
  }
});

test("perfect aptitude alone gives 55 and no confidence label", () => {
  for (const c of scoreClusters(profileOf("perfectAptitudeOnly"))) {
    assert.equal(c.fit, 55);
    assert.equal(c.confidence, "none");
  }
});

test("avoiding a working condition lowers only the listed clusters, by 5 points", () => {
  const base = profileOf("biology");
  const avoid = { ...base, constraints: { avoidConditions: ["medical_settings", "frequent_travel", "physical_risk"] } };
  const before = fits(base);
  const after = fits(avoid);
  for (const id of CLUSTER_IDS) assert.ok(Math.abs(before[id] - after[id] - (id === "health" ? 5 : 0)) < 1e-6, id);
});

// --- Confidence -----------------------------------------------------------------------

test("confidence needs enough evidence, not only a high fit", () => {
  assert.equal(cluster(profileOf("design"), "design").confidence, "strong");

  const unlinked = profileOf("design");
  unlinked.evidence = [];
  assert.ok(cluster(unlinked, "design").fit >= 75);
  assert.equal(cluster(unlinked, "design").confidence, "none");

  const contradiction = { ...profileOf("design"), contradictions: [{ traitIds: ["biology"], evidenceIds: [], status: "open" }] };
  assert.equal(cluster(contradiction, "design").confidence, "moderate");

  assert.equal(cluster(profileOf("undecided"), "sport").confidence, "early");
});

test("subject evidence is not mistaken for interest evidence", () => {
  // physical_science is the ID of both an interest and a subject.
  const p = build({ subjects: { physical_science: [1, 1] } });
  const input = toEngineInput(p);
  assert.equal(input.links.subject.physical_science.length, 2);
  assert.equal(input.links.interest.physical_science, undefined);
});

test("a trait cannot borrow evidence that belongs to a different trait", () => {
  const p = profileOf("design");
  p.interests.computing = { value: 1, evidenceIds: p.evidence.map((e) => e.id) };
  assert.deepEqual(toEngineInput(p).links.interest.computing, []);
});

// --- Minimum evidence for streams -----------------------------------------------------

const pcmBase = PROFILES.technology.answers;
const pcbBase = PROFILES.biology.answers;
const withSubjects = (answers, change) => build({ ...answers, subjects: { ...answers.subjects, ...change } });
const notNamed = (profile, id) => {
  assert.equal(stream(profile, id).sufficientEvidence, false);
  assert.ok(!outcome(profile).streams.includes(id));
};

test("PCM needs each of its minimum-evidence conditions", () => {
  assert.equal(stream(build(pcmBase), "PCM").sufficientEvidence, true);
  notNamed(withSubjects(pcmBase, { maths: [-1, 0] }), "PCM");
  notNamed(withSubjects(pcmBase, { physical_science: [0, -1] }), "PCM");
  notNamed(withSubjects(pcmBase, { maths: [0, 0], physical_science: [0, 0] }), "PCM");
  // Liking maths and science without any linked interest is not enough.
  notNamed(build({ ...pcmBase, interests: { stories_media: { Q01: 0.5, Q02: 0.5 } } }), "PCM");
  // Nor is an interest that rests only on the subject questions.
  notNamed(build({ ...pcmBase, interests: { computing: { Q03: 1 }, sport_movement: { Q02: 0.5 }, money_trade: { Q01: 0.3 } } }), "PCM");
});

test("PCB needs each of its minimum-evidence conditions", () => {
  assert.equal(stream(build(pcbBase), "PCB").sufficientEvidence, true);
  notNamed(withSubjects(pcbBase, { biology: [0, 0] }), "PCB");
  notNamed(withSubjects(pcbBase, { physical_science: [-1, 0] }), "PCB");
  notNamed(build({ ...pcbBase, interests: { people_society: { Q01: 0.5, Q02: 0.5 } } }), "PCB");
  notNamed(build({ ...pcbBase, interests: { health_care: { Q04: 1 }, people_society: { Q01: 0.5, Q02: 0.5 } } }), "PCB");
});

test("Commerce and Arts also need their own evidence", () => {
  notNamed(withSubjects(PROFILES.business.answers, { economics_money: [-1, 0] }), "COMMERCE");
  notNamed(build({ ...PROFILES.business.answers, interests: { sport_movement: { Q01: 0.5, Q02: 0.5 } } }), "COMMERCE");
  notNamed(build({ ...PROFILES.debate.answers, subjects: { social_science: [0, 0] } }), "ARTS");
  notNamed(build({ ...PROFILES.debate.answers, interests: { sport_movement: { Q01: 0.5, Q02: 0.5 } } }), "ARTS");
});

test("no stream is named without Q02, Q03 and five answered questions", () => {
  for (const missing of ["Q02", "Q03"]) {
    const p = profileOf("technology");
    p.evidence = p.evidence.filter((e) => e.questionId !== missing);
    assert.deepEqual(outcome(p), { type: "still_exploring", streams: [], reasonCodes: ["LOW_EVIDENCE"] });
  }
  const few = profileOf("technology");
  few.evidence = few.evidence.filter((e) => ["Q01", "Q02", "Q03", "Q04"].includes(e.questionId));
  assert.equal(outcome(few).type, "still_exploring");
});

test("liking maths alone does not produce PCM", () => {
  assert.equal(outcome(build({ interests: { maths_puzzles: { Q01: 0.5, Q02: 0.5 } }, subjects: { maths: [1, 1] }, styles: { people: 0 }, motives: {} })).type, "still_exploring");
});

// --- Outcome rules --------------------------------------------------------------------

test("uncertainty is shown when the interview ended early or an important contradiction is open", () => {
  assert.deepEqual(outcome({ ...profileOf("technology"), interviewStatus: "ended_early" }).reasonCodes, ["ENDED_EARLY"]);
  const open = (traitIds, status = "open") => ({ ...profileOf("technology"), contradictions: [{ traitIds, evidenceIds: [], status }] });
  assert.deepEqual(outcome(open(["computing"])).reasonCodes, ["OPEN_CONTRADICTION"]);
  assert.equal(outcome(open(["computing"], "accepted_as_mixed")).type, "leaning");
  assert.equal(outcome(open(["health_care"])).type, "leaning"); // not used by the top clusters
});

test("a leading cluster that does not depend on a stream gives no stream", () => {
  assert.ok(outcome(profileOf("practical")).reasonCodes.includes("LEADER_NOT_STREAM_DEPENDENT"));
  assert.ok(outcome(profileOf("sport")).reasonCodes.includes("LEADER_NOT_STREAM_DEPENDENT"));
});

// Bulk profiles also check the outcome rules against an independent reading of section 6.4.
function randomProfile(next, i) {
  const pick = (list) => list[Math.floor(next() * list.length)];
  const chosen = INTERESTS.map((id) => [next(), id]).sort((a, b) => a[0] - b[0]).slice(0, 4).map(([, id]) => id);
  const full = { Q01: 0.5, Q02: 0.5 };
  const motives = new Set();
  while (motives.size < 2) motives.add(pick(MOTIVATIONS));
  return build({
    sessionId: `random-${i}`,
    interests: { [chosen[0]]: full, [chosen[1]]: full, [chosen[2]]: full, [chosen[3]]: { Q02: -0.7 } },
    subjects: Object.fromEntries(SUBJECTS.map((id) => [id, [pick([-1, 0, 1]), 0]])),
    styles: Object.fromEntries(WORK_STYLES.map((id) => [id, pick([-1, 0, 1])])),
    motives: Object.fromEntries([...motives].map((id) => [id, 1])),
    aptitude: Object.fromEntries(APTITUDES.map((id) => [id, pick([1, 2, 2, 3, 3, 4])])),
  });
}

test("balanced random profiles do not favour any stream or cluster, and outcomes obey the rules", () => {
  const next = random(20261220);
  const N = 6000;
  const streams = {};
  const clusters = {};
  const types = {};
  for (let i = 0; i < N; i++) {
    const r = score(randomProfile(next, i));
    const [a, b, c] = r.streamScores;
    const o = r.streamOutcome;
    streams[a.streamId] = (streams[a.streamId] ?? 0) + 1;
    clusters[r.clusters[0].clusterId] = (clusters[r.clusters[0].clusterId] ?? 0) + 1;
    types[o.type] = (types[o.type] ?? 0) + 1;

    assert.ok(OUTCOMES.includes(o.type));
    for (const id of o.streams) {
      assert.ok(STREAMS.includes(id));
      assert.ok(r.streamScores.find((s) => s.streamId === id).sufficientEvidence);
    }
    if (o.type !== "still_exploring") {
      assert.ok(a.fit >= 57 && a.fit - c.fit > 6);
      assert.deepEqual(o.streams[0], a.streamId);
    }
    if (o.type === "leaning") assert.ok(a.fit >= 62 && a.fit - b.fit > 6 && o.streams.length === 1);
    if (o.type === "two_open") assert.ok(a.fit - b.fit <= 6 && o.streams.length === 2);
    if (o.type === "pcmb_combined") assert.ok(b.fit >= 60 && a.fit - b.fit < 8 && o.streams.length === 2);
    for (const x of r.clusters) {
      assert.ok(CLUSTER_IDS.includes(x.clusterId) && CONFIDENCE_LABELS.includes(x.confidence));
      assert.ok(x.fit >= 0 && x.fit <= 100);
    }
  }
  const share = (n) => (100 * (n ?? 0)) / N;
  for (const id of STREAMS) assert.ok(share(streams[id]) >= 18 && share(streams[id]) <= 32, `${id} ${share(streams[id])}%`);
  for (const id of CLUSTER_IDS) assert.ok(share(clusters[id]) >= 4 && share(clusters[id]) <= 13, `${id} ${share(clusters[id])}%`);
  for (const type of OUTCOMES) assert.ok(types[type] > 0, `${type} never occurred`);
});

// --- Ties -----------------------------------------------------------------------------

test("ties never follow table order", () => {
  const N = 2400;
  const firstCluster = {};
  const firstStream = {};
  for (let i = 0; i < N; i++) {
    const p = { sessionId: `session-${i}` };
    const c = scoreClusters(p)[0].clusterId;
    const s = scoreStreams(p).streamScores[0].streamId;
    firstCluster[c] = (firstCluster[c] ?? 0) + 1;
    firstStream[s] = (firstStream[s] ?? 0) + 1;
  }
  // Every item leads about equally often: 200 each for clusters, 600 each for streams.
  for (const id of CLUSTER_IDS) assert.ok(firstCluster[id] > 120 && firstCluster[id] < 280, `${id} ${firstCluster[id]}`);
  for (const id of STREAMS) assert.ok(firstStream[id] > 480 && firstStream[id] < 720, `${id} ${firstStream[id]}`);
  // The same session always gets the same order.
  assert.deepEqual(scoreClusters({ sessionId: "a" }), scoreClusters({ sessionId: "a" }));
});
