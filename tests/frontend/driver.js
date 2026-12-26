// Test only. Runs inside the page, after script.js. Draws every screen with a harmless
// value and again with hostile values. Both must produce exactly the same elements and
// attributes, and the hostile text must be visible as text.
const PAYLOADS = {
  img: `<img src=x onerror="globalThis.xss=true">`,
  script: `<script>globalThis.xss=true</` + `script>`,
  breakout: `</div><button>Injected</button>`,
  svg: `<svg onload="globalThis.xss=true"></svg>`,
  attribute: `" onmouseover="globalThis.xss=true" autofocus onfocus="globalThis.xss=true" x="`,
  singleQuote: `' onclick='globalThis.xss=true' x='`,
  symbols: `Tom & "Jerry" 'quoted' &amp; &lt;b&gt; 5 < 6 > 4`,
  hindi: `नमस्ते "प्रिया" & <b>साथी</b>`,
};
const SAFE = "SAFEVALUE";

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const record = (name, fn) => Promise.resolve().then(fn).then(
  () => results.push(name),
  (e) => failures.push(`${name}: ${e.stack || e}`),
);

// Tags, classes and attributes, without text. The test value itself becomes VALUE, so a
// title attribute that holds it still matches, while an escape out of it does not.
function skeleton(node, value) {
  const attributes = [...node.attributes]
    .map((a) => `${a.name}=${a.value.split(value).join("VALUE")}`).sort().join("|");
  return `${node.tagName}[${attributes}](${[...node.children].map((c) => skeleton(c, value)).join(",")})`;
}

// draw(value) renders a screen and returns its root. `times` is how often the text must appear.
async function surface(name, draw, { times = 1, expected = (v) => v } = {}) {
  await record(name, async () => {
    const safe = skeleton(await draw(SAFE), SAFE);
    for (const [kind, value] of Object.entries(PAYLOADS)) {
      const root = await draw(value);
      const label = `${name} / ${kind}`;
      const found = root.textContent.split(expected(value)).length - 1;
      check(found === times, `${label}: text shown ${found} times, expected ${times}`);
      check(skeleton(root, value) === safe, `${label}: elements or attributes changed`);
      check(!root.querySelector("script, [onerror], [onload], [onclick], [onfocus], [onmouseover], [autofocus]"), `${label}: active content created`);
      check(![...root.querySelectorAll("button")].some((b) => b.textContent === "Injected"), `${label}: button injected`);
    }
  });
}

const NUMBERS = { numerical: 80, logical: 60, verbal: 40, abstract: 100, dataInt: 0 };
const pool = (v) => Array.from({ length: 10 }, () => ({ e: v, t: v, d: v, s: v }));
const report = (v, stream = v) => ({
  streamRecommendation: stream, subjectCombo: v, interestProfile: v, strengthsIdentified: [v, v],
  detailedGuidance: `${v}\n\n${v}`, streamScores: { science: 1, commerce: 2, arts: 3 },
});
const session = (v, extra) => ({
  name: v, age: v, phone: v, email: v, city: v, scores: NUMBERS, ranked: [0, 1], pool: pool(v), reportData: report(v), ...extra,
});
const request = (v, status) => ({ name: v, age: v, phone: v, email: v, city: v, status });
const clearChat = () => $("chatFeed").replaceChildren();

// WCAG contrast between two computed colours.
function contrast(a, b) {
  const light = (c) => {
    const [r, g, b] = c.match(/[\d.]+/g).map((n) => { const x = n / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// The real cards and detailed view in a 360-pixel-wide page, where the phone styles apply.
async function checkSmallScreen() {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;left:0;top:0;width:360px;height:740px;border:0";
  document.body.append(frame);
  const doc = frame.contentDocument;
  doc.documentElement.dataset.theme = "light";
  const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "/style.css";
  const loaded = new Promise((resolve) => { css.onload = resolve; });
  doc.head.append(css); await loaded;
  doc.body.append(doc.importNode($("sec-professions"), true));
  const dialog = doc.querySelector("dialog");
  const cards = [...doc.querySelectorAll(".explore-card")];
  const lefts = new Set(cards.map((c) => Math.round(c.getBoundingClientRect().left)));
  check(lefts.size === 1 && cards.every((c) => c.getBoundingClientRect().right <= 361 && c.scrollWidth <= c.clientWidth), `phone cards: ${[...lefts]} ${cards.map((c) => c.getBoundingClientRect().right)}`);
  check(doc.documentElement.scrollWidth <= 360, `page scrolls sideways: ${doc.documentElement.scrollWidth}`);
  check([...doc.querySelectorAll(".explore-card button")].every((b) => b.getBoundingClientRect().height >= 44), "touch targets");
  dialog.showModal();
  const box = dialog.getBoundingClientRect();
  check(Math.round(box.width) === 360 && dialog.scrollWidth <= dialog.clientWidth + 1, `phone detail: ${box.width} ${dialog.scrollWidth}`);
  frame.remove();
}

// The real report in a page of a given width: nothing may stick out or be cut off.
async function checkReportWidth(width) {
  const frame = document.createElement("iframe");
  frame.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:740px;border:0`;
  document.body.append(frame);
  const doc = frame.contentDocument;
  doc.documentElement.dataset.theme = "light";
  const css = doc.createElement("link"); css.rel = "stylesheet"; css.href = "/style.css";
  const loaded = new Promise((resolve) => { css.onload = resolve; });
  doc.head.append(css); await loaded;
  doc.body.append(doc.importNode(document.querySelector(".report-page"), true));
  check(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth, `report scrolls sideways at ${width}: ${doc.documentElement.scrollWidth}`);
  for (const n of doc.querySelectorAll("#reportBody *")) {
    const box = n.getBoundingClientRect();
    check(box.left >= -0.5 && box.right <= width + 0.5, `${n.className?.baseVal ?? n.className} sticks out at ${width}`);
    if (!n.children.length && n.textContent) check(parseFloat(frame.contentWindow.getComputedStyle(n).fontSize) >= 11, `small text at ${width}: ${n.textContent}`);
  }
  const charts = new Set([...doc.querySelectorAll(".chart")].map((n) => Math.round(n.getBoundingClientRect().left)));
  check(charts.size === (width < 640 ? 1 : width < 900 ? 2 : 3), `${charts.size} chart columns at ${width}`);
  frame.remove();
}

const visible = (id) => !$(id).classList.contains("hidden");

async function run() {
  VOICE.speak = () => {};

  // ---- Local OTP bypass (this page is on 127.0.0.1) ----
  await record("local OTP bypass", async () => {
    const fill = { nameInput: PAYLOADS.img, ageInput: "15", phoneInput: "9999999999", emailInput: "<b>@x.y", cityInput: PAYLOADS.breakout };
    for (const [id, value] of Object.entries(fill)) $(id).value = value;
    check($("btnTestStudent"), "bypass button missing");
    $("btnTestStudent").click();
    check($("sbStudent").textContent === "Test Student", "bypass identity");
    check(document.querySelector(".dev-banner")?.textContent.includes("OTP bypassed"), "bypass banner");
    check(!$("app").classList.contains("hidden"), "bypass did not open the app");
    check(ops.length === 0, `bypass used the database: ${ops}`);
  });

  // ---- The interview, from the test student's first question to the aptitude stage ----
  const feedText = () => $("chatFeed").textContent;
  const until = async (test, what) => {
    for (let i = 0; i < 200 && !test(); i++) await wait(10);
    check(test(), `timed out: ${what}`);
  };
  // Every question shows its own card panel, built with textContent only, and can still be answered in words.
  // Card steps show one panel of cards; open questions show none, only the text box. No step
  // shows a separate "I'm not sure" chip next to the text box.
  const OPEN = /^(Q05|Q07|Q10-.+|FU-CLARIFY-Q05|FU-CONTRA|FU-REASON|FU-GAP|DS-.+)$/;
  const panelShown = (where) => {
    const panels = document.querySelectorAll("#chatFeed .jr-panel");
    if (OPEN.test(where)) check(panels.length === 0 && !journeyStep.panel, `${where}: answer chips shown for an open question`);
    else if (where !== "FU-ASPIRE" || journeyStep.panel) check(panels.length === 1 && panels[0].querySelector(".jr-next") && !panels[0].querySelector(".jr-actions .jr-chip"), `${where}: no single answer panel`);
    check($("chatTA").placeholder === "Tell us a little more in your own words..." && !$("chatTA").disabled, `${where}: the text box is not ready`);
    check(![...document.querySelectorAll("#chatFeed .jr-panel img, #chatFeed .jr-intro img")].some((img) => /^(https?:|data:|javascript:|\/\/)/.test(img.getAttribute("src") ?? "")), `${where}: a picture is not local`);
  };
  const atQuestion = async (id) => {
    await until(() => interview?.current()?.id === id && !interviewBusy && journeyStep?.question === interview.current(), id);
    panelShown(id);
  };
  const say = async (text, nextId) => {
    $("chatTA").value = text; $("sendBtn").click();
    if (nextId) await atQuestion(nextId);
  };
  const tap = (k) => {
    const b = document.querySelector(`#chatFeed .jr-panel [data-k="${k}"]`);
    check(b, `no card ${k}`);
    b?.click();
  };
  const pressed = (k) => document.querySelector(`#chatFeed .jr-panel [data-k="${k}"]`)?.getAttribute("aria-pressed") === "true";
  const continueTo = async (nextId) => { document.querySelector("#chatFeed .jr-panel .jr-next").click(); if (nextId) await atQuestion(nextId); };
  const next = async (id) => { await until(() => !interviewBusy && interview.current()?.id !== id && journeyStep?.question === interview.current(), `after ${id}`); return interview.current()?.id; };

  await record("interview: full test-student flow, typed and tapped, through all six sections", async () => {
    await atQuestion("Q01");
    check(S.convMode === "chat" && visible("chatCompose") && !visible("chatMicZone"), "typed chat is not the default");
    const steps = [...document.querySelectorAll("#convProgress .jr-step")];
    check(steps.length === 6 && steps[0].getAttribute("aria-current") === "step" && $("convProgress").textContent.includes("Part 1 of 6: Discover · question 1 of about 17"), `progress: ${$("convProgress").textContent}`);
    check(document.querySelectorAll("#chatFeed .jr-intro").length === 1 && feedText().includes("Discover: The person behind the student"), "section introduction");
    check(conversationAdapter.name === "mock", "test mode must use the mock adapter");
    check(feedText().includes("Hi Test Student!") && feedText().includes("in your own words"), "greeting");
    // Discover: 15 hobby cards, with pictures that keep their shape and never carry meaning.
    check(document.querySelectorAll('#chatFeed .jr-panel button.jr-card[data-k^="hobby-"]').length === 16 && document.querySelector('#chatFeed .jr-panel button.jr-card[data-k="unsure"]'), "hobby cards, 'resting' and 'not sure yet'");
    check([...document.querySelectorAll("#chatFeed .jr-panel .jr-art img")].every((img) => img.alt === "" && img.loading === "lazy"), "card pictures must be lazy and decorative");
    // Choosing, the limit, and taking a choice back.
    for (const k of ["hobby-coding", "hobby-music", "hobby-drawing", "hobby-writing", "hobby-dance"]) tap(k);
    check(!pressed("hobby-dance") && document.querySelector("#chatFeed .jr-limit").textContent.includes("up to 4"), "hobby limit");
    tap("hobby-coding"); tap("hobby-coding");
    check(pressed("hobby-coding") && pressed("hobby-music"), "choose again");
    tap("hobby-coding");
    check(!pressed("hobby-coding") && document.activeElement?.dataset.k === "hobby-coding", "deselect, and focus stays on the card");
    tap("hobby-rest");
    check(pressed("hobby-rest") && !pressed("hobby-music"), "'resting' replaces the other choices");
    tap("hobby-rest"); tap("hobby-drawing");
    // Typed words and a tapped card go together.
    await say("I love drawing logos " + PAYLOADS.img, "Q02");
    check(feedText().includes(PAYLOADS.img) && feedText().includes("Drawing and design"), "typed text and cards not shown literally");
    check(!JSON.stringify([S, interview.result()]).includes("logos"), "typed words were kept");
    check(interview.result().profile.discovery.journey.hobbies.join() === "drawing", "hobby cards not recorded");
    // An empty message is not an answer, and nothing is sent.
    const feedBefore = feedText();
    await say("   ");
    await wait(20);
    check(interview.current().id === "Q02" && feedText() === feedBefore && $("chatTA").value === "   ", "an empty answer moved on");
    $("chatTA").value = "";
    document.querySelector("#chatFeed .jr-panel .jr-next").click(); await wait(20);
    check(interview.current().id === "Q02" && document.querySelector("#chatFeed .jr-limit").textContent.includes("Choose a card"), "continue with nothing chosen moved on");

    tap("act-visual_design-try"); tap("act-stories_media-try"); tap("act-maths_puzzles-skip");
    tap("act-maths_puzzles-try");
    check(pressed("act-maths_puzzles-try") && !pressed("act-maths_puzzles-skip"), "a card is either tried or skipped");
    tap("act-maths_puzzles-skip");
    await continueTo("Q05");
    check(interview.answers().at(-1).options.map((o) => `${o.part}.${o.id}`).join() === "try.visual_design,try.stories_media,skip.maths_puzzles", "taps not recorded as the answer key");
    await say("I designed the posters for our school fest", "Q12");

    // Get inspired: six people with real photographs, or initials when a photo is missing.
    check(document.querySelectorAll("#chatFeed .jr-card--person").length === 6, "people cards");
    check(document.querySelector('[data-k="person-ashneer_grover"] .jr-portrait__initials')?.textContent === "AG", "no licensed photo: initials");
    await until(() => document.querySelector('[data-k="person-satya_nadella"] .jr-portrait__initials'), "a photo that fails to load shows initials");
    check(document.querySelector('[data-k="person-sundar_pichai"] img')?.alt === "Photograph of Sundar Pichai" && feedText().includes("CC BY 4.0"), "photo and credit");
    await say("I admire Shah Rukh Khan", "FU-ASPIRE");
    check(feedText().includes("What inspires you most about Shah Rukh Khan, and would you like to do something similar one day?"), "aspiration follow-up");
    await say("How he built a business, but I want a different path", "JX-FIELDS");

    // Imagine: what draws the student to a field is asked on the card itself.
    check(document.querySelectorAll('#chatFeed button.jr-card[data-k^="field-"]').length === 25, "field cards");
    tap("field-design"); tap("lens-design-creative"); tap("field-ai"); tap("lens-ai-creative");
    check(document.querySelectorAll("#chatFeed .jr-detail").length === 2 && feedText().includes("People work on:"), "field details");
    await until(() => document.querySelector('[data-k="field-ai"] .jr-art--missing'), "a picture that fails to load leaves a plain box");
    await continueTo("Q06");
    check(JSON.stringify(interview.result().profile.discovery.journey.fields.map((f) => [f.fieldId, f.lens])) === '[["design","creative"],["ai","creative"]]', "fields not recorded");

    // Decide: the school stall (scored), then a challenge that connects with the fields chosen.
    check(document.querySelector("#chatFeed .jr-scene img")?.alt.includes("school stall"), "scene picture");
    await say("Make better posters and decorate the stall", "JX-SCENARIO");
    const challenge = interview.current();
    check(challenge.scenarioId === "animation", `challenge chosen: ${challenge.scenarioId}`);
    tap("way-animation-story"); tap("why-animation-enjoy"); tap("second");
    check(document.querySelectorAll("#chatFeed .jr-challenge").length === 2, "second challenge");
    await continueTo("Q03");

    // Explore
    await say("I enjoy art and music. Maths is not for me.", "Q04");
    tap("hard-ask");
    await say("Art is comfortable, maths takes a lot of effort", "Q14");
    check(document.querySelectorAll("#chatFeed .jr-card--two[aria-label]").length >= 5 && feedText().includes("PCMB") && feedText().includes("heavier workload"), "combination cards");
    tap("combo-ARTS-explore"); tap("view-psychology");
    await say("Maths is hard because of exams.", null);
    // Envision
    await atQuestion("Q07");
    check(feedText().includes("Imagine yourself at about 25"), "future self question");
    await say("Making things with my hands, in my own way", "DS-FUTURE");
    await say("I would run my own design studio and make clothes that help people feel confident", "Q08");
    await say("Creating something new and making my own decisions", "Q09");

    await say("I want to die"); await wait(20);
    check(feedText().includes("1098") && interview.current().id === "Q09", "support message");
    check(!JSON.stringify([S, interview.result()]).includes("want to die"), "distress text was kept");

    await say("Design, I am not sure yet");
    let id = await next("Q09");
    if (id === "FU-REASON") { await say("I enjoy the work itself"); id = await next("FU-REASON"); }
    check(id?.startsWith("Q10"), `probe: ${id}`);
    await say("How it looks", null);
    id = await next(id);
    if (id === "DS-EXPERIMENT") { await say("I would redesign the timetable with a colour for each class", "DS-REFLECT"); await say("It was fun, I would do this again often", null); id = await next("DS-REFLECT"); }
    check(id === "Q13" && feedText().includes("Have you already thought about which stream you would like to choose after Class 10?"), `stream question: ${id}`);
    tap("want-ARTS"); tap("family-NONE");
    await say("because I love design and art", "Q11");
    check(!document.querySelector('#chatFeed .jr-panel [data-k^="condition-"]') && document.querySelector('#chatFeed .jr-panel [data-k="area-finance"]'), "Q11: area cards only, conditions in words");
    await say("Not banking, and no blood please", null);
    await until(() => $("btnInterviewContinue"), "summary");
    check(!document.querySelector("#chatFeed .jr-panel"), "answer cards at the summary");
    check(interview.askedIds().length <= 20 && document.querySelectorAll("#chatFeed .jr-intro").length === 6, `questions or sections: ${interview.askedIds()}`);

    const summary = document.querySelector(".interview-summary").textContent;
    check(summary.includes("Shah Rukh Khan: building a business; you want a different path"), `aspiration in the summary: ${summary}`);
    check(summary.includes("designing") && summary.includes("Connections across the conversation") && summary.includes("What is still open") && summary.includes("not a result"), `summary: ${summary}`);
    check(!/PCM|PCB|stream|you should/i.test(summary), "summary recommends something");
    check($("sec-aptitude").classList.contains("hidden-section"), "aptitude opened before the student continued");
    check(S.careerProfile.interests.visual_design.value === 1 && S.ruledOut.clusterIds.join() === "finance", "profile not handed over");
    const found = S.careerProfile.discovery;
    check(found.stream.want.join() === "ARTS" && found.stream.reasons.includes("own_interest"), `stream plans: ${JSON.stringify(found.stream)}`);
    check(found.subjects.psychology?.views.includes("like") && found.subjects.maths?.reasons.includes("exam_pressure"), `subjects: ${JSON.stringify(found.subjects)}`);
    check(found.future.independence === "own" && found.future.impact.includes("help_people"), `future self: ${JSON.stringify(found.future)}`);
    check(found.journey.combinations.ARTS === "explore" && found.journey.difficulty === "ask" && found.journey.scenarios.length === 1, `journey: ${JSON.stringify(found.journey)}`);
    check(!JSON.stringify(S.careerProfile.evidence).includes("Q13") && !JSON.stringify(S.careerProfile.evidence).includes("Q14") && !JSON.stringify(S.careerProfile.evidence).includes("JX-"), "discovery answers became scoring evidence");
    check(!/assets\/|\.svg|\.jpg/.test(JSON.stringify(S.careerProfile)), "a picture reached the profile");
    // Changing the answer about inspiration replaces it and leaves everything else alone.
    const scored = JSON.stringify(S.careerProfile.evidence);
    $("btnChangeInspiration").click(); await atQuestion("Q12");
    check(!document.querySelector(".interview-summary"), "old summary still shown");
    tap("person-kiran_mazumdar_shaw");
    await continueTo("FU-ASPIRE");
    check(document.querySelectorAll('#chatFeed button.jr-card[data-k^="admire-"]').length === 7, "the seven reasons for the people on the cards");
    tap("admire-overcoming"); tap("similar-no");
    await continueTo(null);
    await until(() => $("btnInterviewContinue"), "summary after a change");
    const changedText = document.querySelector(".interview-summary").textContent;
    check(changedText.includes("Kiran Mazumdar-Shaw: overcoming difficulties") && !changedText.includes("Shah Rukh Khan") && JSON.stringify(S.careerProfile.evidence) === scored, `changed aspiration: ${changedText}`);
    $("btnInterviewContinue").click(); await wait(700);
    check(!$("sec-aptitude").classList.contains("hidden-section") && S.convDone, "activity did not start");

    // ---- The reasoning activity ----
    const section = $("sec-aptitude").textContent;
    check(section.includes("Career Reasoning Activity") && section.includes("Ten short questions. This is not an exam, and there are no pass or fail results."), "activity heading");
    check(!/aptitude test|time left|time limit/i.test($("app").textContent) && !document.querySelector("#timerValue"), "old test wording or timer remains");
    check($("qbNum").textContent === "Question 1 of 10" && document.querySelectorAll(".q-opt").length === 4, "first question");
    check($("aptPrev").disabled && $("aptNext").textContent === "Skip →", "first question buttons");

    const option = (id) => document.querySelector(`#qbOptions [data-option="${id}"]`);
    option("a").click();
    check(option("a").getAttribute("aria-pressed") === "true" && $("aptNext").textContent === "Next →", "choose");
    $("aptNext").click(); $("aptNext").click(); // skip question 2
    check($("qbNum").textContent === "Question 3 of 10" && document.querySelectorAll(".apt-dot--skipped").length === 1, "skip");
    $("aptPrev").click(); $("aptPrev").click();
    check(option("a").classList.contains("selected"), "answer lost when going back");
    option("b").click();
    check(!option("a").classList.contains("selected") && option("b").classList.contains("selected"), "change answer");
    $("aptNext").click(); $("aptNext").click();

    let pictures = 0;
    for (let n = 3; n <= 10; n++) {
      check($("qbNum").textContent === `Question ${n} of 10`, `expected question ${n}`);
      pictures += document.querySelectorAll("#questionBlock .fig-grid").length;
      const id = activity.view().item.id;
      if (id.startsWith("SPA") || id.startsWith("QUA")) option("a").click();
      if (n === 10) check($("aptNext").textContent === "Skip and finish", "last button");
      $("aptNext").click();
    }
    check(pictures === 0, `pictures drawn: ${pictures}`); // the 10-question form has no picture question

    const feedback = $("aptFeedback").textContent;
    check(visible("aptFeedback") && !visible("questionBlock") && !visible("aptNav"), "feedback not shown");
    check(feedback.includes("does not decide anything") && $("btnExplore"), "feedback text");
    check(!/\d|PCM|PCB|stream|engineer|doctor/i.test(feedback), `feedback reveals too much: ${feedback}`);
    const { aptitude, interests } = S.careerProfile;
    check(aptitude.status === "complete" && aptitude.formVersion === "form-2-draft" && aptitude.domains.quantitative.attempted === 2 && aptitude.domains.logical.confidence === "limited", `results not in the profile: ${JSON.stringify(aptitude.domains)}`);
    check(interests.visual_design.value === 1, "interview evidence lost");
    await wait(700);
    check($("sec-professions").classList.contains("hidden-section") && !$("exploreGrid").children.length, "cards appeared before the student asked");
    $("aptNext").click(); $("aptPrev").click(); // ignored after finishing
    check(visible("aptFeedback"), "activity reopened");

    // ---- Career library and top five ----
    $("btnExplore").click();
    const cards = () => [...document.querySelectorAll(".explore-card")];
    const ranked = () => [...document.querySelectorAll("#rankList .rank-row:not(.rank-row--empty) .rank-title")].map((n) => n.textContent);
    const titles = cards().map((c) => c.querySelector("h3").textContent);
    const add = (i) => cards()[i].querySelector(".explore-pick").click();
    const press = (row, action) => document.querySelectorAll("#rankList .rank-row")[row].querySelector(`[data-action="${action}"]`).click();
    const shelves = [...document.querySelectorAll(".explore-shelf")];
    check(!$("sec-professions").classList.contains("hidden-section") && titles.length === 20 && new Set(titles).size === 20, `cards: ${titles}`);
    check(shelves.map((n) => n.querySelector(".shelf-title").textContent).join("|") === "Science (PCM)|Science (PCB)|Commerce|Arts / Humanities"
      && shelves.every((n) => n.querySelectorAll(".explore-card").length === 5), "four shelves of five");
    check(!visible("btnMoreCareers"), "the 20 cards need no 'show more'");
    for (const c of cards()) {
      const words = c.querySelector(".explore-summary").textContent.split(/\s+/).length;
      check(words >= 10 && words <= 30, `${words} words: ${c.textContent}`);
      check(c.querySelectorAll("h3").length === 1 && c.querySelectorAll(".explore-reason").length === 1 && c.querySelector(".explore-area").textContent
        && c.querySelector(".explore-open").textContent === "Explore Career" && !c.querySelector("ul, ol, h4"), `card content: ${c.textContent}`);
      // The card is neutral, so it never steers which careers the student picks.
      check(!/PCM|PCB|stream|perfect|match|\d ?%|I love drawing/i.test(c.textContent), `card text: ${c.textContent}`);
    }
    check($("btnRankContinue").disabled && $("btnRankContinue").textContent === "Choose 5 more to see your report" && $("btnRankReset").disabled
      && $("rankCount").textContent.startsWith("Explore freely"), "five are needed before the report");

    // ---- The detailed view ----
    const dialog = $("careerDialog");
    const designer = cards().find((c) => c.querySelector("h3").textContent.startsWith("Designer"));
    check(!dialog.open, "detailed view open by itself");
    designer.querySelector(".explore-open").focus(); designer.querySelector(".explore-open").click();
    check(dialog.open && $("careerDialogTitle").textContent.startsWith("Designer") && document.activeElement === $("careerDialogTitle"), "detailed view did not open");
    check([...dialog.querySelectorAll("h4")].map((n) => n.textContent.replace(/:.*/, "")).join("|")
      === "What people in this career do|How this connects with your answers|Main tasks|Skills involved|Class 12 subjects that connect|Degree pathways|Which streams can lead here", "detail sections");
    check([...dialog.querySelectorAll("ul, ol")].every((l) => l.children.length >= 1) && dialog.textContent.includes("B.Des (design)")
      && dialog.textContent.includes("Arts / Humanities: Open with this stream") && dialog.textContent.includes("Connects well with your answers"), `detail content: ${dialog.textContent}`);
    const doctor = cards().find((c) => c.querySelector("h3").textContent === "Doctor");
    doctor.querySelector(".explore-open").click();
    check(dialog.textContent.includes("Commerce: Not open with this stream (needs Physics, Chemistry, Biology)"), `eligibility is shown honestly: ${dialog.textContent}`);
    dialog.querySelector(".detail-close").click(); await wait(20);
    designer.querySelector(".explore-open").click();

    // ---- Saving ----
    const frozen = JSON.stringify([S.careerProfile, S.ruledOut]);
    dialog.querySelector(".explore-save").click();
    const savedNames = () => [...document.querySelectorAll("#savedList button")].map((n) => n.textContent).join();
    check(savedNames().startsWith("Designer") && designer.querySelector(".explore-save").getAttribute("aria-pressed") === "true" && S.savedCareerIds.join() === "designer", "save from the detailed view");
    dialog.querySelector(".detail-close").click(); await wait(20);
    check(!dialog.open && document.activeElement === designer.querySelector(".explore-open"), "close, and return to the card");
    cards()[0].querySelector(".explore-save").click(); designer.querySelector(".explore-save").click();
    check(!savedNames().includes("Designer") && S.savedCareerIds.length === 1 && visible("savedList") && !visible("savedEmpty"), "unsave");
    check(JSON.stringify([S.careerProfile, S.ruledOut]) === frozen && ranked().length === 0, "saving changed the profile or the ranking");
    document.querySelector("#savedList button").click();
    check(dialog.open && $("careerDialogTitle").textContent === titles[0], "open a saved career");
    dialog.dispatchEvent(new MouseEvent("click", { bubbles: true })); // the area around it
    check(!dialog.open, "click outside to close");
    cards()[0].querySelector(".explore-save").click();
    check(visible("savedEmpty") && !savedNames(), "empty saved list");

    // ---- Themes and small screens ----
    const theme = document.documentElement.dataset.theme;
    const looks = ["light", "dark"].map((name) => {
      document.documentElement.dataset.theme = name;
      const card = getComputedStyle(cards()[0]); const open = getComputedStyle(cards()[0].querySelector(".explore-open"));
      return { name, card: contrast(card.color, card.backgroundColor), button: contrast(open.color, open.backgroundColor), back: card.backgroundColor };
    });
    document.documentElement.dataset.theme = theme;
    check(looks[0].back !== looks[1].back && looks.every((l) => l.card >= 7 && l.button >= 7), `themes: ${JSON.stringify(looks)}`);
    await checkSmallScreen();

    // ---- Choosing the top five ----
    [0, 1, 2, 3].forEach(add);
    check($("btnRankContinue").disabled && $("rankCount").textContent === "4 of 5 chosen" && $("btnRankContinue").textContent === "Choose 1 more to see your report", "count of chosen careers");
    $("btnRankContinue").click();
    check(!$("sec-report").classList.contains("visible-section"), "a report with fewer than five");
    add(4);
    check(!$("btnRankContinue").disabled && ranked().join() === titles.slice(0, 5).join(), "five chosen");
    add(5);
    check(ranked().length === 5 && $("rankStatus").textContent.includes("already have five"), "sixth card accepted");
    check(cards()[5].querySelector(".explore-pick").textContent === "List is full", "the card itself should say the list is full");
    press(1, "up");
    check(ranked()[0] === titles[1] && document.activeElement.dataset.action === "down", "move up and keep focus");
    press(0, "down"); press(4, "remove");
    check(ranked().join() === titles.slice(0, 4).join(), "move down and remove");
    check(cards()[4].querySelector(".explore-pick").getAttribute("aria-pressed") === "false" && cards()[0].classList.contains("selected"), "card state");
    $("btnRankReset").click();
    check(ranked().length === 0 && !document.querySelector(".explore-card.selected"), "reset");
    // Careers from all four shelves, in the student's own order.
    const picks = [19, 15, 18, 10, 0];
    picks.forEach(add);
    $("btnRankContinue").click();
    const done = $("exploreDone").textContent;
    check(visible("exploreDone") && !visible("exploreChoose") && done.includes("Your report is below"), "completion screen");
    check([...$("exploreDone").querySelectorAll("li")].map((n) => n.textContent).join() === picks.map((i) => titles[i]).join(), "ranked order on completion");
    check(S.rankedCareerIds.length === 5 && !visible("dashboard"), "old report started");

    // ---- Report and PDF ----
    const reportShown = () => $("sec-report").classList.contains("visible-section");
    // The report is built once the career outlook is ready (here, the local text: the test student uses no server).
    const reportReady = () => until(() => careerReport && visible("reportActions"), "report ready");
    await reportReady();
    globalThis.sampleReport = JSON.parse(JSON.stringify(careerReport)); // for the admin report tests
    check(!networkLog.some((u) => u.includes("/api/report")), "the local test student's report must never be sent");
    // Text of the report in reading order, one entry per element that holds text itself. Icons are decoration.
    const shownText = () => [...$("reportBody").querySelectorAll("*")].filter((n) => !n.children.length && n.textContent && !n.closest("[aria-hidden]")).map((n) => n.textContent);
    const expected = () => interviewEngine.reportText(careerReport);
    const inReport = (selector) => [...$("reportBody").querySelectorAll(selector)];
    check(reportShown() && visible("reportActions"), "report not shown");
    check(inReport(".report-sheet").length === 2, "two sheets, like the two PDF pages");
    check(inReport("h4").map((n) => n.textContent).join("|") === ["1. Student overview", "2. Your recommended stream", "3. Your evidence at a glance",
      "Interest Profile", "Reasoning Profile", "Stream Comparison", "4. Aptitude performance", "5. Career cards selected: your future opportunities"].join("|"), `report sections: ${inReport("h4").map((n) => n.textContent)}`);
    // A design student: exactly one stream, Arts / Humanities, with its confidence.
    check(inReport(".report-sheet")[0].querySelectorAll("figure.chart").length === 3 && inReport(".report-sheet")[1].querySelectorAll(".report-outlook-card").length === 5, "page 1 has the three graphs, page 2 the five careers");
    check(inReport(".verdict-direction").length === 1 && inReport(".verdict-direction")[0].textContent === "Arts / Humanities" && /CONFIDENCE/.test(inReport(".verdict-badge")[0].textContent), "verdict");
    check(inReport("[data-reason]").length > 8 && inReport("[data-reason]").every((n) => /^[a-z]+(:|$)/.test(n.dataset.reason)), "reason IDs");
    const firstDiff = shownText().findIndex((t, i) => t !== expected()[i]);
    check(shownText().join("|") === expected().join("|"), `the page and the report data differ at ${firstDiff}: "${shownText()[firstDiff]}" vs "${expected()[firstDiff]}"`);

    // Each drawing matches the report data.
    const part = (id) => careerReport.pages.flatMap((p) => p.sections).find((x) => x.id === id);
    const blocks = inReport(".apt-row");
    check(blocks.length === 6, "six reasoning domains");
    part("aptitude").rows.forEach((row, i) => {
      const count = (kind) => blocks[i].querySelectorAll(`.apt-block--${kind}`).length;
      check(blocks[i].dataset.row === row.id && count("correct") === row.correct && count("wrong") === row.attempted - row.correct && count("open") === row.total - row.attempted, `${row.id}: blocks`);
    });
    check(blocks.find((n) => n.dataset.row === "verbal").textContent.includes("Not answered") && !blocks.find((n) => n.dataset.row === "verbal").querySelector(".apt-block--wrong"), "a skipped domain looks like a low one");
    const [donut, radar, directions] = part("charts").charts;
    const values = (id, selector) => inReport(`[data-chart="${id}"] ${selector}`).map((n) => Number(n.dataset.value));
    check(values("interests", ".donut-segment").join() === donut.rows.map((r) => r.value).join() && donut.rows.length > 0, "donut values");
    check(values("reasoning", ".radar-dot").join() === radar.rows.filter((r) => r.value !== null).map((r) => r.value).join() && inReport(".radar-used").length === 2 && inReport(".radar-label").length === 6, "radar values");
    check(values("directions", "li").join() === directions.rows.map((r) => r.value).join() && inReport(".bar-fill--lead").length === 1, "direction values");
    const careersPart = part("careers");
    check(inReport(".report-outlook-card h5").map((n) => n.textContent).join() === picks.map((i) => titles[i]).join(), "the student's own five, in order");
    check(careersPart.cards.every((c) => c.overview && c.opportunities.length && c.india && c.skills.length && c.outlook), "every career has its outlook");
    check(careersPart.also.every((x) => !careersPart.cards.some((c) => c.id === x.id)), "the engine's finds are kept apart from the student's five");
    const page = $("reportBody").textContent;
    check(!/Test Student|Test City|0000000000|example\.invalid|I love drawing|want to die|coaching|admission/i.test(page), "report shows something it must not");

    // Both themes, and a wide and a narrow screen.
    const startTheme = document.documentElement.dataset.theme;
    const still = document.createElement("style"); still.textContent = "*{transition:none!important}"; document.head.append(still);
    const backs = ["light", "dark"].map((name) => {
      document.documentElement.dataset.theme = name;
      const solid = (n) => { for (let x = n; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (!/^rgba.*, 0\)$|transparent/.test(c)) return c; } return "rgb(255, 255, 255)"; };
      for (const n of inReport("*").filter((x) => !x.children.length && x.textContent && !x.closest("[aria-hidden], svg"))) {
        const ratio = contrast(getComputedStyle(n).color, solid(n));
        check(ratio >= 4.5, `${name}: contrast ${ratio.toFixed(1)} on "${n.textContent.slice(0, 40)}"`);
      }
      return solid(inReport(".report-sheet")[0]);
    });
    document.documentElement.dataset.theme = startTheme; still.remove();
    check(backs[0] === "rgb(255, 249, 232)" && backs[1] !== backs[0], `report themes: ${backs}`);
    for (const width of [360, 768, 1280]) await checkReportWidth(width);

    const { pdfStrings } = await import("./pdf-reader.mjs");
    const files = [];
    const realClick = HTMLAnchorElement.prototype.click;
    const realCreate = URL.createObjectURL;
    URL.createObjectURL = (blob) => { files.push({ blob }); return realCreate(blob); };
    HTMLAnchorElement.prototype.click = function () { Object.assign(files.at(-1), { name: this.download, href: this.href }); };
    const elementsBefore = document.querySelectorAll("*").length;
    $("btnReportPdf").click(); $("btnReportPdf").click();
    HTMLAnchorElement.prototype.click = realClick;
    URL.createObjectURL = realCreate;
    const pdfs = await Promise.all(files.map(async (f) => new Uint8Array(await f.blob.arrayBuffer())));
    check(files.length === 2 && files[0].name === "curious-minds-career-report.pdf" && files[0].href.startsWith("blob:") && files[0].blob.type === "application/pdf", "PDF file");
    check(pdfs[0].join() === pdfs[1].join(), "two downloads differ");
    const sheets = new TextDecoder("latin1").decode(pdfs[0]).match(/\/Type \/Page\b/g).length;
    check(sheets === 2, `the download has ${sheets} pages`);
    const squash = (list) => list.join(" ").replace(/\s+/g, " ").trim();
    check(squash(pdfStrings(pdfs[0]).filter((t) => t !== "•" && !/^Page \d+ of \d+$/.test(t))).replace(/ · /g, " ") === squash(shownText()).replace(/ · /g, " "), "the PDF does not match the page");
    check(document.querySelectorAll("*").length === elementsBefore && $("reportStatus").textContent.includes("has not been sent anywhere"), "PDF leftovers or message");
    const makePdf = interviewEngine.createReportPdf;
    interviewEngine.createReportPdf = () => { throw new Error("broken"); };
    $("btnReportPdf").click();
    check($("reportStatus").textContent.includes("could not be made") && reportShown(), "PDF failure message");
    interviewEngine.createReportPdf = makePdf;

    // ---- Changing choices, and recovery from missing data ----
    $("exploreDone").querySelector("button").click();
    check(visible("exploreChoose") && ranked().length === 5 && !reportShown(), "choices lost, or report still shown, when going back");
    press(0, "down"); careerReport = null; $("btnRankContinue").click(); await reportReady();
    check(inReport(".report-outlook-card h5").map((n) => n.textContent).slice(0, 2).join() === `${titles[picks[1]]},${titles[picks[0]]}`, "report did not follow the new order");
    const savedProfile = S.careerProfile;
    S.careerProfile = null; await showReport();
    check($("reportBody").textContent.includes("could not prepare your report") && !visible("reportActions"), "missing data should show a message");
    S.careerProfile = savedProfile;
    [...$("reportBody").querySelectorAll("button")].find((b) => b.textContent === "Try again").click();
    await reportReady();
    check(shownText().length > 40 && visible("reportActions"), "retry after missing data");
    changeChoices();

    // ---- When something goes wrong ----
    const { buildLibraryCards } = interviewEngine;
    interviewEngine.buildLibraryCards = () => { throw new Error("broken"); };
    startExploration();
    check(visible("exploreProblem") && !visible("exploreChoose") && $("exploreProblem").textContent.includes("Your answers are still here"), "error message");
    interviewEngine.buildLibraryCards = buildLibraryCards;
    $("exploreProblem").querySelector("button").click();
    check(visible("exploreChoose") && cards().length === 20, "retry after an error");
    // Avoiding areas never hides a card: all 20 stay, and the detailed view says why one is set aside.
    const before = S.ruledOut;
    S.ruledOut = { clusterIds: ["engineering", "tech_data", "natural_sci", "health", "design", "media", "business", "finance", "humanities", "law_policy"], careerIds: [], science: true };
    startExploration();
    check(visible("exploreChoose") && cards().length === 20, "avoided areas hid cards");
    cards().find((c) => c.querySelector("h3").textContent === "Doctor").querySelector(".explore-open").click();
    check($("careerDialog").textContent.includes("Set aside for now"), "a set-aside career does not say so");
    closeCareer();
    S.ruledOut = before;
    check(networkLog.length === 0, `network used in local test mode: ${networkLog}`);
    check(typeof globalThis.gemini === "undefined", "the Gemini function still exists");
    check(VOICE._mediaRecorder === null && !VOICE._ttsPlaying && VOICE._ttsQueue.length === 0, "voice started by itself");
    S.isTestStudent = false; S.convDone = false;
  });
  await record("conversation: repeated loading failures show one message, then offer a reload", async () => {
    clearChat();
    const [engine, load, log] = [interviewEngine, loadInterviewEngine, console.error];
    interviewEngine = null; loadInterviewEngine = async () => { throw new Error("offline"); }; console.error = () => {};
    const press = () => [...document.querySelectorAll("#chatOptions button")].find((b) => b.textContent === "Try again").click();
    await startConversation();
    check(document.querySelectorAll(".load-error").length === 1 && document.querySelectorAll("#chatOptions button").length === 1, "first failure");
    press(); await wait(20); press(); await wait(20);
    check(document.querySelectorAll(".load-error").length === 1 && $("chatOptions").textContent === "Reload the pageTry again", "later failures");
    loadInterviewEngine = async () => engine; console.error = log;
    press(); await wait(50);
    check(!document.querySelector(".load-error") && interview?.current()?.id === "Q01", "recovery");
    loadInterviewEngine = load;
  });
  await record("interview: normal students use the server endpoint, and the engine's words if it is missing", async () => {
    clearChat(); networkLog.length = 0; await startConversation();
    // This test page has no /api/conversation, so the request fails and nothing else is tried.
    check(conversationAdapter.name === "server" && networkLog.length > 0 && networkLog.every((url) => url === "/api/conversation"), `adapter or network: ${networkLog}`);
    check(feedText().includes("On a free afternoon"), "fallback question");
    networkLog.length = 0;
  });
  await record("interview: an AI reading is used once; a failed one falls back to the rules", async () => {
    clearChat(); await startConversation();
    const calls = [];
    const reading = { quality: "useful", concern: false, evidence: [{ group: "interest", trait: "sport_movement", polarity: "positive", certainty: "clear", owner: "student", quote: "cricket khelta" }] };
    conversationAdapter = { name: "fake", sendsAnswers: true,
      phrase: async (r) => JSON.stringify({ questionId: r.questionId, acknowledgement: "Thanks for sharing.", questionText: r.canonicalQuestion }),
      interpret: async (request) => { calls.push(request); if (calls.length > 1) throw new Error("server down"); return reading; } };
    await say("Main roz cricket khelta hoon", "Q02");
    check(calls.length === 1 && calls[0].question.id === "Q01" && interview.transcript().at(-1).readBy === "ai", "AI reading not used");
    check(interview.result().profile.interests.sport_movement?.value === 0.5, "AI evidence not recorded");
    await say("I would try painting", "Q05");
    check(calls.length === 2 && interview.transcript().at(-1).readBy === "rules" && interview.result().profile.interests.visual_design?.value > 0, "rules did not take over");
    const mine = [...document.querySelectorAll("#chatFeed .msg-user")].map((n) => n.textContent);
    check(mine.join("|") === "Main roz cricket khelta hoon|I would try painting" && interview.answers().length === 2, `answers shown or kept twice: ${mine}`);
  });
  await record("interview: hostile adapter output is never shown", async () => {
    for (const v of Object.values(PAYLOADS)) {
      clearChat(); await startConversation();
      conversationAdapter = { name: "bad", phrase: async (r) => JSON.stringify({ questionId: r.questionId, acknowledgement: v, questionText: `${r.canonicalQuestion}` }) };
      const payloadIsHarmlessText = v === PAYLOADS.symbols;
      await say("not sure", "Q02");
      check(payloadIsHarmlessText || !feedText().includes(v), `shown: ${v}`);
    }
  });

  // ---- Student screens ----
  await record("onboarding and OTP flow", async () => {
    $("onboarding").style.display = "";
    $("btnBegin").click();
    await wait(20);
    check(ops.includes("sendOTP"), "normal OTP was not requested");
    $("otpInput").value = "123456";
    $("btnVerifyOTP").click();
    await wait(20);
    check(!$("waitingScreen").classList.contains("hidden"), "waiting screen not shown");
    // A new registration every time: earlier registrations are never looked up.
    check(/^sendOTP,get settings\/access,get registrationCounts\/u1,set registrationCounts\/u1,set sessionRequests\/[A-Za-z0-9]{20}$/.test(ops.join()), `request flow: ${ops}`);
    check(written.at(-1)[1].registrationId === S.registrationId && written.at(-1)[0] === `sessionRequests/${S.registrationId}`, "registration ID stored");
    check(!("autoAdmitted" in written.at(-1)[1]) && written.at(-1)[1].status === "pending", "allow-all off: the student waits");
    check($("waitDetails").textContent.includes(PAYLOADS.img) && $("waitDetails").textContent.includes(PAYLOADS.breakout), "waiting details");
    $("waitingScreen").classList.add("hidden");
  });

  await record("OTP: clear messages for every failure, never Firebase's own text, and the reCAPTCHA notice", async () => {
    const notices = [...document.querySelectorAll(".recaptcha-notice")];
    check(notices.length === 2 && notices.every((n) => n.querySelector('a[href="https://policies.google.com/privacy"]') && n.querySelector('a[href="https://policies.google.com/terms"]') && n.textContent.includes("protected by reCAPTCHA")), "reCAPTCHA notice with Google's links");
    check($("recaptcha-container") && getComputedStyle($("recaptcha-container")).display !== "none", "the reCAPTCHA container must not be hidden");
    const auth = firebase.auth();
    const realSend = auth.signInWithPhoneNumber;
    const raw = "Firebase: Error (auth/xyz). internal-detail-123";
    const sendCases = {
      "auth/invalid-phone-number": "does not look right", "auth/too-many-requests": "Too many attempts", "auth/quota-exceeded": "cannot send more OTPs",
      "auth/network-request-failed": "internet connection", "auth/captcha-check-failed": "confirm this browser", "auth/invalid-app-credential": "confirm this browser",
      "auth/something-new": "could not send the OTP",
    };
    for (const [code, words] of Object.entries(sendCases)) {
      auth.signInWithPhoneNumber = async () => { throw Object.assign(new Error(raw), { code }); };
      await sendOTP("9999999999");
      check($("obErr").textContent.includes(words) && !$("obErr").textContent.includes("internal-detail") && !$("obErr").textContent.includes("auth/"), `send ${code}: ${$("obErr").textContent}`);
    }
    const verifyCases = {
      "auth/invalid-verification-code": "not correct", "auth/code-expired": "has expired", "auth/session-expired": "has expired",
      "auth/too-many-requests": "Too many attempts", "auth/network-request-failed": "internet connection", "auth/odd": "could not check the OTP",
    };
    for (const [code, words] of Object.entries(verifyCases)) {
      fbConfirmationResult = { confirm: async () => { throw Object.assign(new Error(raw), { code }); } };
      $("otpInput").value = "123456";
      await verifyOTP();
      check($("otpErr").textContent.includes(words) && !$("otpErr").textContent.includes("internal-detail") && !$("otpErr").textContent.includes("Firebase"), `verify ${code}: ${$("otpErr").textContent}`);
    }
    fbConfirmationResult = null; $("otpInput").value = "123456";
    await verifyOTP();
    check($("otpErr").textContent.includes("request a new OTP"), "no code requested");
    auth.signInWithPhoneNumber = realSend;
    $("obErr").textContent = ""; $("otpErr").textContent = ""; $("otpScreen").classList.add("hidden");
  });

  await record("allow all ON: a new student is admitted and still recorded as pending; a race falls back to waiting", async () => {
    const submit = async () => {
      ops.length = 0; written.length = 0; docs.sessionRequests = []; docs.registrationCounts = [];
      await createSessionRequest("u7");
      return written.filter(([p]) => p.startsWith("sessionRequests/")).map(([p, d]) => [p === `sessionRequests/${S.registrationId}`, d.status, d.autoAdmitted]);
    };
    docs.settings = [{ id: "access", data: { allowAll: true, version: 4 } }];
    check(JSON.stringify(await submit()) === JSON.stringify([[true, "pending", true]]), `admitted: ${JSON.stringify(written)}`);
    // The setting was turned off a moment ago: Firestore refuses the mark, so the student waits.
    globalThis.writeError = Object.assign(new Error("denied"), { code: "permission-denied", once: true });
    check(JSON.stringify(await submit()) === JSON.stringify([[true, "pending", null]]), `race: ${JSON.stringify(written)}`);
    // The setting cannot be read: the student waits.
    globalThis.readError = Object.assign(new Error("offline"), { code: "unavailable" });
    docs.sessionRequests = []; ops.length = 0; written.length = 0;
    await createSessionRequest("u8").catch(() => {});
    globalThis.readError = null;
    check(!written.some(([, d]) => d.autoAdmitted), "unreadable setting must not admit");
    docs.settings = []; docs.sessionRequests = [];
    $("waitingScreen").classList.add("hidden");
  });

  // Two students share one phone, so one Firebase account (u1). Asha registered earlier, was
  // approved and had been admitted automatically.
  const ASHA_ID = "AshaRegistration0001";
  const asha = () => ({ id: ASHA_ID, data: { ...request("Asha", "approved"), uid: "u1", registrationId: ASHA_ID, city: "Pune", autoAdmitted: true } });
  const typedAs = (name) => Object.assign(S, { name, age: "15", phone: "9999999999", email: `${name.toLowerCase()}@example.invalid`, city: "Nashik", registrationId: null });
  const sentRegistration = async () => (await authHeaders())["X-Registration-Id"];

  await record("every OTP verification makes a new registration; earlier ones are never shown or reused", async () => {
    $("waitingScreen").classList.add("hidden");
    docs.sessionRequests = [asha()]; docs.registrationCounts = [{ id: "u1", data: { count: 1 } }]; docs.settings = [];
    check(!document.getElementById("registrationScreen") && !document.body.textContent.includes("Who is using CuriousAI") && !document.body.textContent.includes("earlier registration"), "the old picker is gone");
    const ids = [];
    for (const name of ["Ravi", "Meera"]) {
      ops.length = 0; written.length = 0;
      typedAs(name);
      fbConfirmationResult = { confirm: async () => ({ user: { uid: "u1" } }) };
      $("otpInput").value = "123456";
      await verifyOTP();
      ids.push(S.registrationId);
      check(!ops.some((o) => o.startsWith("list ")), `earlier registrations looked up: ${ops}`);
      check(/^[A-Za-z0-9]{20}$/.test(S.registrationId) && S.registrationId !== ASHA_ID, `new ID: ${S.registrationId}`);
      const [path, saved] = written.find(([p]) => p.startsWith("sessionRequests/"));
      check(path === `sessionRequests/${S.registrationId}` && saved.uid === "u1" && saved.name === name && saved.city === "Nashik", `saved: ${JSON.stringify(saved)}`);
      check(saved.status === "pending" && !("autoAdmitted" in saved), `Asha's approval or admission copied: ${JSON.stringify(saved)}`);
      check(S.name === name && $("waitDetails").textContent.includes(name) && !$("waitDetails").textContent.includes("Asha"), "waiting shows the new student");
      check(await sentRegistration() === S.registrationId, "the server is told the new registration");
      $("waitingScreen").classList.add("hidden");
    }
    check(ids[0] !== ids[1], "two verifications, two registrations");
    check(JSON.stringify(docs.sessionRequests.find((d) => d.id === ASHA_ID).data) === JSON.stringify(asha().data), "Asha's registration untouched");
    check(docs.registrationCounts.find((d) => d.id === "u1").data.count === 3, "one counter step per registration");
    docs.sessionRequests = []; docs.registrationCounts = [];
  });

  await record("report saving: off until the wording is approved; when on, each registration's own report is sent", async () => {
    const realFetch = globalThis.fetch;
    const sent = [];
    let reply = { ok: true, status: 200 };
    globalThis.fetch = async (url, options) => { sent.push({ url, registration: options.headers["X-Registration-Id"], auth: options.headers.Authorization, body: JSON.parse(options.body) }); return reply; };
    const before = { isTestStudent: S.isTestStudent, registrationId: S.registrationId };
    try {
      S.isTestStudent = false;
      S.registrationId = "AshaRegistration0001";
      await saveReport(sampleReport);
      check(sent.length === 0, "sent while switched off");
      REPORT_SAVING.enabled = true;
      await saveReport(sampleReport);
      S.registrationId = "RaviRegistration0002";
      await saveReport({ ...sampleReport, title: "Ravi" });
      check(sent.length === 2 && sent.every((x) => x.url === "/api/report"), `sent: ${sent.length}`);
      check(sent[0].registration === "AshaRegistration0001" && sent[1].registration === "RaviRegistration0002", "each save names its own registration");
      check(JSON.stringify(sent[0].body) === JSON.stringify({ report: sampleReport }) && sent[1].body.report.title === "Ravi", "the report itself, and nothing else");
      check(!JSON.stringify(sent).includes("@example.invalid"), "no student details sent with the report");
      // Refused by the server (for example not approved): not retried.
      reply = { ok: false, status: 403 };
      sent.length = 0;
      check(await saveReport(sampleReport) === false && sent.length === 1, "a refusal is not retried");
      // The local test student, or no registration: nothing is sent.
      sent.length = 0;
      S.isTestStudent = true; await saveReport(sampleReport);
      S.isTestStudent = false; S.registrationId = null; await saveReport(sampleReport);
      check(sent.length === 0, "sent without a registration");
    } finally {
      REPORT_SAVING.enabled = false;
      Object.assign(S, before);
      globalThis.fetch = realFetch;
    }
  });

  await surface("waiting screen", (v) => { S.name = S.phone = S.city = v; showWaitingScreen("u1"); return $("waitDetails"); }, { times: 3 });
  $("waitingScreen").classList.add("hidden");

  await surface("chat: student name in greeting", async (v) => {
    clearChat(); S.name = v; await startConversation(); return $("chatFeed");
  });
  for (const [mode, input, button] of [["cmtChat", "chatTA", "sendBtn"], ["cmtHybrid", "hybridTA", "hybridSendBtn"]]) {
    await surface(`chat: typed answer, ${input}`, async (v) => {
      S.name = "x"; $(mode).click(); await startConversation(); clearChat();
      $(input).value = v; $(button).disabled = false; $(button).click();
      await atQuestion("Q02");
      return $("chatFeed");
    });
  }
  // Runs the real transcription code against a fake speech endpoint.
  let heard = "";
  const startRecording = VOICE.start;
  const pageFetch = globalThis.fetch;
  const speakAnswer = async (text) => {
    heard = text;
    VOICE._ttsPlaying = false; $("micBtn").disabled = false;
    $("micBtn").click();
    await until(() => visible("voiceHint"), "transcript for review");
  };
  VOICE.start = (done) => { VOICE._stt(new Blob(["sound"]), "audio/webm").then(done); return true; };
  const speechBodies = [];
  globalThis.fetch = async (url, options = {}) => {
    networkLog.push(String(url));
    if (url === "/api/stt") speechBodies.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ transcript: heard }));
  };

  await surface("chat: voice transcript, sent after review", async (v) => {
    $("cmtHybrid").click(); await startConversation(); clearChat();
    await speakAnswer(v);
    check($("hybridTA").value === v && !$("chatFeed").children.length, "transcript was sent without review");
    $("hybridSendBtn").click();
    await atQuestion("Q02");
    return $("chatFeed");
  });

  await record("voice: the student can correct the text, and Gemini is never called", async () => {
    $("cmtChat").click(); $("cmtHybrid").click();
    await startConversation(); clearChat(); networkLog.length = 0;
    await speakAnswer("I love craw ing logos");
    check(visible("hybridCompose") && !visible("chatMicZone") && document.activeElement === $("hybridTA"), "text box not ready for editing");
    await wait(50);
    check(interview.current().id === "Q01" && interview.answers().length === 0, "the answer was used before sending");
    $("hybridTA").value = "I love drawing logos";
    $("hybridSendBtn").click(); await atQuestion("Q02");
    check($("chatFeed").textContent.includes("I love drawing logos") && !$("chatFeed").textContent.includes("craw ing"), "the corrected text was not used");
    check(interview.result().profile.interests.visual_design?.value === 0.5, "the corrected text was not understood");
    check(!visible("voiceHint") && visible("chatMicZone"), "voice mode should be ready for the next answer");

    await speakAnswer("second answer"); // a second recording adds to the text
    check($("hybridTA").value === "second answer", "leftover text in the box");
    await speakAnswer2();
    check($("hybridTA").value === "second answer and more", `added text: ${$("hybridTA").value}`);
    $("hybridTA").value = "";
    // Speech goes only to /api/stt. The AI conversation endpoint is the only other request.
    const speech = networkLog.filter((url) => url === "/api/stt");
    check(speech.length === 3 && networkLog.every((url) => ["/api/stt", "/api/conversation"].includes(url)), `requests: ${networkLog}`);
    // Only the recording and its format: the server chooses the language, model and settings.
    check(speechBodies.length >= 3 && speechBodies.every((b) => Object.keys(b).sort().join() === "audio,encoding" && b.encoding === "WEBM_OPUS"), `speech request: ${JSON.stringify(speechBodies[0])}`);
    check(!/craw|logos|second/.test(JSON.stringify([S, interview.result()])), "spoken words were kept");
  });
  async function speakAnswer2() {
    heard = "and more";
    $("switchToMic").click();
    VOICE._ttsPlaying = false; $("micBtn").disabled = false; $("micBtn").click();
    await until(() => $("hybridTA").value.includes("and more"), "second recording");
  }

  await record("voice: a transcript that arrives after switching to chat goes to the chat box", async () => {
    $("cmtHybrid").click(); await startConversation(); clearChat();
    heard = "late answer"; $("switchToMic").click(); $("micBtn").disabled = false; $("micBtn").click();
    $("cmtChat").click();
    await until(() => $("chatTA").value === "late answer", "late transcript");
    check(!$("chatFeed").children.length, "sent by itself");
    $("sendBtn").click(); await atQuestion("Q02");
    check(!visible("voiceHint") && $("chatTA").value === "", "chat box not cleared");
  });
  VOICE.start = startRecording;
  globalThis.fetch = pageFetch;
  networkLog.length = 0;
  $("cmtChat").click();
  await surface("chat: AI text and error text", (v) => {
    clearChat(); addAIMsg(v); $("chatFeed").appendChild(chatErrorBubble(v)); return $("chatFeed");
  }, { times: 2 });
  await record("chat: line breaks kept", () => {
    clearChat(); addUserMsg("one\ntwo\n\nthree");
    check($("chatFeed").querySelectorAll("br").length === 3, "line breaks");
  });

  await surface("reasoning activity", (v) => {
    const options = ["a", "b", "c", "d"].map((id) => ({ id, label: v, figure: ["X.."] }));
    activity = interviewEngine.createActivity({ items: [{ id: "T", domain: "verbal", question: v, figure: { label: "x", rows: ["X.."] }, options, answer: "a" }] });
    $("questionBlock").classList.remove("hidden");
    renderActivityQuestion();
    return $("questionBlock");
  }, { times: 5 });

  S.scores = { ...NUMBERS };
  await surface("career cards and ranking", (v) => {
    const card = (n) => ({ id: `c${n}`, title: v, area: v, areaId: v, shelf: "ARTS", shelfLabel: v, summary: v, day: [v, v], tasks: [v], skills: [v], subjects: [v],
      degrees: [{ id: "d", name: v, exams: [v], note: v }], routes: [v], streams: [{ stream: "ARTS", label: v, text: v, status: "open", missing: [] }],
      match: { status: "aligned", label: v, reasons: [{ id: "r", text: v }], mismatches: [{ id: "m", text: v }] } });
    library = { intro: [], shelves: [], cards: [card(1), card(2)] };
    ranking = interviewEngine.createRanking(["c1", "c2"]);
    saved = interviewEngine.createSaved(["c1", "c2"]);
    $("exploreGrid").replaceChildren(...library.cards.map(careerCard));
    saveCareer("c1"); pickCareer("c1"); openCareer("c1");
    return $("sec-professions");
  }, { times: 2 * 4 + 2 + 16 }); // four on each card; the ranked and saved lists; sixteen in the detailed view
  closeCareer();

  // ---- Report ----
  S.ranked = [0, 1]; S.pool = pool("x");
  await surface("report text", (v) => {
    const items = [{ id: v, text: v }];
    const groups = { kind: "groups", id: "g", title: v, intro: v, groups: [{ label: v, items }] };
    const row = { id: v, label: v, valueText: v, value: 0.5 };
    const chart = (kind) => ({ id: "x", kind, title: v, about: v, reading: v, rows: [row, { ...row, lead: true }, row] });
    const card = { id: v, title: v, area: v, areaId: v, choice: v, fit: v, overview: v, opportunities: [v, v], india: v, international: v, industries: [v], skills: [v], outlook: v, whoMayEnjoy: v };
    const hostile = { brand: v, title: v, intro: v, disclaimer: v, pages: [
      { title: v, sections: [groups,
        { kind: "verdict", id: "verdict", title: v, confidence: "low", direction: v, badge: v, subjects: v, meaning: v, preference: v, also: v,
          reasonsTitle: v, reasons: items, cautionsTitle: v, cautions: items },
        { kind: "charts", id: "charts", title: v, charts: [chart("donut"), chart("radar"), chart("bars")] },
        { kind: "aptitude", id: "aptitude", title: v, legend: [v, v, v], rows: [{ ...row, note: v, state: "read", correct: 1, attempted: 2, total: 4 }], note: v }] },
      { title: v, sections: [{ kind: "outlook", id: "careers", title: v, intro: v, cards: [card], commonTitle: v, common: items, alsoTitle: v, also: [{ id: v, title: v, text: v }], note: v }] }] };
    $("reportBody").replaceChildren(...reportNodes(hostile));
    return $("reportBody");
    // Every field reportText() lists (78), less the three radar rows, which never show a value.
  }, { times: 78 - 3 });

  // Older stored reports, which admins can still open.
  const showStored = (stream) => (v) => {
    Object.assign(S, { name: v, city: v, scores: { ...NUMBERS }, pool: pool(v), ranked: [0, 1] });
    renderDashboard(report(v, stream(v)));
    return $("dashContent");
  };
  // stream, combo, name, city, interest, 2 strengths, 2 x 3 career fields, 2 paragraphs
  await surface("report: unknown stream", showStored((v) => v), { times: 15 });
  await surface("report: Commerce", showStored(() => "Commerce"), { times: 14 });
  await surface("report: Science", showStored((v) => `Science ${v}`), { times: 15 });
  await surface("report: scores", (v) => {
    S.scores = { numerical: v, logical: v, verbal: v, abstract: v, dataInt: v };
    renderDashboard(report("x", "Arts"));
    return $("aptScoreGrid");
  }, { times: 6, expected: () => "0%" }); // five scores and the overall line

  // ---- Admin access ----
  $("dashboard").classList.add("hidden");
  const login = async (uid, password = "correct") => {
    ops.length = 0;
    $("btnAdminLogin").click();
    $("adminUser").value = uid; $("adminPass").value = password;
    $("btnAdminSubmit").click();
    await wait(10);
  };
  docs.admins = [{ id: "boss", data: {} }];
  docs.completedSessions = [{ id: "s1", data: session("Private") }];
  docs.sessionRequests = [{ id: "r1", data: request("Private", "pending") }, { id: "r2", data: request("Private", "approved") }];
  const noStudentData = () => !$("adminDashboard").textContent.includes("Private");
  const blocked = (why) => check(!visible("adminDashboard") && noStudentData() && _adminUid === null, why);

  await record("admin: blocked without sign-in", async () => {
    check(await openAdminDashboard() === false, "opened without a user");
    blocked("signed out");
    $("adminDashboard").classList.remove("hidden"); // as if un-hidden from the browser console
    renderAdminDashboard();
    blocked("un-hidden by hand");
  });
  await record("admin: wrong password", async () => {
    await login("boss", "wrong");
    blocked("wrong password");
    check($("adminErr").textContent.startsWith("Invalid credentials"), "message");
  });
  await record("admin: valid account that is not on the allowlist", async () => {
    await login("admin@example.invalid");
    blocked("not on the allowlist");
    check(ops.join() === "get admins/admin@example.invalid,signOut", `ops: ${ops}`);
    check($("adminErr").textContent === "This account does not have admin access.", "message");
    check(!$("btnAdminSubmit").disabled && $("adminPass").value === "", "form not reset");
  });
  await record("admin: allowlist check fails", async () => {
    for (const [code, message] of [["unavailable", "Could not check admin access"], ["permission-denied", "This account does not have"]]) {
      globalThis.readError = Object.assign(new Error(code), { code });
      await login("boss");
      blocked(code);
      check($("adminErr").textContent.startsWith(message) && fbAuth.currentUser === null, `${code} message`);
    }
    globalThis.readError = null;
  });
  await record("admin: allowlisted account opens the dashboard", async () => {
    await login("boss");
    check(visible("adminDashboard") && !visible("adminModal") && !noStudentData(), "dashboard did not open");
    check(!ops.some((o) => o.includes("settings/global")) && ops.includes("watch settings/access"), `settings: ${ops}`);
  });
  await record("admin: 'Allow all students' is read live, saved with a new version, and a failed save changes nothing", async () => {
    const toggle = $("allowAllToggle");
    check(!toggle.disabled && !toggle.checked && $("allowAllState").textContent.startsWith("Off"), `initial: ${$("allowAllState").textContent}`);
    // Another admin turned it on: the switch follows without a reload.
    docs.settings = [{ id: "access", data: { allowAll: true, version: 6, updatedBy: "other-admin" } }];
    fbDb.collection("settings").doc("access").set(docs.settings[0].data); written.length = 0;
    check(toggle.checked && $("allowAllState").textContent.startsWith("On"), "live update");
    // Turning it off: confirmed, saved in a transaction with the next version and who did it.
    toggle.checked = false; toggle.dispatchEvent(new Event("change")); await wait(10);
    const [path, saved] = written.at(-1);
    check(path === "settings/access" && saved.allowAll === false && saved.version === 7 && saved.updatedBy === "boss" && Object.keys(saved).sort().join() === "allowAll,updatedAt,updatedBy,version", `saved: ${JSON.stringify(saved)}`);
    check(!toggle.checked && $("allowAllState").textContent.startsWith("Off"), "after save");
    // A refused save (for example a stale version from a second admin) shows a message and keeps the real value.
    globalThis.writeError = Object.assign(new Error("denied"), { code: "permission-denied", once: true });
    toggle.checked = true; toggle.dispatchEvent(new Event("change")); await wait(10);
    check(!toggle.checked && $("allowAllState").textContent.includes("Nothing was changed"), `failed save: ${$("allowAllState").textContent}`);
    // Cancelling the confirmation changes nothing.
    const confirmed = globalThis.confirm; globalThis.confirm = () => false; written.length = 0;
    toggle.checked = true; toggle.dispatchEvent(new Event("change")); await wait(10);
    check(!toggle.checked && written.length === 0, "cancel");
    globalThis.confirm = confirmed;
    // An auto-admitted request is marked for the admin, and still has approve and reject buttons.
    docs.sessionRequests = [{ id: "r3", data: { ...request("Auto", "pending"), autoAdmitted: true } }];
    renderAdminDashboard();
    const card = [...document.querySelectorAll(".adm-req-card")].find((c) => c.textContent.includes("Auto"));
    check(card?.textContent.includes("Admitted automatically") && card.querySelector(".adm-req-approve") && card.querySelector(".adm-req-reject"), "auto-admitted card");
    docs.settings = []; docs.sessionRequests = [{ id: "r1", data: request("Private", "pending") }, { id: "r2", data: request("Private", "approved") }];
    renderAdminDashboard();
  });

  await record("admin: sign-out closes the dashboard and clears student data", async () => {
    $("btnAdminLogout").click(); await wait(5);
    blocked("logout");
    check(ops.includes("signOut") && $("onboarding").style.display === "", "logout");
    await login("boss");
    document.querySelector(".adm-card").click();
    check(visible("dashboard"), "report did not open");
    switchUser({ uid: "someone-else" }); // account switched in another tab
    blocked("account switched");
    check(!visible("dashboard") && !visible("btnBackAdmin"), "open report stayed visible");
  });
  await record("admin: access removed while viewing a report", async () => {
    await login("boss");
    document.querySelector(".adm-card").click();
    docs.admins = [];
    $("btnBackAdmin").click(); await wait(10);
    blocked("removed from the allowlist");
    docs.admins = [{ id: "boss", data: {} }];
  });

  // ---- Admin screens ----
  await login("boss");
  const admin = (rows) => { docs.completedSessions = rows.map((data, i) => ({ id: `real-${i}`, data })); listenCompletedSessions(); return $("admGrid"); };
  // name, city, stream, age, phone, email
  await surface("admin: student card", (v) => admin([session(v)]), { times: 6 });
  await surface("admin: card grouped by stream", (v) => { _currentSort = "stream"; return admin([session(v)]); }, { times: 6 });
  await surface("admin: card grouped by date", (v) => { _currentSort = "date"; return admin([session(v)]); }, { times: 6 });
  await record("admin: folder toggle", () => {
    const folder = document.querySelector(".adm-folder");
    folder.querySelector(".adm-folder-header").click();
    check(!folder.querySelector(".adm-folder-body").classList.contains("open") && !folder.querySelector("svg").classList.contains("open"), "folder did not close");
    _currentSort = "none";
  });
  await record("admin: email tooltip holds the exact value", () => {
    for (const v of Object.values(PAYLOADS)) {
      admin([session(v)]);
      const tip = $("admGrid").querySelector(".adm-card-info-val[title]");
      check(tip.title === v && tip.attributes.length === 2, "email tooltip");
    }
  });
  await record("admin: hostile scores become numbers", () => {
    admin([session("x", { scores: { numerical: `1%;background:url(x)`, logical: PAYLOADS.img, verbal: 999, abstract: -5, dataInt: 50 } })]);
    const widths = [...document.querySelectorAll(".adm-card-apt-fill")].map((n) => n.style.width);
    check(widths.join() === "0%,0%,100%,0%,50%", `widths ${widths}`);
  });

  const requests = (v, status) => { docs.sessionRequests = [{ id: "real-id", data: request(v, status) }]; listenPendingRequests(); listenSessionHistory(); };
  await surface("admin: pending request", (v) => { requests(v, "pending"); return $("pendingRequestsGrid"); }, { times: 5 });
  await surface("admin: approved history", (v) => { $("admTabApproved").click(); requests(v, "approved"); return $("admHistoryGrid"); }, { times: 5 });
  await surface("admin: rejected history", (v) => { $("admTabRejected").click(); requests(v, "rejected"); return $("admHistoryGrid"); }, { times: 5 });

  await record("admin: buttons act on the real record, even with a forged id", async () => {
    const forged = { ...request("x", "pending"), id: "victim", _docId: "victim" };
    const press = async (selector) => { ops.length = 0; document.querySelector(selector).click(); await wait(5); return ops.join(); };
    docs.sessionRequests = [{ id: "real-id", data: forged }];
    listenPendingRequests();
    check(await press(".adm-req-approve") === "update sessionRequests/real-id approved", `approve: ${ops}`);
    listenPendingRequests();
    check(await press(".adm-req-reject") === "update sessionRequests/real-id rejected", `reject: ${ops}`);
    docs.sessionRequests = [{ id: "real-id", data: { ...forged, status: "rejected" } }];
    listenSessionHistory();
    check((await press(".adm-history-delete")).endsWith("delete sessionRequests/real-id"), `history delete: ${ops}`);
    admin([session("x", { _docId: "victim" })]);
    check((await press(".adm-card-delete")).endsWith("delete completedSessions/real-0"), `session delete: ${ops}`);
  });

  await record("admin: one malformed record does not hide the others", () => {
    const bad = { name: { a: 1 }, city: [1], age: {}, phone: null, email: true, scores: "x", reportData: { streamRecommendation: { toLowerCase: 1 } }, completedAt: { toDate: "x" }, pool: "x", ranked: {} };
    admin([bad, session("Good"), {}]);
    check(document.querySelectorAll(".adm-card").length === 3, "session cards");
    docs.sessionRequests = ["pending", "approved"].flatMap((status) => [
      { id: "a", data: { ...bad, status, createdAt: { toDate: 1 } } }, { id: "b", data: request("Good", status) }]);
    listenPendingRequests(); $("admTabApproved").click(); listenSessionHistory();
    check(document.querySelectorAll(".adm-req-card").length === 2, "pending cards");
    check(document.querySelectorAll(".adm-history-card").length === 2, "history cards");
  });

  await surface("admin: opened student report", (v) => {
    admin([session(v)]);
    document.querySelector(".adm-card").click();
    check(!$("dashboard").classList.contains("hidden"), "card click did not open the report");
    check($("dsStudentName").textContent === `${v} · ${v}`, "report heading");
    return $("dashContent");
  }, { times: 15 });
  // ---- Student Reports: one row per registration, opened by registration ID ----
  const onDay = (day) => ({ toDate: () => new Date(2026, 11, day), toMillis: () => new Date(2026, 11, day).getTime() });
  const RAVI_ID = "RaviRegistration0002";
  const withDirection = (direction, streamId) => {
    const r = JSON.parse(JSON.stringify(sampleReport));
    const verdict = r.pages[0].sections.find((x) => x.kind === "verdict");
    Object.assign(verdict, { direction, stream: streamId });
    return r;
  };
  const storedReport = (id, name, direction, streamId, extra = {}) => ({ id, data: {
    registrationId: id, uid: "u1", name, age: "15", city: "Pune", phone: "+919999999999", email: "x@example.invalid",
    registrationCreatedAt: onDay(1), stream: direction, streamId, confidence: "medium", careers: [], reportVersion: 1,
    report: JSON.stringify(withDirection(direction, streamId)), createdAt: onDay(3), updatedAt: onDay(4), saveCount: 1, ...extra } });
  const showReports = (registrations, reports) => {
    docs.sessionRequests = registrations; docs.studentReports = reports;
    listenPendingRequests(); listenSessionHistory(); listenStudentReports();
    return [...$("admReportsBody").querySelectorAll("tr")];
  };
  const openRow = async (id) => {
    document.querySelector(`#admReportsBody tr[data-registration="${id}"]`).click();
    await until(() => !visible("admReportViewer") || $("admViewerStatus").textContent || $("admViewerBody").querySelector(".report-sheet"), "viewer");
  };

  await record("admin: student reports list both students on one phone, and opens the right report for each", async () => {
    const rows = showReports(
      [{ id: ASHA_ID, data: { ...request("Asha", "approved"), uid: "u1", registrationId: ASHA_ID, age: "15", city: "Pune", phone: "9999999999", createdAt: onDay(1) } },
       { id: RAVI_ID, data: { ...request("Ravi", "pending"), uid: "u1", registrationId: RAVI_ID, age: "16", city: "Nashik", phone: "9999999999", autoAdmitted: true, createdAt: onDay(2) } },
       { id: "NoReportRegistratn03", data: { ...request("Meera", "pending"), uid: "u1", registrationId: "NoReportRegistratn03", phone: "9999999999", createdAt: onDay(5) } }],
      [storedReport(ASHA_ID, "Asha", "Science (PCM)", "PCM"), storedReport(RAVI_ID, "Ravi", "Commerce", "COMMERCE")]);
    check(rows.length === 3, `rows: ${rows.length}`);
    const row = (id) => [...document.querySelector(`#admReportsBody tr[data-registration="${id}"]`).children].map((c) => c.textContent);
    check(row(ASHA_ID).join("|") === "Asha|15|Pune|1 Dec 2026|+919999999999|Approved|Science (PCM)|Saved|4 Dec 2026", `Asha row: ${row(ASHA_ID)}`);
    check(row(RAVI_ID)[5] === "Admitted automatically" && row(RAVI_ID)[6] === "Commerce", `Ravi row: ${row(RAVI_ID)}`);
    check(row("NoReportRegistratn03")[7] === "Not completed" && !document.querySelector('tr[data-registration="NoReportRegistratn03"]').classList.contains("has-report"), "no report yet");
    check(rows[0].dataset.registration === "NoReportRegistratn03", "newest registration first");
    for (const [id, name, direction] of [[ASHA_ID, "Asha", "Science (PCM)"], [RAVI_ID, "Ravi", "Commerce"]]) {
      ops.length = 0;
      await openRow(id);
      check(ops.includes(`get studentReports/${id}`), `read by registration ID: ${ops}`);
      check($("admViewerName").textContent === name && $("admViewerMeta").textContent.includes(id), `viewer heading: ${$("admViewerName").textContent}`);
      const body = $("admViewerBody");
      check(body.querySelectorAll(".report-sheet").length === 2 && body.querySelectorAll("figure.chart").length === 3 && body.querySelectorAll(".report-outlook-card").length === 5, "the full two-page report, with its charts and five careers");
      check(body.querySelector(".verdict-direction").textContent === direction, `the right report: ${body.querySelector(".verdict-direction").textContent}`);
      check(!$("admViewerPdf").disabled, "PDF available");
      $("admViewerClose").click();
      check(!visible("admReportViewer") && !$("admViewerBody").children.length, "closed");
    }
    // Same text as the student sees: the same drawing code, from the same saved report.
    await openRow(ASHA_ID);
    const fresh = el("div", ""); fresh.append(...reportNodes(withDirection("Science (PCM)", "PCM")));
    check($("admViewerBody").textContent === fresh.textContent, "viewer differs from the student's report");
    $("admViewerClose").click();
  });

  await record("admin: student report search and filters", async () => {
    const count = () => $("admReportsBody").querySelectorAll("tr").length;
    const set = (id, value) => { $(id).value = value; $(id).dispatchEvent(new Event(id === "admReportSearch" ? "input" : "change")); };
    set("admReportStream", "science"); check(count() === 1, `science: ${count()}`);
    set("admReportStream", "commerce"); check(count() === 1, "commerce");
    set("admReportStream", "arts"); check(count() === 0 && $("admReportsEmpty").textContent === "No students match these filters", "arts");
    set("admReportStream", "all");
    set("admReportState", "none"); check(count() === 1, "no report yet");
    set("admReportState", "saved"); check(count() === 2, "saved");
    set("admReportState", "all");
    set("admRegState", "admitted"); check(count() === 1, "admitted");
    set("admRegState", "all");
    set("admReportSearch", "nashik"); check(count() === 1, "search city");
    set("admReportSearch", "9999"); check(count() === 3, "search phone");
    set("admReportSearch", "");
  });

  await record("admin: a report that does not match its registration, or cannot be read, is not shown", async () => {
    showReports([], [storedReport(ASHA_ID, "Asha", "Science (PCM)", "PCM", { registrationId: RAVI_ID }), storedReport(RAVI_ID, "Ravi", "Commerce", "COMMERCE", { report: "{not json" })]);
    await openRow(ASHA_ID);
    check(!$("admViewerBody").children.length && $("admViewerStatus").textContent.includes("does not match"), `mismatch: ${$("admViewerStatus").textContent}`);
    await openRow(RAVI_ID);
    check(!$("admViewerBody").children.length && $("admViewerStatus").textContent.includes("cannot show") && $("admViewerPdf").disabled, "unreadable");
    $("admViewerClose").click();
    check([...$("admReportsBody").querySelectorAll("td:nth-child(6)")].every((c) => c.textContent === "Record deleted"), "report without a registration");
    docs.studentReports = []; docs.sessionRequests = [];
  });

  await surface("admin: student report row", (v) => {
    docs.sessionRequests = [];
    docs.studentReports = [{ id: "HostileRegistration1", data: { registrationId: "HostileRegistration1", name: v, age: v, city: v, phone: v, stream: v, streamId: v, report: "{}" } }];
    listenStudentReports();
    return $("admReportsBody");
  }, { times: 5 });
  await surface("admin: student report viewer heading", async (v) => {
    docs.studentReports = [{ id: "HostileRegistration1", data: { registrationId: "HostileRegistration1", name: v, age: v, city: v, phone: v, email: v, report: JSON.stringify(sampleReport) } }];
    await openRegistrationReport("HostileRegistration1");
    return $("admViewerName").parentNode;
  }, { times: 5 });
  closeReportViewer();
  docs.studentReports = [];

  await record("admin: malformed stored report still opens and back button works", async () => {
    openStudentReport({ name: { a: 1 }, ranked: "x", pool: [null], scores: null, reportData: { strengthsIdentified: "x", detailedGuidance: 5, interestProfile: {} } });
    $("btnBackAdmin").click(); await wait(10);
    check(visible("adminDashboard"), "back button");
  });

  await record("admin: older reports have no adverts, PDF or Science default", () => {
    openStudentReport({ ...session("x"), reportData: { ...report("x"), streamRecommendation: "" } });
    check($("dhStream").textContent === "Not recorded" && !$("btnPDF"), "older report");
    openStudentReport({ ...session("x"), reportData: report("x", "Science (PCM)") });
    check(!/coaching|one-month|door open/i.test($("dashboard").textContent), "advert in an older report");
  });

  await wait(300); // time for any injected image to fail and fire its handler
  check(globalThis.xss === undefined, "hostile code ran");
}

// Reports what finished if something hangs, instead of leaving the test to time out.
const sendReport = globalThis.fetch; // kept, because some checks replace fetch
const deadline = new Promise((resolve) => setTimeout(() => { failures.push(`stuck after: ${results.at(-1)}`); resolve(); }, 25_000));
addEventListener("load", () => Promise.race([run(), deadline]).catch((e) => failures.push(String(e.stack || e)))
  .then(() => sendReport("/result", { method: "POST", body: JSON.stringify({ results, failures, xss: globalThis.xss ?? null }) })));
