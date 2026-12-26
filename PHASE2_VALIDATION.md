# Phase 2: validation, gap fixes and production readiness

Branch `feat/core-career-engine`, 2026-12-24. Nothing is committed, pushed or deployed. No production data was touched.

## 1. Tests: baseline and final

| Run | Tests | Pass | Fail | Cancelled | Skipped | To-do |
|---|---|---|---|---|---|---|
| Baseline (`npm test`, before any change) | 383 | 348 | 0 | 0 | 0 | 35 |
| Final (`npm test`) | 409 | 375 | 0 | 0 | 0 | 34 |
| Firestore rules (`tests/firestore`, local emulator) | 18 | 18 | 0 | 0 | 0 | 0 |
| Live Gemini (`scripts/validate-gemini.mjs`), after the fixes | 30 per run, 2 runs | 59 of 60 | 1 timeout, which falls back to the rules | | | |

**What changed in the counts:**
- **26 new tests:** `reading-gaps.test.mjs` (13) and `scenarios.test.mjs` (13).
- **One to-do fixed:** case F1, "Papa chahte hain main doctor banu, par mujhe design pasand hai", now reads correctly and is a normal test.
- **One existing test changed on purpose:** "maths is hard" in the liking question no longer counts as disliking maths (section 2). The same answer still counts as low confidence in the confidence question, and that case was added.

### The 34 remaining to-dos

All are known historical issues from `OPEN_CONVERSATION_VALIDATION.md`. None is new, none is blocked by credentials, and none was hidden or converted from a failure.

| Kind | Count | Status |
|---|---|---|
| Rules-only misreadings: S2, S3, S5, S6, I6, I7, I8, I13, B5, B7, C3, C4, C5, T1, M2, M5, F5, A1, X1, P3b | 20 | Known historical issue. The live Gemini reading handles the cases checked (for example confidence vs dislike, and a father's wish). The rules alone still misread them. |
| Distress check misses | 14 | Known historical safeguarding gap. It needs a qualified person's review of the word list and process. |

## 2. Bugs fixed

| Issue | Fix | Where |
|---|---|---|
| **Live Gemini calls all failed.** The request deadline (5.5 s and 9 s) is below Gemini's 10 s minimum. The fake client in the tests accepted it. | No deadline is sent. Our own timer still cancels slow calls. | `lib/conversation-server.mjs` |
| **Gemini replies too slow.** They took 10 s, so most timed out. | New `GEMINI_THINKING` setting, default `low`: replies now take 2–5 s. `off` turns it off for models without the setting. | `lib/conversation-server.mjs`, `.env.example` |
| **Area reader missed fields of work.** It knew only job titles ("designer", "journalist"). | It now recognises "design", "designing", "journalism", "media", "films", "visual content", "technology" and similar. Everyday words ("news", "stories", "art") are not read as fields. | `public/engine/signals.mjs` |
| **"I don't want to be a doctor" in Q09 became curiosity about health.** | A negative mention never becomes curiosity. | `signals.mjs`, `interview.mjs` |
| **Only one profession kept** from "engineer or lawyer", and never more than two. | Every profession is kept, each separately, up to four. Each gets a rank: `only`, `first` or `alternative`. "Not an engineer, maybe a lawyer" keeps only the lawyer. | `public/engine/aspirations.mjs`, `interpretation.mjs`, server prompt |
| **Finding a subject hard counted as disliking it** in the liking question (Q03). | Difficulty now counts only as low confidence. Weights and formulas are unchanged, but the evidence from those answers changes. **Owner to note.** | `signals.mjs` |
| **Self-contradicting answers** ("I love drawing… actually I hate drawing") silently kept the first mention as a clear yes. | The reading becomes mixed and tentative, and the contradiction is asked about. | `signals.mjs`, `interview.mjs` |
| **Hinglish gaps:** "nahi leni", "chahti hoon", "accha lagta", "logon ki help", "maza nahi aaya", "decide nahi". | Added to the word lists. Also fixed: "logo*" matched "logon"; "pasand" made a profession out of a liking; "maza nahi" counted as enjoyed. | `signals.mjs`, `aspirations.mjs`, `discovery.mjs` |
| **Engineering but no Maths → PCB.** The student never mentioned Biology, but disliking Maths lowered the PCM fit. | Only streams that something the student said points to can be recommended (step 1b in `stream-decision.mjs`). This student now gets PCM at low confidence, with "Mathematics is not for you" stated. | `public/engine/stream-decision.mjs` |
| **Chosen careers tipped low-evidence decisions.** | Only picks that the student's answers support can influence the decision. Every pick is still checked for eligibility and warned about. | `stream-decision.mjs` |
| **"Not sure, maybe PCM" read as avoiding PCM.** | Phrases of doubt are removed before looking for a "no". A tentative choice is recorded as `leaning`. | `discovery.mjs`, `interview.mjs` |
| **Old reasons stayed after a change of plan.** | Reasons move into the change history with the old choice. A family pushing another stream is never the student's reason for their own choice. | `interview.mjs`, `discovery.mjs` |
| **Repeated questions:** a goal was asked about three times (FU-ASPIRE, DS-GOAL, then FU-REASON). | FU-REASON is skipped when the work was already explained. | `interview.mjs` |
| **Too long for unsure students:** they got a future follow-up and an experiment. | Neither is asked when the student was unsure for at least half the questions, or couldn't picture a future. No experiment after FU-GAP. The total is capped at 20 questions, and the cap is enforced for every follow-up. | `interview.mjs` |
| **Missed subject answers in Q14:** bare lists and "sounds good". | Read as liking. "Fine arts" is no longer read as "fine" (willing). | `discovery.mjs` |
| **Report problems:** an orphaned heading, a duplicated goal, the PCB route shown without its extra subject, an unclear chart reading, the closeness of streams said twice, a skipped question shown as "mostly the title", and "Depends on the university: needs Maths" read as a rule. | Each fixed. | `report.mjs`, `pdf.mjs`, `stream-decision.mjs` |

## 3. Gemini validation

**Live tests:**
- **Setup:** model `gemini-3.8-flash`, local server, synthetic answers only, run with `node scripts/validate-gemini.mjs`.
- **First run:** 1 of 30 as expected. The other 29 were refused, because of the request deadline bug.
- **After fixing the deadline:** 16 of 30, with 14 timeouts.
- **After `thinking: low`:** 30 of 30, then 29 of 30 on a repeat run. The one miss was a 9-second timeout, which fell back to the rules.

**What the live checks covered:**
- tasks, positive and negative;
- stream preference, with reasons, a family wish kept separately in English and Hinglish, Hindi uncertainty, a very short answer, and doubt that must not count as rejection;
- subject likes, difficulty and dislike, in English and Hinglish, and exams told apart from the subject itself;
- future self, in a long answer and a short one;
- several professions (two alternatives, three named), a rejected career, and a father's wish;
- Hinglish aspiration;
- reflections, enjoyed and not enjoyed;
- a contradiction, nonsense, a question instead of an answer, instructions hidden in the answer, and confidence vs dislike;
- three rewordings, and refusal to reword a fixed question.

Every reading passed `validateInterpretation`. "Dropped" counts (1–4 per answer) are fields that the question doesn't allow, or quotes that weren't word for word. The validator removed them as designed.

**Mocked only (cannot be forced live):**
- malformed output, invalid key, quota errors, provider errors and timeouts (`tests/api/conversation.test.mjs`);
- that Gemini cannot set a stream, score, fit or eligibility (`tests/engine/interpretation.test.mjs`);
- that discovery fields change no scoring evidence, fingerprint or fit (`tests/engine/discovery.test.mjs`).

**The key** was read only by the server from `.env.local`, which Git ignores. It was never printed, and the server log holds only status codes.

## 4. Conversation quality (rules path, `tests/engine/scenarios.test.mjs`)

| # | Student | Questions | Decision | Notes |
|---|---|---|---|---|
| 1 | Wants engineering, dislikes Maths | 16 | PCM, low | "Mathematics is not for you" stated. No repeated "why". |
| 2 | Wants medicine, unsure about Biology | 19 | PCB, medium | Biology "feels hard", recorded as confidence and never as dislike. |
| 3 | Entrepreneurship and technology | 18 | Commerce, medium | Confusion between PCM and Commerce recorded. PCM shown as the alternative. |
| 4 | Parents want Science, student wants Arts | 18 | Arts, high | The family's Science and doctor wishes are kept apart and never shown. |
| 5 | Maths and Economics | 14 | Commerce, medium | Maths shown as an optional Commerce subject. PCM is the alternative. |
| 6 | Design, unsure of stream | 16 | Arts, high | B.Des shown as open to every stream. |
| 7 | No goal | 15 | Arts, low | Every doubt listed. No experiment or future follow-up forced on them. The picks don't decide. |
| 8 | Picks from all four shelves | 16 | PCM, low | Fits are identical with and without picks. "Maybe PCM" recorded as a lean. |
| 9 | Contradictory interests | 19 | PCB, medium | The contradiction is now asked about (FU-CONTRA). |
| 10 | Changes stream mid-chat | 16 | Commerce, medium | History kept. Old reasons moved to the history. |

**Remaining weaknesses:**
- 18–20 questions for students who say a lot.
- The order is still mostly fixed for the core: the 11 scored questions are asked in their original order, which the rules kept unchanged.
- The rules path still misreads the 20 historical cases above, so quality depends on Gemini being available.
- No real student has tried it.

## 5. Firestore persistence of the top five: proposal only, nothing changed

**Current state:**
- Students create only `sessionRequests/{uid}`.
- `completedSessions` has no browser writes; it waits for a server endpoint that doesn't exist yet.
- The interview profile and report are built on the device and never saved.
- The interview's session ID is random on purpose, so the profile cannot be linked to an account.

**Decision needed first:** saving the five choices under the student's account links the choices to that account. That is a change to the privacy design above, and it needs your decision.

**Proposed structure.** A new collection, so no existing record changes:

```
careerSelections/{uid}            one document per student, latest selection
  uid: string                     must equal request.auth.uid
  assessmentId: string            the interview's random session ID (16–64 chars)
  careerIds: string[5]            library IDs, unique
  ranked: bool                    true only if the student put them in order
  status: "complete"
  libraryVersion: 1               which 20-card library the IDs refer to
  schemaVersion: 1
  savedAt: timestamp              == request.time
```

**Rules:**

```
match /careerSelections/{uid} {
  allow get: if isOwner(uid) || isAdmin();
  allow list: if isAdmin();
  allow create, update: if isOwner(uid) && isApproved(uid) && validSelection(uid);
  allow delete: if isOwner(uid) || isAdmin();
}
function isApproved(uid) { return get(/databases/$(database)/documents/sessionRequests/$(uid)).data.status == 'approved'; }
function validSelection(uid) {
  let d = request.resource.data;
  return d.keys().hasOnly(['uid','assessmentId','careerIds','ranked','status','libraryVersion','schemaVersion','savedAt'])
    && d.uid == uid && d.status == 'complete' && d.schemaVersion == 1 && d.libraryVersion == 1
    && d.savedAt == request.time && d.ranked is bool
    && isText(d.assessmentId, 16, 64)
    && d.careerIds is list && d.careerIds.size() == 5 && d.careerIds.toSet().size() == 5
    && d.careerIds.toSet().hasOnly([ /* the 20 library IDs, generated from career-library.mjs */ ]);
}
```

**Migration:** none needed. Old records are untouched, and the page keeps working when the document is missing or the write fails, because the session copy stays the source for the report. A test must keep the ID list in the rules equal to `LIBRARY`.

**Tests needed** (emulator, in `tests/firestore/rules.test.mjs`):
- owner create and update succeed;
- another student's read or write fails;
- an unapproved student fails;
- 4 or 6 IDs, a duplicate, an unknown ID, an extra field, a wrong uid or a client timestamp all fail;
- an admin can read;
- the page still reports when the write fails.

**Risks:**
- links an assessment to an account (privacy decision);
- the library ID list must be kept in step with the rules;
- one `get()` per write adds to rule cost;
- if a student retakes the chat, only the latest five are kept.

## 6. Legacy modules

Each module was searched across `public`, `api`, `lib`, `scripts`, `tests` and HTML, including dynamic imports.

**`exploration.mjs`: remove later.**
- Its only users are tests (`cards.test.mjs`, `aspirations.test.mjs`).
- The page loads `library-cards.mjs` instead.
- Removing it changes nothing a student sees.
- Before removing it, replace or delete its tests in `cards.test.mjs` and `aspirations.test.mjs`.

**`select-cards.mjs`: keep for now.**
- It is still imported by `report.mjs` and `study-direction.mjs`, for `isScienceCareer`.
- `aptitude.test.mjs` and `interview.test.mjs` also use `selectCards`.
- To remove it safely:
  1. Move `isScienceCareer` to a small shared module.
  2. Update the two imports.
  3. Retire `cards.test.mjs` along with the card-specific checks in the other tests.

**Nothing was removed in this phase.**

## 7. PDF validation

**Final round:** 4 representative PDFs:
- engineering without Maths: 4 pages;
- parents want Science, student wants Arts: 4 pages;
- no goal: 4 pages;
- entrepreneurship and technology: 5 pages.

That is 17 pages, all inspected at reading size, then again as whole documents after the fixes.

The earlier sample in this session added 1 more PDF of 5 pages. Automated checks also lay out 250 varied students, checking for nothing cut off, nothing too small, 3–6 pages, and PDF text identical to the screen.

**Found and fixed:** the orphaned heading, the duplicated goal, the unclear PCB route, a misleading chart reading, the closeness of streams said twice, and "Depends on the university: needs Mathematics".

**Confirmed by eye:**
- exactly one stream, with its confidence shown;
- doubts listed;
- the student's own five shown separately from the engine's careers;
- eligibility worded honestly;
- subjects split into core and optional;
- charts and aptitude present;
- no clipping, overlap, blank page or bad character.

Some pages end with empty space where a whole section moved to the next page; this is by design.

## 8. Remaining risks

- **Real students:** nobody has used the conversation yet. The scenarios are synthetic.
- **Speed and availability:** the AI path needs Gemini to answer in under 9 s. When it doesn't, the rules read the answer, and the rules still have the 20 known misreadings.
- **Content and rules review:** the library content, the eligibility rules and the stream tie-break order still need a qualified counsellor's review. Most eligibility rules rest on secondary sources.
- **Owner notes, changed reading rules:**
  - "Hard" no longer counts as dislike.
  - Mixed answers are tentative.
  - The evidence floor in the stream decision is new.

  None of these changes weights, thresholds or formulas, but they do change outcomes for some answers.
- **Safeguarding:** the distress check still misses 14 known phrasings and reads only the first 600 characters.
- **Saving the five choices** needs your privacy decision (section 5).
- **Other open issues from earlier audits:** the speech endpoints (`api/stt`, `api/tts`) are still open to anyone, and the rate limit is per server instance.

## 9. Files changed in this phase

- **Engine:** `public/engine/signals.mjs`, `aspirations.mjs`, `discovery.mjs`, `interview.mjs`, `interpretation.mjs`, `stream-decision.mjs`, `report.mjs`, `pdf.mjs`
- **Server:** `lib/conversation-server.mjs`, `.env.example`
- **New script:** `scripts/validate-gemini.mjs`
- **New tests:** `tests/engine/reading-gaps.test.mjs`, `tests/engine/scenarios.test.mjs`, `tests/engine/scenario-profiles.mjs` (fixtures)
- **Updated tests:** `tests/engine/interview.test.mjs`, `discovery.test.mjs`, `library.test.mjs`, `open-conversation-validation.test.mjs`, `tests/api/conversation.test.mjs`
- **Docs:** this file, `DEVELOPMENT.md`

## 10. Next recommended phase

A supervised pilot with a counsellor:

1. A counsellor reviews the library, the eligibility rules and the tie-break order.
2. Decide on persistence and privacy (section 5), then build the server-side save, with its emulator tests.
3. Run 10–20 real students with a counsellor present. Compare the engine's stream with the counsellor's view, and log Gemini timeouts and fallbacks.
4. Fix the distress check with qualified safeguarding input before any unsupervised use.
