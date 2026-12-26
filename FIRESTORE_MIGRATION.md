# Firestore security migration

For whoever manages the Firebase project and deploys the app.

> **Do not deploy `firestore.rules` until this branch has been reviewed.** The app on this branch **no longer saves reports at all**. It makes them on the student's device, and the student can download a PDF. Deploying the rules therefore loses nothing, but staff will not see new reports until the server endpoint in [section 6](#6-still-to-build-server-endpoint-for-reports) exists.

Nothing in this repository deploys rules automatically. `firebase.json` is for local tests and is not linked to any Firebase project.

## 1. What the new rules do

| Data | Student | Admin (on the allowlist) | Anyone else |
|---|---|---|---|
| `sessionRequests/{id}`, one per student registration | Create new ones, as pending, with the phone number they verified (up to 50 per phone). Read and list only their own phone's. Never change or delete one | Read, list, approve, reject, delete. Cannot change the owner or the student's details | Nothing |
| `registrationCounts/{uid}` | Add 1 when registering a student (in the same write) | Read, list, delete (to reset the limit) | Nothing |
| `completedSessions` | Nothing | Read, list, delete. **Cannot create or edit** | Nothing |
| `settings/access` ("Allow all students") | Read only | Read, and change it with a recorded new version (`allowAll`, `updatedAt`, `updatedBy`, `version`). Cannot delete it | Nothing |
| Other `settings` documents | Nothing | Read and write | Nothing |
| `admins/{uid}` | Check only whether their own entry exists | Same | Nothing |
| Everything else | Nothing | Nothing | Nothing |

A person is an admin if, and only if, a document exists at `admins/{their UID}`. Emails are never checked. No browser can change this list, even an admin's.

## 2. What changes for users

| Situation | Before | After |
|---|---|---|
| Auto-approve | Could let students straight in, by having their own browser write "approved" | Replaced by **Allow all students** (admin dashboard switch, stored in `settings/access`). While it is on, a new student's request is still "pending" but marked `autoAdmitted`, which the rules accept only while the switch is on, and the server lets them in. Turning it on or off never changes an existing request. While it is off, an admin must approve every new student |
| Approved student signs in again | Sent a new request each time | After OTP, chooses their own registration under "Continue an earlier registration" and goes straight in, with the details first approved |
| Rejected student tries again | Could resubmit | Sees the rejection if they continue that registration. They can also register again as a new student, which needs a new decision (see section 8) |
| Two students sharing one phone number | The second replaced the first | Each student gets their own registration and their own decision. After OTP, the page asks who is using it. It never enters an earlier registration by itself |
| Non-admin logs in on the admin form | Dashboard opened | Blocked and signed out |
| Report saving | Browser wrote it, and any signed-in user could read all reports | **Not saved anywhere.** The report is made on the student's device, and they can download the PDF. Admins can still open older stored reports |

The app now also limits name (100 characters), city (150) and email (254), and accepts only whole-number ages from 10 to 20.

The local OTP bypass is unchanged and does not use Firestore.

## 3. Create the first admin

Do this in the Firebase Console, signed in as a project owner.

**Find the UID**

1. Open the correct project. Check the project name at the top.
2. Go to **Authentication → Users**.
3. Search for the admin's exact email address.
4. Check it is the right account: the email, the **Email/Password** provider, and a creation date you recognise. If you do not recognise the account, stop and investigate.
5. Copy the **User UID** using the copy button. Do not type it by hand.

A UID is not a password, but do not put it in the code, screenshots or public messages. Never ask anyone for their password or a login token to find it.

**Add the document**

1. Go to **Firestore Database → Data**, in the `(default)` database.
2. Choose **Start collection** and enter the collection ID `admins` (lowercase, plural).
3. For **Document ID**, paste the UID. **Do not use Auto-ID.**
4. Add one field, for example `note` (string) = `pilot admin`. Fields are for your reference only and do not affect access. Do not store an email or phone number.
5. Save. Check that the document ID matches the UID exactly, with no spaces.

Use one account per person, with a strong, unique password.

**Remove an admin:** delete their document. Setting a field such as `active: false` does **nothing**. Disable the account in Authentication too, and ask them to close any open dashboard.

## 4. Deployment order

**Before the day**

1. Review this branch.
2. In **Firestore → Rules**, copy the current rules to a private file as a record.
3. Check the `admins` collection. The current rules may have allowed others to write to it, so **delete any entry you did not create**.
4. Create the first admin (section 3).
5. Run `npm test` and `npm run test:rules`.
6. Rehearse steps 7 to 10 on a separate test Firebase project.

**On the day, at a quiet time, with steps 7 and 8 back to back**

7. Deploy the app. Until step 8 is done, admins may be locked out, because the old rules may not let them read their allowlist entry.
8. Paste `firestore.rules` into **Firestore → Rules** and publish. It can take a few minutes to apply everywhere.
9. Check all of these:
   - The admin can log in and see requests and reports.
   - A different email/password account is refused.
   - A test student can sign in, wait, be approved and enter.
   - The `admins` collection holds only the people you expect.
10. Ask anyone with the site already open to reload it.

**Afterwards**

11. Delete `settings/global`. Nothing uses it now.
12. Review old data. Students could previously approve themselves and edit any report, so **existing approvals and reports may not be genuine**. Existing approvals still work, so delete any you do not trust.

**If something goes wrong,** go back to the previous app version but **keep the new rules**. With the old app, admins can still work, but students see a false "could not submit" message even though their request was received. Do not restore the old rules, which expose every student's report.

## 5. Do not wait for the endpoint

Earlier versions of this guide offered a choice, because deploying the rules would have stopped reports being saved. This branch no longer saves them, so there is nothing to lose by deploying the rules. Waiting only keeps older student reports open to any signed-in user.

**Recommendation:** review this branch, then deploy the app and rules together as described in section 4.

## 6. Still to build: server endpoint for reports

Reports must be saved by the server, not the browser. A browser cannot prove a report is genuine. The endpoint should:

1. Accept a request only with a valid Firebase ID token, and verify it with the Admin SDK.
2. Take the student's UID **from the token**, never from the request body.
3. Check that the student's registration, `sessionRequests/{id}`, belongs to that UID and is approved. Several students can share one UID (section 8).
4. Validate every field's type and size, and recalculate scores where possible.
5. Save with the Admin SDK and a server timestamp. Retrying must not create duplicates.
6. Tell the student clearly if saving failed.

It needs a Firebase service account stored as a secret in Vercel, never in the repository or any file in `public/`. The Admin SDK bypasses these rules, so the endpoint must do its own checks.

The old `saveSessionToAdmin()` has been removed, so the app needs a new call to this endpoint. Ask for the student's and parent's consent before storing anything. Keep `allow create, update: if false` in the rules.

**These rules do not protect the API.** `/api/stt` and `/api/tts` still accept requests from anyone, and an unapproved person could call them directly. That is a separate fix (F-02). The old public `/api/gemini` route has been deleted.

## 7. Running the rules tests

Needs Node 22 or later and Java 25 or later.

    npm --prefix tests/firestore install   # first time only, about 470 MB
    npm run test:rules

The tests use a local emulator and a made-up project ID that cannot reach live Firebase. The tools are in their own folder so Vercel does not install them with the site.

## 8. One registration per student (several students on one phone)

**The problem it fixes.** Firebase gives a phone number one account (UID), and the app stored one request per UID at `sessionRequests/{uid}`. When a team member registered a student who had no phone, and later verified the same number again for someone else, the app showed the earlier student's name and details and used their approval.

**Now:**

- Each student registration is its own document, `sessionRequests/{id}`, where `{id}` is 20 random letters and digits. It stores `registrationId` (the same ID) and `uid` (the phone account that made it). The phone number must still be the one verified by OTP.
- After OTP, if the phone has earlier registrations, the page asks **Who is using CuriousAI now?** The default is a new registration with the details just typed. An earlier registration is used only if someone picks it.
- The page tells the server which registration it is using (`X-Registration-Id`). The server checks that it belongs to the signed-in phone and reads that registration's own decision. One student's approval never admits another, and without the header nobody is let in.
- Admins decide each registration separately, as before. "Allow all students" marks only the registration being created.
- `registrationCounts/{uid}` counts a phone's registrations, so one OTP cannot create them without limit. The limit is 50. To allow more, delete that phone's counter document in the Firebase Console.

**What is not separated.** Everyone who can receive the phone's OTP signs in as the same Firebase account, and can see and continue any registration made with that phone. The app cannot tell them apart beyond what they choose on screen. This is the same trust as before: the phone is the proof. The list shows only name, city, date and status.

**Nothing is stored about the conversation or report**, now or before, so "continue" resumes a registration and its approval. The conversation starts again.

**Existing data.** Nothing is moved or deleted. Requests stored at `sessionRequests/{uid}` keep working: they appear in the list as an earlier registration, the server accepts them when the page names them, and admins decide them as before.

**Deploy order** (rehearse on a test project first):

1. Run `npm test` and `npm run test:rules`.
2. Publish `firestore.rules`. It accepts both the old page's one request per UID and the new page's registrations, so the live page keeps working.
3. Deploy the app straight after.
4. With Firebase test phone numbers on a preview or test project, check: two students on one number get separate requests; approving one does not let the other in; a returning student can continue their own; Allow All on and off.
5. A day later, remove the `TRANSITION ONLY` line from the `sessionRequests` create rule, run `npm run test:rules`, and publish again. Until then, an old page left open can still create a request at `sessionRequests/{uid}` (once per phone, as before).

**Decision for you: rejected students.** A rejection now applies to one registration. Someone with the same phone can register again as a new student, and while "Allow all students" is on, that new registration is admitted automatically. Before, a rejection blocked the whole phone until an admin deleted it. If a rejection should also stop automatic admission for that phone, that is a small further change (a flag on the phone's counter that the rules check).
