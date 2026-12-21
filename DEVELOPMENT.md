# Local development

## OTP bypass (temporary)

On `localhost` or `127.0.0.1` only, the onboarding form shows **Continue as test student**. It lets you test the student flow without Firebase Phone OTP.

### Run it

    cd public
    python3 -m http.server 8000 --bind 127.0.0.1

Open http://localhost:8000, fill in every field with made-up values (10-digit phone), and click **Continue as test student**. The normal **Initialise Session** button (and Enter in the City field) still uses real OTP.

### What it does

- Validates the form, then replaces name, phone, email and city with fixed fake values. Age is kept.
- Skips OTP and the session request, and opens the conversation.
- Shows the banner "Local development mode — OTP bypassed".
- Does not sign in to Firebase and does not save the completed session to Firestore.

### Why it cannot run on a deployed site

`IS_LOCAL_DEV` in `public/script.js` is true only if `window.location.hostname` is exactly `localhost` or `127.0.0.1`. A `*.vercel.app` URL, preview URL or custom domain can never equal either string. There is no query parameter, stored flag or remote setting that turns it on. The button is created by script, so it is not in the HTML of a deployed page.

This is a convenience switch, not a security control: it grants no Firebase identity or data access. Server-side rules must still protect data and APIs.

### Limits of local testing

The discovery conversation and the reasoning activity work fully offline. No page code can reach Gemini: the old function, report and PDF have been removed. The whole journey, including the report and its PDF, runs on the device.

The page still loads the Firebase SDK and other assets from the internet.

### Gemini

The old public route, `api/gemini.js`, has been deleted. It let anyone on the internet spend the project's Gemini credit. Nothing in the app calls Gemini now.

A future live Gemini conversation must use a **new** server endpoint that checks the student's sign-in, limits how often it can be called, builds the prompt itself, and accepts only the fields in `public/engine/conversation.mjs`. Never bring back the deleted route, and never call Gemini or put a Gemini key in browser code. A test checks for both.

The `GEMINI_KEY`, `GEMINI_KEY_CAREERS` and `GEMINI_KEY_REPORT` settings in Vercel are no longer used. Removing them is a separate decision for the project owner.

### Voice is not ready for students

Typed chat is the default. Voice is optional and never starts by itself. When a student records an answer, the text appears in the message box, and nothing is sent until they check it and press send. The text is never sent to Gemini.

**Voice is still a launch blocker.** The recording itself goes to Google through `/api/stt`, and spoken questions use `/api/tts`. Both endpoints accept requests from anyone and have no rate limit (F-02), so they could be misused at your cost. Do not offer voice to students until both need a valid sign-in and have limits.

### Same answers, same cards

Career cards contain no randomness. Ties, variety cards and display order are settled by `answerFingerprint()` in `profile.mjs`, which is built only from sorted engine IDs for the student's answers. The random session ID only labels a profile. Two students who give exactly the same answers, including "Not sure yet" to everything, see the same cards.

### The conversation code

- `public/engine/interview.mjs` chooses questions, reads answers and decides when to stop. Questions, options and their signals are in `questions.mjs`, and typed-text matching is in `signals.mjs`.
- `public/engine/conversation.mjs` holds the adapter interface, the mock, the server placeholder and the checks on AI wording.
- `public/script.js` only draws the interview. Live students currently see the engine's own wording, because the server adapter is a placeholder until an authenticated endpoint exists (F-02).

The reasoning activity's questions are in `public/engine/aptitude-items.mjs`, and its scoring is in `aptitude.mjs`. If you change a question, update `APTITUDE_CONTENT_REVIEW.md` as well. A test compares them.

The career cards are chosen in `select-cards.mjs`, worded in `exploration.mjs`, and described in `career-content.mjs`. That content is an unreviewed draft.

### The report and PDF

`report.mjs` builds one two-page report object from the profile, including the data for the aptitude graph and three charts. Careers the student chose (none to five) are optional. The page draws the object with small local SVG charts, and `pdf.mjs` writes the same object as a PDF of exactly two A4 pages, so the two always match. If the text cannot fit at a readable size, `pdf.mjs` throws instead of cutting anything off. See `REPORT_REDESIGN_UPDATE.md`. Nothing is uploaded or saved, and neither contains the student's name or contact details. A role model is named only if they are on the fixed list in `aspirations.mjs`. The PDF writer supports English text only.

The study-direction badge ("Strongly Suggested", "Moderately Suggested", or "Still Exploring" when there is none) and all its thresholds are in `study-direction.mjs`. Admins can still open reports stored by the older version, without their adverts or PDF.

Run all tests with `npm test`.

### Removing it

Delete `IS_LOCAL_DEV`, `addTestStudentButton`, `enterAsTestStudent`, the `if (IS_LOCAL_DEV)` line in `initOnboarding`, the `S.isTestStudent` checks, the `.dev-btn` and `.dev-banner` styles, and this section.
