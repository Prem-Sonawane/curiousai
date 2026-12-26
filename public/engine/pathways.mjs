// What each stream studies in Class 11 and 12, and which degrees each stream keeps open.
//
// NOT READY FOR STUDENTS until a qualified counsellor has reviewed it. Every rule below was
// checked on 2026-12-24 against the sources listed with it. Where the official bulletin could not
// be read, the rule is the one several sources agree on, and `basis` says so. Minimum marks,
// age limits and reserved-category rules change every year and differ by college, so they are
// deliberately left out: the report always tells students to check the current bulletin.
//
// Combinations are illustrative. Boards and schools differ, and no school offers every elective.

const freeze = (value) => {
  for (const child of Object.values(value)) if (child && typeof child === "object") freeze(child);
  return Object.freeze(value);
};

export const CHECKED_ON = "2026-12-24";

// Class 11 and 12 subjects. Kept apart from the scoring vocabulary on purpose: they describe
// what a student would study, not what the scoring reads.
export const CLASS12_SUBJECTS = freeze({
  physics: "Physics", chemistry: "Chemistry", maths: "Mathematics", applied_maths: "Applied Mathematics",
  biology: "Biology", english: "English", computer_science: "Computer Science",
  informatics_practices: "Informatics Practices", information_technology: "Information Technology",
  electronics: "Electronics", biotechnology: "Biotechnology", physical_education: "Physical Education",
  accountancy: "Accountancy", business_studies: "Business Studies", economics: "Economics",
  entrepreneurship: "Entrepreneurship", history: "History", political_science: "Political Science",
  geography: "Geography", psychology: "Psychology", sociology: "Sociology", fine_arts: "Fine Arts",
});

export const STREAM_IDS = Object.freeze(["PCM", "PCB", "COMMERCE", "ARTS"]);
export const STREAM_LABELS = freeze({
  PCM: "Science (PCM)", PCB: "Science (PCB)", COMMERCE: "Commerce", ARTS: "Arts / Humanities",
});

// core: studied by almost everyone in the stream. optional: offered by some schools only.
// For Arts the core is a choice: students usually take three or four of `chooseFrom`.
export const STREAM_COMBINATIONS = freeze({
  PCM: { core: ["physics", "chemistry", "maths", "english"], optional: ["computer_science", "information_technology", "electronics", "physical_education"] },
  PCB: { core: ["physics", "chemistry", "biology", "english"], optional: ["biotechnology", "information_technology", "maths", "physical_education"] },
  COMMERCE: { core: ["accountancy", "business_studies", "economics", "english"], optional: ["maths", "applied_maths", "informatics_practices", "entrepreneurship", "physical_education"] },
  ARTS: { core: ["english"], chooseFrom: ["history", "political_science", "geography", "psychology", "sociology", "economics", "fine_arts"], optional: ["maths", "applied_maths", "physical_education"] },
});
export const COMBINATION_NOTE = "These are common combinations, not fixed packages. Your board and school decide which subjects and electives you can take.";

const OFFICIAL = "official_page";
const AGREED = "secondary_sources_agree";
const VARIES = "varies_by_university";

const degree = (id, name, rule, exams, { basis = AGREED, note = "", sources = [] } = {}) => ({ id, name, ...rule, exams, basis, note, sources });
// `needs`: alternatives; any one complete set of Class 12 subjects is enough.
const needs = (...sets) => ({ anyStream: false, needs: sets });
const anyStream = { anyStream: true, needs: [] };
// Each university sets its own rule. `usually` is the common case, never a promise.
const varies = (...sets) => ({ anyStream: false, needs: sets, varies: true });

export const DEGREES = freeze(Object.fromEntries([
  degree("btech", "B.E. / B.Tech (engineering)", needs(["physics", "maths", "chemistry"], ["physics", "maths", "biology"], ["physics", "maths", "biotechnology"]),
    ["JEE Main", "JEE Advanced (for IITs)", "State engineering entrance tests"],
    { note: "Physics and Mathematics are needed. Many colleges also expect Chemistry.", sources: ["jeemain.nta.nic.in", "engineering.careers360.com/articles/jee-main-eligibility-criteria"] }),
  degree("barch", "B.Arch (architecture)", needs(["physics", "chemistry", "maths"]), ["NATA", "JEE Main Paper 2"],
    { note: "Physics, Chemistry and Mathematics are needed for most colleges.", sources: ["www.coa.gov.in", "www.nata.in"] }),
  degree("bsc_computing", "B.Sc in Computer Science, Data Science or Mathematics", varies(["maths"]), ["CUET UG", "University entrance tests"],
    { basis: VARIES, note: "Mathematics in Class 12 is usually needed.", sources: ["cuet.nta.nic.in"] }),
  degree("mbbs", "MBBS (medicine)", needs(["physics", "chemistry", "biology", "english"]), ["NEET UG"],
    { note: "Physics, Chemistry, Biology and English are needed.", sources: ["neet.nta.nic.in", "www.nmc.org.in"] }),
  degree("bds", "BDS (dentistry)", needs(["physics", "chemistry", "biology", "english"]), ["NEET UG"],
    { note: "Admission is through NEET UG, like MBBS.", sources: ["neet.nta.nic.in"] }),
  degree("bsc_nursing", "B.Sc Nursing", needs(["physics", "chemistry", "biology", "english"]), ["NEET UG or state and university nursing tests"],
    { note: "Physics, Chemistry, Biology and English are needed.", sources: ["www.indiannursingcouncil.org/eligibility-criteria"] }),
  degree("bpharm", "B.Pharm (pharmacy)", needs(["physics", "chemistry", "biology", "english"], ["physics", "chemistry", "maths", "english"]), ["State pharmacy or engineering entrance tests"],
    { note: "Physics and Chemistry, with Biology or Mathematics, are needed.", sources: ["pci.nic.in", "admission.soa.ac.in/pharmacy-2026"] }),
  degree("bpt", "BPT (physiotherapy)", needs(["physics", "chemistry", "biology", "english"]), ["NEET UG, CUET UG or university tests, depending on the state"],
    { note: "Rules are set by each state and university.", sources: ["www.careers360.com/courses/bpt-bachelor-of-physiotherapy"] }),
  degree("bsc_life", "B.Sc in Biotechnology, Microbiology or Life Sciences", varies(["biology"], ["maths"]), ["CUET UG", "University entrance tests"],
    { basis: VARIES, note: "Biology is usually needed. Some universities accept Mathematics instead for Biotechnology.", sources: ["cuet.nta.nic.in"] }),
  degree("bcom", "B.Com", varies([]), ["CUET UG", "University merit lists or entrance tests"],
    { basis: VARIES, note: "Many universities accept any stream. Some, including several top colleges, need Mathematics.", sources: ["university.careers360.com/articles/can-i-get-admission-in-srcc-without-math"] }),
  degree("bba", "BBA / BMS (business)", anyStream, ["CUET UG", "IPMAT", "University entrance tests"],
    { note: "Most universities accept any stream. Some programmes ask for Mathematics.", sources: ["cuet.nta.nic.in"] }),
  degree("ca", "Chartered Accountancy (CA)", anyStream, ["CA Foundation (ICAI)"],
    { note: "Open to students from any stream after Class 12. Graduates can join through a direct route.", sources: ["www.icai.org"] }),
  degree("cs", "Company Secretary (CS)", anyStream, ["CSEET (ICSI)"],
    { note: "Open to students from most streams after Class 12.", sources: ["www.icsi.edu"] }),
  degree("ba_economics", "BA / B.Sc Economics", varies(["maths"]), ["CUET UG", "University merit lists or entrance tests"],
    { basis: VARIES, note: "Several top universities need Mathematics. Others accept any stream.", sources: ["www.du.ac.in"] }),
  degree("ballb", "BA LLB (five-year law)", anyStream, ["CLAT", "AILET", "State law entrance tests"],
    { basis: OFFICIAL, note: "Open to students from any stream after Class 12.", sources: ["consortiumofnlus.ac.in/clat-2027/ug-eligibility.html"] }),
  degree("ba_psychology", "BA / B.Sc Psychology", anyStream, ["CUET UG", "University merit lists or entrance tests"],
    { note: "BA Psychology is usually open to any stream. Some B.Sc courses ask for Science.", sources: ["cuet.nta.nic.in"] }),
  degree("bjmc", "BJMC / BA Journalism and Mass Communication", anyStream, ["CUET UG", "University entrance tests"],
    { note: "Usually open to any stream.", sources: ["cuet.nta.nic.in"] }),
  degree("bdes", "B.Des (design)", anyStream, ["UCEED", "NID DAT", "NIFT entrance"],
    { note: "Many design schools accept any stream. A few, such as IIT Guwahati and IIT Roorkee, need Physics, Chemistry and Mathematics.", sources: ["www.uceed.iitb.ac.in"] }),
  degree("ba", "BA in Humanities or Social Sciences", anyStream, ["CUET UG", "University merit lists or entrance tests"],
    { note: "Usually open to any stream.", sources: ["cuet.nta.nic.in"] }),
  degree("any_graduate", "Any bachelor's degree", anyStream, ["UPSC Civil Services (after graduation)", "Bank and government exams"],
    { note: "Civil Services and most bank exams accept a degree in any subject, with an age limit.", sources: ["upsc.gov.in"] }),
].map((d) => [d.id, d])));

const subjectsOf = (stream) => {
  const c = STREAM_COMBINATIONS[stream];
  return { core: new Set([...c.core, ...(c.chooseFrom ?? [])]), optional: new Set(c.optional) };
};

/**
 * Whether a stream keeps a degree open.
 *   open           the usual subjects of the stream are enough
 *   with_elective  possible only with an elective that not every school offers (`missing` lists it)
 *   check          each university decides; the stream may or may not be enough
 *   closed         the stream does not include a subject the degree needs
 */
export function degreeAccess(degreeId, streamId) {
  const d = DEGREES[degreeId];
  if (!d || !STREAM_IDS.includes(streamId)) throw new Error(`Unknown degree or stream: ${degreeId}, ${streamId}`);
  if (d.anyStream) return { status: "open", missing: [] };
  const { core, optional } = subjectsOf(streamId);
  const options = d.needs.map((set) => set.filter((s) => !core.has(s)));
  if (options.some((missing) => !missing.length)) return { status: d.varies ? "check" : "open", missing: [] };
  const viaElective = options.filter((missing) => missing.every((s) => optional.has(s))).sort((a, b) => a.length - b.length)[0];
  if (viaElective) return { status: d.varies ? "check" : "with_elective", missing: viaElective };
  return { status: "closed", missing: options.sort((a, b) => a.length - b.length)[0] };
}

export const ACCESS_TEXT = freeze({
  open: "Open with this stream",
  with_elective: "Possible only with an extra subject",
  check: "Depends on the university",
  closed: "Not open with this stream",
});

/** Problems in the tables. An empty list means they are valid. */
export function validatePathways() {
  const problems = [];
  for (const [stream, c] of Object.entries(STREAM_COMBINATIONS)) {
    for (const s of [...c.core, ...(c.chooseFrom ?? []), ...c.optional]) if (!Object.hasOwn(CLASS12_SUBJECTS, s)) problems.push(`${stream}: unknown subject ${s}`);
  }
  for (const d of Object.values(DEGREES)) {
    if (!d.exams.length) problems.push(`${d.id}: no entrance route`);
    // Sources are written as bare addresses, so this file holds no link the engine could call.
    if (!d.sources.length || !d.sources.every((u) => /^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/.test(u))) problems.push(`${d.id}: needs sources`);
    if (![OFFICIAL, AGREED, VARIES].includes(d.basis)) problems.push(`${d.id}: unknown basis`);
    for (const set of d.needs) for (const s of set) if (!Object.hasOwn(CLASS12_SUBJECTS, s)) problems.push(`${d.id}: unknown subject ${s}`);
    if (!d.anyStream && !d.varies && !d.needs.length) problems.push(`${d.id}: no rule`);
    if (!STREAM_IDS.some((s) => degreeAccess(d.id, s).status !== "closed")) problems.push(`${d.id}: open to no stream`);
  }
  return problems;
}
