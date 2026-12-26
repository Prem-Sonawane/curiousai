# Local development

## OTP bypass (temporary)

On `localhost` or `127.0.0.1` only, the onboarding form shows **Continue as test student**. It lets you test the student flow without Firebase Phone OTP.

### Run it

    npm run dev

Keep that terminal open: the app needs the server the whole time. It also serves `/api/conversation` and reads `.env.local` (see "Gemini" below). Do not use `python3 -m http.server`. It lets the browser keep old engine files after an update, and the chat then shows "The conversation could not load".

Open http://localhost:8010, fill in every field with made-up values (10-digit phone), and click **Continue as test student**. The normal **Initialise Session** button (and Enter in the City field) still uses real OTP.

### What it does

- Validates the form, then replaces name, phone, email and city with fixed fake values. Age is kept.
- Skips OTP and the session request, and opens the conversation.
- Shows the banner "Local development mode — OTP bypassed".
- Does not sign in to Firebase and does not save the completed session to Firestore.

### Why it cannot run on a deployed site

`IS_LOCAL_DEV` in `public/script.js` is true only if `window.location.hostname` is exactly `localhost` or `127.0.0.1`. A `*.vercel.app` URL, preview URL or custom domain can never equal either string. There is no query parameter, stored flag or remote setting that turns it on. The button is created by script, so it is not in the HTML of a deployed page.

This is a convenience switch, not a security control: it grants no Firebase identity or data access. Server-side rules must still protect data and APIs.

### Limits of local testing

The discovery conversation and the reasoning activity work fully offline. The page never calls Gemini itself: only the server endpoint does (see "Gemini" below). The whole journey, including the report and its PDF, runs on the device.

The page still loads the Firebase SDK and other assets from the internet.

### Gemini (AI conversation)

**AI listens. AI understands. Rules score.** Gemini rewords the engine's questions and reads each answer into the engine's existing evidence lists. It never scores, ranks, picks a stream or suggests careers.

**How it fits together**

| Part | File | Job |
|---|---|---|
| Endpoint | `api/conversation.mjs` | The only route to Gemini. Thin wrapper |
| Server logic | `lib/conversation-server.mjs` | Sign-in, rate and size limits, prompts, timeouts, checking replies, clean logs |
| Shared rules | `public/engine/interpretation.mjs` | What a reading may contain, and the check every reading must pass |
| Adapter | `public/engine/conversation.mjs` | `createServerAdapter({ send })`, `interpretAnswer()`, `phraseQuestion()` |
| Interview | `public/engine/interview.mjs` | `answer({ text, interpretation })` checks the reading again and records it |

**What Gemini cannot do**

- **Change what evidence is worth.** A reading names evidence (positive or negative, clear or tentative, whose idea), but each question still decides how much it counts.
- **Make anything up.** Every item must quote the student's own words, belong to that question, and use an existing ID. Anything else is dropped.
- **Override a "no".** The rules read every answer too. A "no" found by either reading is kept, and a disagreement makes the evidence tentative.
- **Turn silence into evidence.** Nothing a student didn't mention is recorded.
- **Mistake a family's wish for the student's own.** That is recorded as the family's.
- **Set Science aside on low confidence.** Only a clear personal "no" does that.
- **Hide distress.** If either the word check or Gemini raises a concern, the interview pauses.

**When Gemini fails** (no key, an error, a timeout or an unusable reply), the student sees the engine's own wording and the rules read the answer, so nothing is lost or invented.

**Students' own words** are kept in memory in `interview.transcript()` for traceability. They are never in the profile, scores, report or PDF. Before an answer leaves the browser, the page removes the student's name; the server then removes phone numbers and email addresses.

**Settings** (server only, never with a browser prefix). Copy `.env.example` to `.env.local`, which Git ignores:

| Setting | Meaning |
|---|---|
| `GEMINI_API_KEY` | Required |
| `GEMINI_MODEL` | Optional. Default `gemini-3.8-flash` |
| `GEMINI_THINKING` | Optional. `low` (default) keeps replies at about 2–5 s; `off` for a model without a thinking setting |
| `FIREBASE_PROJECT_ID` | Optional. Defaults to the project in `public/script.js` |
| `CONVERSATION_LOCAL_NO_AUTH=1` | Local testing only. Lets the local test student use Gemini without signing in. It works only from this computer, to localhost, and never when `VERCEL_ENV` is `preview` or `production` |

**Who can call it.** Signed-in students send their Firebase ID token, which the server checks with Google's public keys. The rate limit is 80 requests per student per 10 minutes, but it is kept in each server instance's memory. A shared store such as Vercel KV would make it firm.

**Trying it locally**

1. Put `GEMINI_API_KEY` and `CONVERSATION_LOCAL_NO_AUTH=1` in `.env.local`.
2. Run `npm run dev` (or `npx vercel dev`).
3. Open http://localhost:8010/?ai=on and continue as the test student. Without `?ai=on`, the test student uses the offline mock as before.
4. Or run `node scripts/try-conversation.mjs` for a short synthetic conversation in the terminal.
5. `node scripts/validate-gemini.mjs` checks about 30 of Gemini's readings against the engine's rules, with synthetic answers. It uses real quota, so it is not part of `npm test`.

Gemini refuses a request deadline under 10 seconds, so the server sends none and cancels slow calls itself.

The same endpoint writes the career outlook on page 2 of the report (action `outlook`, career IDs only). Replies are checked by `public/engine/career-outlook.mjs`, and the local text is used whenever Gemini is slow or wrong. See `REPORT_TWO_PAGE_UPDATE.md`.

Never bring back the deleted `api/gemini.js`, which let anyone spend the project's credit. Never call Gemini or put a key in browser code. Tests check both. The old `GEMINI_KEY`, `GEMINI_KEY_CAREERS` and `GEMINI_KEY_REPORT` settings in Vercel are unused.

### Who may use the server endpoints

`/api/conversation`, `/api/stt`, `/api/tts` and `/api/report` accept only an **approved, phone-verified student** (`lib/auth.mjs`). `/api/report` saves the finished report for admins with a service account (`FIREBASE_SERVICE_ACCOUNT`; FIRESTORE_MIGRATION.md §9). Without that variable it refuses every save, so local development needs nothing extra:

- The page sends the student's Firebase ID token.
- The server checks the token's signature, issuer, audience, expiry and sign-in time, and that the student signed in with a phone number.
- The page also names the student's registration in `X-Registration-Id`. Several students may share one phone, and so one Firebase account, so each has their own registration, `sessionRequests/{id}` (FIRESTORE_MIGRATION.md §8). Without the header the request is refused.
- The server reads that registration from Firestore using the same token, so the security rules apply. It must belong to the signed-in account, and `status` must be `"approved"`. Pending, rejected and missing registrations are refused. Older registrations stored at `sessionRequests/{uid}` are named by the UID.
- Anything that cannot be checked is refused too (it fails closed). An approval is cached for at most a minute; a refusal for 5 seconds.
- **Allow all students** (the admin dashboard switch, stored in `settings/access`) admits students who register while it is on. Their request stays `pending`, with `autoAdmitted: true`, and the rules accept that mark only while the switch is on. The server lets in an `approved` request, or a `pending` one with `autoAdmitted`. A rejection always wins. Turning the switch off stops new admissions but does not undo earlier ones; turning it on does not admit students already waiting.
- `admin(req)` checks `admins/{uid}` separately. No endpoint uses it yet.
- Each endpoint has its own limit per phone account (shared by students who share a phone). These limits are in memory, per server instance.

The voice endpoints (`lib/speech-server.mjs`) accept only:

- `/api/stt`: `{ encoding, audio }`, up to about a minute of speech;
- `/api/tts`: `{ text }`, up to 1,200 characters.

The server fixes the language, model and voice, and sends the Google key in a header. The browser only ever gets a transcript or audio, or a short message it can show the student.

Locally, `CONVERSATION_LOCAL_NO_AUTH=1` lets the test student use all three endpoints, on this computer only.

### Voice is not ready for students

Typed chat is the default. Voice is optional and never starts by itself. When a student records an answer, the text appears in the message box, and nothing is sent until they check it and press send. The text is never sent to Gemini.

**Voice is still a launch blocker.** The recording itself goes to Google through `/api/stt`, and spoken questions use `/api/tts`. Both endpoints accept requests from anyone and have no rate limit (F-02), so they could be misused at your cost. Do not offer voice to students until both need a valid sign-in and have limits.

### Same answers, same cards

Career cards contain no randomness. Ties, variety cards and display order are settled by `answerFingerprint()` in `profile.mjs`, which is built only from sorted engine IDs for the student's answers. The random session ID only labels a profile. Two students who give exactly the same answers, including "Not sure yet" to everything, see the same cards.

### The conversation code

- `public/engine/interview.mjs` chooses questions, reads answers and decides when to stop. Questions are in `questions.mjs`, and typed-text matching is in `signals.mjs`.
- The conversation is a six-section journey (Discover, Get inspired, Imagine, Decide, Explore, Envision). Its order, cards and journey questions are in `public/engine/journey.mjs`, and `journey-evidence.mjs` builds the connected evidence shown in the summary. See `CONVERSATION_V2.md`.
- Students can tap cards, answer in their own words (typed or spoken), or both. A card stands for an option in the question's answer key and is sent as `interview.answer({ selected })`, so it counts exactly as the key says. Words are still read by `optionsFromText()` in `signals.mjs`, or by Gemini through the server. Journey cards (fields, challenges, how you learn) are sent as `journey` and never become scoring evidence.
- Card pictures are local files: original illustrations in `public/assets/cards/` (rebuild with `node scripts/build-card-art.mjs`) and licensed photographs in `public/assets/people/` (credits in `public/assets/CREDITS.md`). Only the page reads `public/visuals/manifest.mjs`; the engine never sees a picture.
- `public/engine/conversation.mjs` holds the adapter interface, the mock, the server placeholder and the checks on AI wording.
- `public/script.js` only draws the interview. Live students currently see the engine's own wording, because the server adapter is a placeholder until an authenticated endpoint exists (F-02).

The reasoning activity's questions are in `public/engine/aptitude-items.mjs`: a bank of 24, of which students see a fixed form of 10 (`FORM_IDS`). Its scoring is in `aptitude.mjs` and `profile.mjs`. If you change a question or the form, update `APTITUDE_CONTENT_REVIEW.md` as well. A test compares them.

The career cards are chosen in `select-cards.mjs`, worded in `exploration.mjs`, and described in `career-content.mjs`. That content is an unreviewed draft.

### The report and PDF

`report.mjs` builds one two-page report object from the profile, including the data for the aptitude graph and three charts. Careers the student chose (none to five) are optional. The page draws the object with small local SVG charts, and `pdf.mjs` writes the same object as a PDF of exactly two A4 pages, so the two always match. If the text cannot fit at a readable size, `pdf.mjs` throws instead of cutting anything off. See `REPORT_REDESIGN_UPDATE.md`. Nothing is uploaded or saved, and neither contains the student's name or contact details. A role model is named only if they are on the fixed list in `aspirations.mjs`. The PDF writer supports English text only.

The study-direction badge ("Strongly Suggested", "Moderately Suggested", or "Still Exploring" when there is none) and all its thresholds are in `study-direction.mjs`. Admins can still open reports stored by the older version, without their adverts or PDF.

Run all tests with `npm test`.

### Removing it

Delete `IS_LOCAL_DEV`, `addTestStudentButton`, `enterAsTestStudent`, the `if (IS_LOCAL_DEV)` line in `initOnboarding`, the `S.isTestStudent` checks, the `.dev-btn` and `.dev-banner` styles, and this section.
