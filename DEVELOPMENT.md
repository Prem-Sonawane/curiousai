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

The discovery conversation and the reasoning activity work fully offline. A test student never reaches Gemini: the conversation uses a mock adapter, and `gemini()` refuses to run. For every student, the journey currently ends after they rank five career cards. The older Gemini report is still in the code but is no longer started.

The page still loads the Firebase SDK and other assets from the internet.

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

Run all tests with `npm test`.

### Removing it

Delete `IS_LOCAL_DEV`, `addTestStudentButton`, `enterAsTestStudent`, the `if (IS_LOCAL_DEV)` line in `initOnboarding`, the `S.isTestStudent` checks, the `.dev-btn` and `.dev-banner` styles, and this section.
