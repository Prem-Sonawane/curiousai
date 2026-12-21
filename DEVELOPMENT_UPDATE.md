# Development update: aspiration discovery and career cards

## 1. Architecture decision (written before the code)

**Question:** how should role models and imagined professions affect the engine?

| Option | Effect | Decision |
|---|---|---|
| A. Add a sixth weighted group to the area score | Every existing weight has to shrink. Every fit, confidence label, stream and badge changes for every student | Rejected |
| B. Turn aspirations into interest or motivation evidence | No new formula, but the same enthusiasm is counted twice, and admiring someone can produce a Strong badge | Rejected |
| **C. A separate dimension beside the score** | Fits, confidence, streams and badges stay exactly as they are. Aspirations influence which careers are shown, and are explained | **Chosen** |

**Rules for option C**

1. `score-clusters.mjs`, `score-streams.mjs` and `taxonomy.mjs` are not changed. No weight or threshold changes.
2. Each career area gets an aspiration support from 0 to 1:
   - 1 if the student says they want that work themselves.
   - Up to 0.5 if it comes only from what they admire, or from activities they mention.
   - Half of the above if the student says the idea is partly their family's. Zero if it is mostly their family's.
   - The strongest single source counts. Several role models do not add up.
3. Support is reduced by the interest already recorded for that area, so the same enthusiasm is not counted twice.
4. Support is zero for an area the student avoids, dislikes, or ruled out with Science.
5. In card selection only, support adds at most 4 points to the **order** of areas. For comparison, the reasoning activity can add at most 5. It can also bring in one card from an area that has no other evidence, labelled as something different to explore.
6. A named person never adds an area. An area comes only from the student's own explanation.
7. Aspirations are left out of the fingerprint that settles ties, so answering the question cannot reshuffle unrelated cards.

**Trade-off:** a student whose only evidence is a clear dream job still gets a mixed study direction. That is deliberate. One answer is not enough for a stream recommendation, and the report can still show the dream job's area as a card.

## 2. What changed for students

### Aspiration discovery

- One new question (Q12), about halfway through the chat: "Is there anyone whose professional journey inspires you, or is there a profession you have always imagined yourself pursuing?" It is written as one sentence because the chat checks that each message asks one question.
- Students can tap, type, pick more than one, say "No one in particular", or tap "Not sure yet".
- One follow-up asks what inspires them, with choices that fit the person, and whether they want similar work or a different path. It covers everyone they named, so it is not repeated.
- For professions, family members and teachers, it also asks whose idea it is: their own, partly their family's or mostly their family's.
- The summary shows what was understood. A "Change who or what inspires me" button replaces that answer without touching the others.
- The chat is now 12 to 16 questions. It was 11 to 14.

### Career cards

- Six cards at first, and up to two more on request. The report still needs five ranked careers, and choosing five from only six would mean little.
- Each card has the title, a 12 to 18 word description, one reason, the career area and "Explore Career". It also has a heart to save it and a "+ Top five" button, which the report needs.
- "Explore Career" opens a detailed view: what people do, all the reasons, skills, school subjects, how people often get there, where people work and what to do now.
- Saved careers appear beside the top five. Nothing in the engine reads them.

## 3. What is stored

Each aspiration keeps: type (person, someone they know, or profession), public figure ID, the field that person is known for, profession, admired qualities, activities, whether they want similar work, whose idea it is, clarity, and the areas suggested.

- Typed text is never kept.
- A public figure is stored only if they are on a fixed list of about 50 people. Anyone else is stored as "someone you know" or "someone", without a name.
- The report lists admired qualities, never the person.
- The question passed to the conversation adapter can contain a listed public figure's name. This matters when a live AI service is connected.

## 4. One correction to existing behaviour

**In `study-direction.mjs`, reasoning results can no longer change which study direction comes first.**

- **Why:** the spec says only the interview decides this. The old code broke that rule when two directions were very close (issue M-03 in the validation report). An existing test forbids it, but passed only because of its random seed. The original code fails that test on 4 of 6 seeds tried.
- **Effect:** in 3,000 simulated students, 6 of the 978 who were given a direction now see a different one first. No badge strength changed.
- **To undo it:** sort `named` by `fitOf` again in `recommendStudyDirection`.

## 5. Test results

| Check | Result |
|---|---|
| `npm test` | 224 passed, 0 failed, 0 skipped |
| `git diff --check` | Clean |
| Old and new engine, 3,000 simulated students | Area scores, confidence labels and stream scores identical for all 3,000 |
| Screenshots | Cards and detailed view checked by eye, light and dark, wide and phone width |

The Firestore rules tests were not run again because no rules changed.

The ten requested student cases are numbered 1 to 10 in `tests/engine/aspirations.test.mjs`. The browser test in `tests/frontend/driver.js` covers six cards, description length, the detailed view, saving and unsaving, both themes, a 360-pixel screen, and the full path through to the report and PDF.

Existing tests were updated where the number of questions or cards changed on purpose. Some card thresholds were scaled from eight cards to six.

## 6. Files changed

| File | Change |
|---|---|
| `public/engine/aspirations.mjs` | New. Reads answers, holds the lists of people and qualities, works out support |
| `public/engine/questions.mjs`, `interview.mjs`, `summary.mjs` | New question, follow-up, change button support and summary. Q09 reworded so it does not repeat Q12 |
| `public/engine/profile.mjs`, `signals.mjs` | Aspirations read and checked separately. Text helpers shared |
| `public/engine/select-cards.mjs`, `exploration.mjs`, `ranking.mjs` | Six cards plus two, aspiration support, one reason per card, saving |
| `public/engine/career-content.mjs` | 48 short descriptions, workplaces and general pathways. Same single catalogue |
| `public/engine/study-direction.mjs`, `report.mjs` | Aspirations mentioned as support. The correction in section 4 |
| `public/engine/conversation.mjs` | Comment only |
| `public/index.html`, `script.js`, `style.css` | Cards, detailed view, saved list, change button |
| `CAREER_ENGINE_SPEC.md` | Two short notes pointing here |
| `tests/` | One new file, four updated |

## 7. Remaining limitations

1. **Career text needs review.** The new descriptions, workplaces and pathways are drafts, like the existing career text. A qualified counsellor should approve them before students use them. The admired-quality links to career areas also need review.
2. **Pathways are general.** They depend on the type of route (degree, diploma or self-directed), not on each career. "School subjects that connect" comes from the career area. Neither is an entry requirement.
3. **Saved careers last until the page is closed.** Keeping them would need browser storage or a database change.
4. **Typed answers are matched by word lists.** Unusual wording, spelling mistakes and most Hindi sentences may not be understood. The app then says so or asks, and does not guess.
5. **Some professions have no matching career in the catalogue.** Pilot is one example. The student is asked what kind of work it is.
6. **The badge can shift indirectly.** Its rules are unchanged, but it still looks at the five careers a student ranks, and they now choose from a different set of cards.
7. **Earlier audit issues remain in the older questions.** Doubt about Science can still be read as rejection there, and the distress check still misses clear statements. The new question avoids the Science problem but uses the same distress check.
8. **Not tested with real students, screen readers or physical phones.**

Nothing was committed, deployed or merged. Firebase rules, Vercel settings and the voice endpoints were not changed. No live AI service was added.
