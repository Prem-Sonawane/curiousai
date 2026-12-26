# Career conversation V2: the six-section discovery journey

For the product owner, the developers and the counsellors who will review the content. It covers the rebuilt career conversation and the 10-question aptitude form. **Nothing is committed, pushed or deployed.**

## 1. Summary

- The conversation now runs in six connected sections: **Discover, Get inspired, Imagine, Decide, Explore, Envision**. A progress bar shows the six parts, and each part opens with a short introduction.
- Every question can be answered by **tapping picture cards, in the student's own words (typed or spoken), or both**.
- **Two new journey steps:** emerging fields (Imagine) and a real-world challenge (Decide).
- **Small extra parts on three questions:** how the student likes to learn, what they do when a subject gets hard, and which subject combinations they would explore.
- **Length:** 15 to 20 questions, typically 17 to 20. The 11 scored questions are among them.
- **The scoring engine is unchanged:**
  - No scoring weight, threshold, formula, tie-break, eligibility rule or report calculation changed. No change was made to the 20 careers or the Top 5 flow.
  - I ran 3,500 synthetic students through both the committed engine and the new one. None got a different stream.
- **New answers are kept apart from scoring:** what students reveal in the new steps goes into a separate journey evidence layer. It feeds the end-of-conversation summary only.
- **Aptitude:** the reasoning activity is now **10 questions**, recalibrated, and documented as an unvalidated proposal.

## 2. Architecture

| Layer | File | What it does |
|---|---|---|
| Journey plan and content | `public/engine/journey.mjs` (new) | The six sections, the order of questions, every card and which answer-key option it stands for, the 25 fields, 11 challenges, 6 people, and the readers that clean what the page sends. No images or links. |
| Interview controller | `public/engine/interview.mjs` | Follows the journey order. Follow-ups are chosen exactly as before. Accepts card answers for Q13, Q14 and the stream-reason follow-up, and journey answers for the two new steps. Records them under `profile.discovery.journey`. |
| Connected evidence | `public/engine/journey-evidence.mjs` (new) | Sorts what the student said into 8 categories and finds themes that came up in 3 or more sections. For the summary only. |
| Questions | `public/engine/questions.mjs` | The 11 scored questions are unchanged. Q12 (role models, unscored) gained a part for the six people on the cards, and its wording now mentions them. The role-model follow-up offers seven fixed reasons for those people. |
| Role models | `public/engine/aspirations.mjs` | Added Ashneer Grover, Kiran Mazumdar-Shaw and Devi Shetty to the known figures. Added three reasons: knowledge and expertise, solving difficult problems, contribution to society. None of them points to a field of work. |
| Pictures | `public/visuals/manifest.mjs` (new), `public/assets/` (new) | Maps card keys to local files. Only the page reads it; no engine file does. |
| Page | `public/script.js`, `public/style.css`, `public/index.html` | Card panels, section introductions, the six-part progress bar, picture fallbacks, focus handling, and mobile and dark-mode styles. Everything is built with `createElement` and `textContent`. |
| Gemini | `lib/conversation-server.mjs` (unchanged) | Still rewords questions and reads typed answers through the secure server. The browser never calls Gemini. |

## 3. The six-section question flow

Q-numbered questions are scored (Q12 is not). JX steps are journey steps and are never scored. Follow-ups appear only when they are useful.

| Section | Step | What the student sees | Scored? |
|---|---|---|---|
| **1. Discover** | Q01 | 15 hobby cards (pick up to 4), "Mostly resting", or own words | Yes, through Q01's own options |
| | Q02 | 13 activity cards, each with "I'd try" (up to 3) and "Skip" (up to 2) | Yes |
| | Q05 | Proud-moment choices (up to 2) or own words | Yes |
| **2. Get inspired** | Q12 | Six people with photographs, short biographies, role and what they are known for. Also "Someone else" (type a name, or choose a kind of person), "I don't know these people" and "No one in particular". | No: aspiration only |
| | FU-ASPIRE | Seven reasons people find someone inspiring (picture cards), and "Would you like to do something similar?" | No |
| **3. Imagine** | JX-FIELDS | 25 field cards in four equal groups (pick up to 3). Each chosen field opens: an example, the problems people work on, and **"what draws you to it?"**: the technology, the field where it is used, the problem it solves, a business around it, or explaining or using it creatively. Choosing the technology asks which part: maths, physics and electronics, code, or design. | No |
| **4. Decide** | Q06 | The school-stall challenge, with a scene picture | Yes |
| | JX-SCENARIO | One real-world challenge chosen from the student's answers, with 4 to 6 approaches, then **"What made you choose this approach?"** A second challenge is optional on the same card. | No |
| **5. Explore** | Q03 | Subject cards with topic examples ("I enjoy" up to 4, "Not for me" up to 4), plus **how you like to learn** (up to 2) | Yes (learning: no) |
| | Q04 | "Comfortable" or "Takes effort" for each subject, plus **what you do when it gets hard** | Yes (difficulty: no) |
| | Q14 | Five combination cards (PCM, PCB, PCMB, Commerce, Arts) with "I'd explore this" or "Not for me". Then each Class 11 and 12 subject, tapped once for "enjoy", twice for "curious", three times for "rather not". | Subject views: discovery, as before. Combinations: no. |
| **6. Envision** | Q07 | This-or-that choices for a working day at 25 | Yes |
| | Q08 | What makes work worthwhile (picture cards, up to 2) | Yes |
| | Q09 | Areas of work (picture cards, up to 3) and how clear the plan is | Yes |
| | Q10 | The probe the engine chooses (science, business, people or creative), asked after Q09 as before | Yes |
| | Q13 | Which stream they lean towards (up to 2, or "not decided"), and separately whether someone at home hopes for one | Discovery, as before |
| | Q11 | Work or conditions to avoid, or "Nothing" | Yes |

**Section order and Q10.** Q10 stays after Q09, where it was before. So it is chosen from the same scored evidence as before.

**Typed words.** Every step also takes typed or spoken words:
- On scored questions, words go to the rules or to Gemini, as before.
- On the two journey steps, a small rule reader picks out the fields and approach the words name.

## 4. Adaptive logic

- **Follow-ups that existed before, with the same rules and triggers:** clarification, mixed feelings, why that work, choosing between two close areas, the role-model follow-up, why that stream, the future working day, the work behind a title, a subject the student had mixed feelings about, and the career activity.
- **Never two follow-ups in a row.** A follow-up never uses room a planned question needs.
- **Hard limit of 20 questions.** While testing I found a case that reached 21: the "why that stream" question was not counted when Q13 was skipped. It is fixed and covered by a test.
- **Q13 is skipped** if the student already said which stream they want. In that case only "why" is asked, and only if they have not said why.
- **The challenge is chosen from what the student said:**
  - It uses hobbies, activities they would try, and the fields they chose. The reason they gave for a field counts most.
  - Examples: AI chosen for medicine leads to the hospital challenge, AI for films to the animation studio, robotics to the robot arm, fintech to the shop-loan challenge.
  - When nothing points anywhere, one of six open challenges is used. None leans towards a stream.
  - **A role model never chooses the challenge.**
- **"Not sure" is always accepted.** "None", "I don't know these people" and "No one in particular" are also accepted, and nothing is forced. Limits show a gentle message; tapping a card again removes it.

## 5. Evidence mapping

| Category | Comes from | Notes |
|---|---|---|
| Aspiration | Q12 and its follow-up: who, and why | A person's field becomes a theme only if the student wants similar work. |
| Genuine interest | Hobbies, the scored interest evidence, and fields read through the student's lens | AI chosen "for healthcare" is a health interest as much as a technology one. |
| Problem-solving inclination | The school stall and the journey challenge: the approach's style (technical, scientific, organising, people, creative, policy) and themes | |
| Subject curiosity | Q03 likes, Q14 subject views and combinations, and the technology "which part" choice | |
| Academic compatibility | Q04 comfort and effort, how they learn, what they do when it gets hard | Never labelled as weakness. |
| Future goals | Q08, Q09, the future working day, and their own stream choice | |
| External influence | Family stream hopes, family-suggested work, and stream reasons that are family, friends or prestige | Never counted as the student's own wish. |
| Uncertainty and contradictions | "Not sure" answers, unclear plans, mixed feelings, changed plans, "I'd rather contribute another way" | |

**How double-counting is avoided.** Each item keeps the question and section it came from. A theme counts once per section, so saying the same thing twice in one section counts once. A **connection** needs the theme in three or more different sections.

**Bridges.** Where a lens shows the student cares about the field a technology is used in, rather than the technology itself, the summary says so.

**Where it goes.** The summary shows the connections and bridges in neutral language, with no stream named. The layer is never read by scoring, the stream decision, career matching or the report. It is stored inside `profile.discovery.journey`, so the profile schema and the Firestore data model are unchanged. Profiles are not saved to Firestore.

## 6. Visual cards and images

- **Photographs: 5 of the 6 people.** They come from Wikimedia Commons under CC BY, CC BY-SA or GODL-India. Each was cropped to 4:5 and resized to 400 × 500 with metadata stripped. Credits show on each card and are listed with source links in `public/assets/CREDITS.md`.
- **Ashneer Grover: initials, no photo.** I found no photograph with a licence I could check. The only file under his name is a photo of his book cover, which is the publisher's artwork. No AI portrait was made.
- **113 original illustrations** for hobbies, activities, fields, challenges, subjects, combinations, areas, motivations and section banners.
  - They are built by `scripts/build-card-art.mjs` from simple line drawings, in a consistent style.
  - Shapes are fixed (16:10, and 2:1 for challenges and sections) and colours follow the card's group.
  - There are no stock or AI-generated images, so there is no licence risk.
  - They are small SVG files, about 450 KB in total.
- **Loading:**
  - All pictures are local and lazy-loaded, with no runtime image search.
  - Each sits in a fixed-shape box, so slow loading never moves the layout.
  - A failed card picture leaves a plain coloured box, and a failed photo shows initials. The browser test checks both.
- **Accessibility:**
  - Illustrations have empty alt text because their label sits right next to them. Challenge scenes and photographs have real descriptions.
  - Cards are native buttons with `aria-pressed`. Groups are labelled, and focus returns to the control just used.
  - The page respects reduced motion and forced colours, and works in dark and light themes. On phones it uses two columns, or one for people.
- **Independence:** no engine file names an image, asset or the manifest; a test scans every engine file. The engine only ever sees answer-key IDs.

## 7. Files changed

- **New:**
  - `public/engine/journey.mjs`, `public/engine/journey-evidence.mjs`, `public/visuals/manifest.mjs`
  - `public/assets/cards/*.svg` (113 files), `public/assets/people/*.jpg` (5 files), `public/assets/CREDITS.md`
  - `scripts/build-card-art.mjs`, `tests/engine/journey.test.mjs`, this document
- **Changed, engine:**
  - `interview.mjs`: journey order, card answers, the budget fix
  - `questions.mjs`: Q12 people part and wording, follow-up wording
  - `aspirations.mjs`: 3 figures and 3 reasons
  - `signals.mjs`: taps count in the order chosen
  - `aptitude-items.mjs`, `aptitude.mjs`, `profile.mjs`, `report.mjs`: the 10-question form
- **Changed, page:** `public/script.js`, `public/style.css`, `public/index.html`
- **Changed, tooling and docs:**
  - `scripts/dev-server.mjs`: serves JPEG files
  - `DEVELOPMENT.md`, `APTITUDE_CONTENT_REVIEW.md`
- **Changed, tests:**
  - Engine and API: `interview`, `conversation`, `discovery`, `interpretation`, `aspirations`, `aptitude`, `report`, `scenario-profiles`
  - Browser: `tests/frontend/driver.js`, `xss.test.mjs`

These sit on top of the uncommitted two-page report work from the previous task.

## 8. Tests and results

`npm test`: **447 tests, 413 pass, 0 fail, 34 to-do.** The 34 to-do are the known reading gaps recorded earlier. Before this task: 420 tests, 386 pass.

**New tests in `tests/engine/journey.test.mjs`:**
- **Structure and length:**
  - all six sections, in order, never going back;
  - 15 to 20 questions across 1,500 random students, with no repeats;
  - multiple selection and limits, with tampered IDs dropped;
  - "none", "not sure" and "I don't know these people" accepted;
  - the first choices count when more are tapped than allowed.
- **Content:**
  - the challenge connects with the student's answers;
  - typed words are read on journey steps;
  - no card names a stream, an exam, pay or a promise;
  - field groups are balanced, and each field has all five lenses pointing to at least three themes;
  - every challenge has a technical or scientific option, an organising option, and a people, creative or policy option;
  - hobbies cover every Q01 option;
  - the six people's facts have the expected form.
- **Pictures:** every card has a local picture; licences and credits are listed; illustrations contain no links or scripts; the engine never names a picture.
- **Engine protection:**
  - each of the six people, with "similar work" yes or no, leaves evidence, scores, fingerprint and the stream decision unchanged for every scripted student;
  - journey answers change nothing the scoring or the decision reads;
  - a journey answer attached to a scored question adds nothing;
  - an AI reading cannot answer a journey step.
- **Ten synthetic students:**
  - The ten: engineering and robotics, medicine, entrepreneurship and finance, arts and design, psychology and society, technology in medicine, technology in business, AI in creative work, many unrelated interests, and no career idea yet.
  - Each reaches a fitting stream, and the same stream without the journey cards.
  - The AI bridges read health, business or creative as the student meant.
  - All four streams are reachable.
- **Evidence layer:** the categories stay apart, and family wishes and difficulty are handled as described in section 5. Repeats count once, and a connection needs three sections.

**Updated tests:**
- **Browser** (real page in Chrome): the whole journey with typed and tapped answers through all six sections, including:
  - limits, deselection and focus;
  - failed photo and picture fallbacks;
  - the optional second challenge;
  - the summary connections;
  - changing a role model;
  - the 10-question aptitude.
- **Order changes in older tests:**
  - Clarifications now come in journey order.
  - Two scripted students who changed stream plans now do so later in the flow.
  - The role-model follow-up's new wording is expected.

**Live Gemini check** (local server; the key stays on the server):
- The reworded Q12 was phrased in 3.2 s.
- A typed answer naming Kiran Mazumdar-Shaw and Devi Shetty was read in 6.3 s. Both were recognised, with "contribution to society" as the reason, and no scoring evidence was added.

**Visual review:** I drove the page in headless Chrome and inspected the screenshots:
- desktop (1280 px) in the dark theme, and a phone (390 px) in the light theme;
- every section, the people and field cards, both challenges, the combination step and the summary.

Two problems were found and fixed: chips stretched full width, and "curious" and "rather not" looked the same as "enjoy".

## 9. Confirmation: scoring and stream selection are unchanged

- **Untouched files:** `score-streams.mjs`, `score-clusters.mjs`, `stream-decision.mjs`, `study-direction.mjs`, `taxonomy.mjs`, `career-match.mjs` and `career-library.mjs` have no changes against the last commit.
- **The 11 scored questions** keep their answer keys and values.
- **Same decisions:** I compared the committed engine with this one on 2,000 synthetic students who tapped random answers and 1,500 who typed answers. **All 3,500 got the same stream.**
- **The recommendation** still picks exactly one of PCM, PCB, Commerce and Arts, decided by the deterministic engine. Gemini only rewords and reads answers, and both are checked.
- **Two input changes, neither a formula change:**
  1. **Cards are taps.** A card is sent as a tap on an existing answer-key option, with that option's existing value. The 15 hobby cards map onto Q01's 9 options. When more options are tapped than a question allows, the first ones chosen now count, rather than the first in the list.
  2. **The career activity is offered less often.** With the new journey steps, it now fits in about 19% of conversations, down from 31%, because it needs two free questions. It still counts as before when it happens, but its tie-break has data less often. If you want it back more often, the cap of 20 would have to rise, or a journey step become optional.

## 10. The 10-question aptitude form

- **The form:** 10 questions from the existing bank of 24.
  - Quantitative, logical, verbal and scientific get 2 questions each. Spatial and practical get 1 each.
  - Mostly medium difficulty. The answer positions are balanced and no picture question is included.
  - The other 14 stay in the bank.
- **Scoring:**
  - A domain is read only when all its questions are answered.
  - Values are the first form's values, scaled by the number of questions out of 4: 2 questions give −0.25, 0 or 0.5; 1 question gives −0.125 or 0.25.
  - Aptitude can now move a career area's fit by at most +2.5 or −1.25 points, half the earlier maximum. Results from the first form keep their old values.
  - Results say "comfortable", "mixed" or "not shown here", with confidence "indicative". They are never "strong".
- **Updated alongside:** the report's aptitude rows and note, the page text ("Ten short questions"), the review sheet and the tests.
- **Proposal, not validated.** It is documented as such in `APTITUDE_CONTENT_REVIEW.md`. One or two questions cannot measure a domain reliably.

## 11. Limits and what needs real students or counsellors

1. **Nothing has been tried with real students.** The length estimate and the claims about engagement and neutrality rest on synthetic profiles only:
   - About 18 questions, many answered with a tap, should take 12 to 16 minutes. This needs timing in a pilot.
2. **Counsellor review of the content:**
   - the 25 field descriptions and their lenses;
   - the 11 challenges and their approaches;
   - the six biographies (checked against public sources);
   - the subject combinations;
   - the wording of the summary's connections.
3. **Licences and the people chosen:**
   - Someone should confirm each photograph's licence on its source page.
   - Ashneer Grover needs a properly licensed photo, or another person on his card.
   - The organisation should be comfortable featuring living business figures, since public views of some of them change.
4. **Richer illustrations:** they are clear line drawings, not photographs. Commissioned scene illustrations could make the challenges richer. Swapping them only means changing the files the manifest points to.
5. **The journey layer is descriptive only.** Using any of it in the stream decision would need your approval and a separate validation, as the brief requires.
6. **The 10-question aptitude form** needs item statistics from at least 30 students and a comparison with the 24-question form before its results are relied on.
7. **Typed answers on journey steps** are read with simple keyword rules. Tapping is more reliable. Gemini is not used for them.
8. **Gemini rewording** can drop "one of these people" from Q12. The cards still show, so the question still makes sense.

## 12. Update: answer chips removed (typing first)

The text box is now the main way to answer. Its placeholder reads "Tell us a little more in your own words...". Cards stay only where picking is part of the discovery itself.

**Open questions now show no answer chips; students type or speak:**
- Q05 (proud moment), Q07 (a working day at 25), the Q10 probe;
- the follow-ups: clarifying Q05, mixed feelings, why that work, two close areas, why that stream, the future working day, the work behind a title, a subject with mixed feelings, and the career activity and its reflection;
- the role-model follow-up when the student typed a name.

**Cards kept, with "Not sure yet" or "None" offered as a clearly labelled card or option inside them:**
- hobbies (Q01), with "Mostly resting" now a card;
- activities (Q02);
- the six people, with "I don't know these people" and "No one in particular" as cards; "Someone else" is now typed;
- the seven reasons for the people on the cards, and "something similar?";
- fields, with their "what draws you to it" choices;
- both challenges, with their approaches and "why";
- subjects (Q03), comfort (Q04) and combinations (Q14);
- what makes work worthwhile (Q08);
- areas of work (Q09), with how clear the plan is;
- areas to avoid (Q11). Working conditions such as blood, travel or speaking in public are now typed;
- the stream they lean towards (Q13), with the family's hope kept separate.

**Removed:** the "I'm not sure" chip that sat on every step. Typing "not sure" still counts as not sure.

**What stays the same:**
- Voice input works as before.
- A short answer is enough.
- Typed answers go through the same rules and Gemini reading on the server.
- Every card still maps to the existing answer-key option.
- No engine file changed, so scoring, stream selection, evidence and the report are unchanged.
- `npm test`: 447 tests, 413 pass, 0 fail, 34 to-do. The browser test now checks that open questions show no chips and that the text box is always ready.
- I checked the conversation on desktop (dark theme) and mobile (light theme).
