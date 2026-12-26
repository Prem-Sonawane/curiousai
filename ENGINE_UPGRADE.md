# Career guidance engine upgrade

Branch `feat/core-career-engine`. Nothing is committed or deployed.

## What changed

| Part | How it works | Where |
|---|---|---|
| One primary stream | The existing stream fits decide when one stream is clearly ahead. When streams are within 6 points, written tie-break rules apply in a fixed order: subjects avoided, goals the stream keeps open, liked Class 11 subjects, tasks and future self, experiment, own preference, fit, then the answer fingerprint. Confidence is high, medium or low, and every doubt is listed. | `public/engine/stream-decision.mjs` |
| Discovery conversation | Stream preference (Q13), Class 11–12 subjects with the four combinations shown (Q14), the future self (Q07, reworded, plus one follow-up if the answer was thin), the work behind a goal, a subject the student had mixed feelings about, and an experiment followed by a reflection. Each follow-up is asked only when that evidence is missing. | `questions.mjs`, `discovery.mjs`, `interview.mjs` |
| Task over title | 13 kinds of work, read from any answer as positive, negative or uncertain. Tasks inferred from interests are kept apart from what the student said. | `tasks.mjs` |
| 20-card library | 5 careers on each stream's shelf. Eligible streams are worked out from the degree rules, never from the shelf. The student explores all 20 and must choose five before the report. The cards don't show how well they match, so they don't steer the choice. | `career-library.mjs`, `library-cards.mjs`, `script.js` |
| Engine's own careers | The 20 are ranked by area evidence from the interview, then stated tasks, then experiments. At most 2 per area and 3 per shelf. Picks and named aspirations never move a career. | `career-match.mjs` |
| Degree eligibility | 20 degrees, each with required Class 12 subjects, entrance routes and sources (checked 2026-12-24). Rules that vary by university show "Depends on the university". Marks and age limits are left out on purpose. | `pathways.mjs` |
| Report | 10 numbered sections, plus charts and aptitude. The student's five are shown apart from the engine's careers. The PDF flows across 3–6 A4 pages and never cuts a section. | `report.mjs`, `pdf.mjs` |
| AI reading | Gemini may now fill discovery fields: tasks with quotes, stream preference (family wishes kept separately), subject views, future self, reflection. These go through the same validation as before. Discovery questions are never reworded. | `interpretation.mjs`, `lib/conversation-server.mjs` |

**Unchanged:**
- scoring weights, thresholds and fit formulas;
- the 11 scored core questions and their evidence;
- the fingerprint;
- Firebase, Vercel, voice and saving.

Discovery answers never become scoring evidence, and a test asserts identical evidence, fingerprints and fits with and without them.

## Decisions that need the owner

1. **Single-stream rule.** This replaces "still exploring" and "two open" in the report. The old outcome now only sets confidence.
2. **Tie-break order.** The order in `stream-decision.mjs` is a product judgement and should be reviewed by a counsellor.
3. **Content and eligibility.** Library content and eligibility rules need a qualified counsellor's review before real students see them. Most rules were confirmed by several secondary sources rather than the official bulletin.
4. **Saving the five choices.** The top-five choice is kept in the page session only. Saving it needs a Firestore schema and rules change.
5. **Old card modules.** `select-cards.mjs` and `exploration.mjs` are no longer used by the page; their tests remain. Remove them or keep them.

## Known gaps

Phase 2 (`PHASE2_VALIDATION.md`) fixed the first two gaps below and added Hinglish coverage. They are kept here for history.

- The area reader doesn't recognise "design" or "journalism" as kinds of work, only "designer" and "journalist".
- The aspiration reader keeps only one profession from "an engineer or a lawyer".
- Hindi and Hinglish word lists cover common phrases only. The distress check still reads only the first 600 characters.
- The 35 known misreadings from `OPEN_CONVERSATION_VALIDATION.md` remain as to-do tests.
- The conversation is now 15–20 questions. Students haven't tried it yet.
