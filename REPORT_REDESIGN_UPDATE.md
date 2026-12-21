# Report redesign: two-page Career Intelligence Report

## 1. Decisions made before the code

### 1.1 The five-career ranking

**What depended on it.** The old report refused to build without exactly five ranked careers. They were used in four places:

| Place | Use |
|---|---|
| Career section | Showed the five, in order |
| Next steps | Named the first two |
| "Your own first choice" note | Compared the first choice with the evidence |
| **"Strongly Suggested" rule** | Needs at least 2 chosen careers that connect to the direction |

Only the last one affects a recommendation.

| Option | Effect | Decision |
|---|---|---|
| A. Let the engine's six cards stand in for the student's choices | The engine picks cards from the same answers, so they nearly always connect. The check would pass by itself, and more students would get a Strong badge | Rejected: it changes eligibility |
| B. Drop the check | Same problem | Rejected: it changes eligibility |
| **C. Make choosing optional, and use whatever the student chose (0 to 5)** | The rule and its threshold stay exactly as they are | **Chosen** |

**Trade-off:** a student who chooses fewer than two connected careers can get "Moderately Suggested" at most. The career page says that choosing is optional and can make the study direction clearer.

Saved careers (hearts) are still never passed to the report or the engine.

### 1.2 Report data model

`buildReport()` stays the single source for the screen and the PDF. Its output changes from a flat list of generic sections to two pages with named parts:

```
{ brand, title, intro, disclaimer,
  pages: [
    { title, verdict, aptitude, charts: [interests, reasoning, directions] },
    { title, profile, aspirations | null, careers, steps } ] }
```

Two values are added to what `recommendStudyDirection()` returns: the career areas behind a direction, and each direction's score from the conversation alone. No existing rule reads them.

### 1.3 The three charts

| Chart | Data | Why |
|---|---|---|
| Interest Profile (donut) | Career areas the conversation supports, from `scoreClusters` | Shows where interests lead |
| Reasoning Profile (radar) | Six domains, plus markers on the kinds of thinking the student's top area uses most, from `taxonomy.mjs` | A plain radar would repeat the aptitude graph. The markers add something the graph cannot show |
| Study Direction Comparison (bars) | Stream scores from the conversation alone | The verdict is decided by the conversation, so the chart must use the same evidence. Bars use a fixed scale, so a tiny amount of evidence cannot look like a strong lead |

Values are shown as words, never as percentages.

## 2. What the report contains

**Page 1: study direction and performance**

- **Verdict:** the direction, a badge (STRONGLY SUGGESTED, MODERATELY SUGGESTED or STILL EXPLORING), a personal explanation, the evidence, and an alternative only when the engine supports one.
- **Aptitude performance:** one bar per domain, with one block per question. Correct, not correct and skipped look different. "3/4" means correct out of answered. A domain with no answers says "Not answered". One with fewer than three answers says "too few to read".
- **Three charts:** each has a title, a short explanation and an interpretation.

**Page 2: understanding yourself and exploring careers**

- **Profile:** interests, subjects enjoyed, subjects that take more effort, strengths, work style, motivations, curiosity, and things to avoid. Empty groups are left out.
- **Aspirations:** who inspires the student, what they admire, and work they want to explore. The section is left out if they skipped the question.
- **Six careers:** the same six cards as the career page, in short form.
- **Four next steps,** based on the direction, the careers, and a role model or main interest.

## 3. Behaviour that changed

1. **Choosing careers is optional.** "See my report" is always available. Any chosen careers appear as one line under the six cards.
2. **Role models are now named in the report.** The previous version listed only admired qualities. Only public figures on the fixed list are named. Anyone else appears as "Someone you know" or similar. Family expectations still never appear.
3. **The report follows the app theme on screen.** It used to be light in both. The PDF is always light, for printing.
4. **Removed to fit two pages:** the long career descriptions, the separate "career areas" section (its data is now the Interest Profile chart), and the note comparing the first choice with the evidence.
5. **Cost and early-earning answers are not shown**, because families may see the report.

## 4. How two pages are guaranteed

`pdf.mjs` measures everything before drawing. It uses the largest text size that fits both pages, from 110% down to 90% of 9 point. If nothing fits, it stops with an error and the student sees the existing "could not be made" message. It never cuts text off or adds a third page.

## 5. Test results

| Check | Result |
|---|---|
| `npm test` | 238 passed, 0 failed, 0 skipped |
| PDF page count | 2 pages, 595 x 842 points (A4), confirmed by the tests and by macOS PDFKit |
| Two-page fit | Every report fitted, in more than 2,000 simulated students. The smallest text size used was 94% |
| Old and new engine, 1,500 simulated students with the same choices | Scores, badges, directions, reasons and cards identical for all |
| Browser walkthrough (headless Chrome) | Whole journey from chat to download, with no choices and with five. Report checked at 360, 768 and 1280 pixels, in both themes, with text contrast of at least 4.5 to 1 |
| By eye | PDF pages for four sample students. Screen in light and dark, wide and phone width |

The Firestore rules tests were not run because no rules changed.

Where the 17 requested tests are: 1 to 14 in `tests/engine/report.test.mjs`, and 15 to 17 in `tests/frontend/driver.js` and the rest of the suite.

## 6. Files changed

| File | Change |
|---|---|
| `public/engine/report.mjs` | New two-page data model and wording |
| `public/engine/pdf.mjs` | New two-page layout and charts. The font and file-writing code is unchanged |
| `public/engine/study-direction.mjs` | Returns the areas and conversation scores behind a direction. Wording handles one to five chosen careers. Rules unchanged |
| `public/engine/score-streams.mjs` | Two existing thresholds exported so the chart can use them. Values unchanged |
| `public/engine/ranking.mjs` | Comment only |
| `public/index.html`, `script.js`, `style.css` | Report screen, charts, themes, optional choosing |
| `DEVELOPMENT.md`, `CAREER_ENGINE_SPEC.md` | Short updates |
| `tests/engine/report.test.mjs`, `aspirations.test.mjs`, `tests/frontend/driver.js` | Updated for the new report |

## 7. Remaining limitations

1. **Students who choose fewer than two connected careers cannot get "Strongly Suggested".** This follows from keeping the rule as it is. See section 1.1.
2. **The wording needs a counsellor's review:** the usual subjects for each direction, the Class 11 chapters, and which kinds of thinking each career area uses.
3. **Four questions per domain is very little.** The report says so, but students may still read too much into 1/4 or 4/4.
4. **The PDF uses Helvetica and supports English only.** It does not use the app's Poppins font.
5. **Printing the web page itself is not styled.** Students should use "Download as PDF".
6. **Not tested** with real students, screen readers, physical phones or a real printer.
7. **Two earlier audit issues are still open:** older questions can read doubt about Science as rejection, which removes Science from the comparison chart, and the distress check misses clear statements.

Nothing was committed, pushed, merged or deployed. Firebase, Vercel, scoring weights, thresholds and the career catalogue were not changed.
