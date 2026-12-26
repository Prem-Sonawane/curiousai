# Two-page Career Intelligence Report

Branch `feat/core-career-engine`, 2026-12-26. Nothing is committed or deployed.

## What the report is now

**Exactly two A4 pages.** The PDF code refuses to make a third.

| Page | Sections | Content |
|---|---|---|
| 1 | 1. Student overview | Up to six groups in two columns, in order of importance: interests, goals, stream in mind, what matters, work style, then role models, strengths or things to avoid |
| 1 | 2. Your recommended stream | One stream and its confidence badge; what it usually studies; what the confidence means; the student's own preference; one alternative; up to 3 reasons and 2 things to keep in mind, each condensed to about 18 words |
| 1 | 3. Your evidence at a glance | The three graphs (Interest Profile, Reasoning Profile, Stream Comparison), unchanged |
| 1 | 4. Aptitude performance | All six reasoning domains, unchanged |
| 2 | 5. Career cards selected | The student's five careers, in their order, in a 2 × 3 grid of equal cards |

**Each career card shows:**
- the name and a short overview;
- how it fits the student's answers;
- whether the recommended stream keeps it open;
- future opportunities and emerging roles;
- career scope in India and internationally, with industries;
- skills to develop;
- a balanced outlook, including who may enjoy it.

**The sixth place on page 2** shows three things:
- what the five careers have in common, checked against the student's answers;
- careers the engine found that the student did not choose;
- the note on AI-written text, and the disclaimer.

**If the student chose fewer than five careers,** the engine's best-supported careers fill the remaining places. They are labelled "Suggested by your answers", never presented as the student's choice.

Sections 3 (why this stream) and 6–10 (insights, roadmap, skills, alternatives, next steps) were removed from the report, as the design requires. Their engine logic still exists, but the report no longer prints it.

## Career outlook content

**How it is produced:**
- The page sends only the five career IDs to the existing secure endpoint (`api/conversation`, action `outlook`).
- The server rebuilds fixed facts about each career from the library and asks Gemini for each career in parallel. It holds nothing about the student.
- Results are cached for 24 hours per career, because they are about careers, not students.
- The usual sign-in, size, rate, timeout and log rules apply.

**How it is checked.** `public/engine/career-outlook.mjs` runs the same checks on the server and in the browser:
- **Length:** every field has word and character limits. Text that is too long is shortened at sentence or clause boundaries, or ends with "…"; a list item that is too long is dropped.
- **Refused content:** numbers, money, salary words, promises, demand claims, links, exam names, stream names and eligibility claims. Anything refused falls back to the checked local text, field by field.

**Fallback:** written local text exists for all 20 careers. It is used whenever Gemini is slow (the page waits 15 seconds), unavailable or wrong, and for the offline test student.

**What it cannot change:** the stream, the scores, the graphs, the aptitude results, the student's five or the matching. Page 1 is identical whatever comes back for page 2, and a test checks this.

## Fitting two pages without unreadable text

**How the layout fits:**
- Each page uses the largest text size that fits it, never below 0.9 scale, which keeps body text above 7.4 points.
- If even that does not fit, the PDF is refused rather than cut off.
- Space is controlled by capped lists and condensed text, not by shrinking type.
- A heading is never left without its content, and a card never splits across pages: each page is drawn as fixed boxes.

**What was checked:**
- **Automated:** 250 varied students all fit on two pages. So do all 10 scenario students with maximum-length outlooks (every field at its limit, made of long words).
- **By eye:** 6 representative reports, both pages each, 12 pages in all: 4 with live Gemini outlooks, 1 with local text and 1 with maximum-length text. No clipping, overlap, blank page or unreadable text. Page 2 uses its space through larger text and the sixth cell.

## Live Gemini

- With `gemini-3.8-flash` and thinking set to low, five outlooks take 3–8 seconds.
- In the final runs, all careers came from the model, and 4 of 50 text fields needed condensing with an ellipsis.
- Gemini sometimes produced a mild claim such as "high demand"; such fields were replaced by local text. "Lakhs" was found to slip through and is now refused.

## Remaining risks

- The outlook is AI-written general information. It needs a counsellor's spot check before real students see it, and the local text needs review too.
- A long Gemini sentence is sometimes cut with "…".
- The page waits up to 15 seconds for the outlook before showing the report. A slow network means local text instead.
- Moving to two pages removes guidance that was in sections 6–10 (degree roadmap, next steps). This was a requirement, but it is worth confirming that you are happy to lose it.
