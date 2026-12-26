# Firestore security migration

For whoever manages the Firebase project and deploys the app.

> **Do not deploy `firestore.rules` until this branch has been reviewed.** Reports are saved by the server endpoint `/api/report` into `studentReports` ([section 9](#9-student-reports-saved-by-the-server)). Saving is **on**. It needs `FIREBASE_SERVICE_ACCOUNT` in Vercel and these rules published; until both are in place, no report is stored, and the admin dashboard says so in a red banner.

Nothing in this repository deploys rules automatically. `firebase.json` is for local tests and is not linked to any Firebase project.

## 1. What the new rules do

| Data | Student | Admin (on the allowlist) | Anyone else |
|---|---|---|---|
| `sessionRequests/{id}`, one per student registration | Create new ones, as pending, with the phone number they verified (up to 50 per phone). Read one their phone made. Never list, change or delete one | Read, list, approve, reject, delete. Cannot change the owner or the student's details | Nothing |
| `studentReports/{registrationId}` | Nothing, not even their own | Read and list. **Cannot create, edit or delete** | Nothing. Only `/api/report` writes, with a service account |
| `registrationCounts/{uid}` | Add 1 when registering a student (in the same write) | Read, list, delete (to reset the limit) | Nothing |
| `completedSessions` (older app version) | Nothing | Read, list, delete. **Cannot create or edit** | Nothing |
| `settings/access` ("Allow all students") | Read only | Read, and change it with a recorded new version (`allowAll`, `updatedAt`, `updatedBy`, `version`). Cannot delete it | Nothing |
| Other `settings` documents | Nothing | Read and write | Nothing |
| `admins/{uid}` | Check only whether their own entry exists | Same | Nothing |
| Everything else | Nothing | Nothing | Nothing |

A person is an admin if, and only if, a document exists at `admins/{their UID}`. Emails are never checked. No browser can change this list, even an admin's.

## 2. What changes for users

| Situation | Before | After |
|---|---|---|
| Auto-approve | Could let students straight in, by having their own browser write "approved" | Replaced by **Allow all students** (admin dashboard switch, stored in `settings/access`). While it is on, a new student's request is still "pending" but marked `autoAdmitted`, which the rules accept only while the switch is on, and the server lets them in. Turning it on or off never changes an existing request. While it is off, an admin must approve every new student |
| Student verifies their phone again | Sent a new request each time | **Always a new registration**, with the details just typed. It needs its own decision: an admin's approval, or "Allow all students" being on. Earlier registrations are never shown or reused |
| Rejected student tries again | Could resubmit | The rejection applies to that registration. A new OTP makes a new registration, which needs a new decision (see section 8) |
| Two students sharing one phone number | The second replaced the first | Each student gets their own registration, decision and report |
| Non-admin logs in on the admin form | Dashboard opened | Blocked and signed out |
| Report saving | Browser wrote it, and any signed-in user could read all reports | Saved by the server for that registration, readable only by admins, under **Generated Reports → 2027 Admissions** on the dashboard (section 9). Needs `FIREBASE_SERVICE_ACCOUNT` in Vercel. Admins can still open older stored reports |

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

## 6. Server endpoint for reports

Built: `/api/report`, described in [section 9](#9-student-reports-saved-by-the-server). It replaces the plan that was here.

## 7. Running the rules tests

Needs Node 22 or later and Java 25 or later.

    npm --prefix tests/firestore install   # first time only, about 470 MB
    npm run test:rules

The tests use a local emulator and a made-up project ID that cannot reach live Firebase. The tools are in their own folder so Vercel does not install them with the site.

## 8. One registration per student (several students on one phone)

**The problem it fixes.** Firebase gives a phone number one account (UID), and the app stored one request per UID at `sessionRequests/{uid}`. When a team member registered a student who had no phone, and later verified the same number again for someone else, the app showed the earlier student's name and details and used their approval.

**Now:**

- Each student registration is its own document, `sessionRequests/{id}`, where `{id}` is 20 random letters and digits. It stores `registrationId` (the same ID) and `uid` (the phone account that made it). The phone number must still be the one verified by OTP.
- **Every OTP verification creates a new registration**, with the details just typed. The page never looks up, shows or reuses an earlier registration, and nothing from one (name, age, email, city, status, approval or `autoAdmitted`) is copied. The "Who is using CuriousAI now?" screen of the first version of this change has been removed, and phones can no longer list their registrations.
- The page tells the server which registration it is using (`X-Registration-Id`). The server checks that it belongs to the signed-in phone and reads that registration's own decision. One student's approval never admits another, and without the header nobody is let in.
- Admins decide each registration separately, as before. "Allow all students" marks only the registration being created.
- `registrationCounts/{uid}` counts a phone's registrations, so one OTP cannot create them without limit. The limit is 50. To allow more, delete that phone's counter document in the Firebase Console.

**What is not separated.** Everyone who can receive the phone's OTP signs in as the same Firebase account. The page only ever uses the registration it has just created, but someone with the phone and technical skill could read or use another registration made with that phone, if they knew its random ID. The app cannot tell them apart: the phone is the proof, as before. They still cannot read any saved report.

**Existing data.** Nothing is moved or deleted. Requests stored at `sessionRequests/{uid}` are kept, appear in the admin dashboard and can be decided as before. The page no longer uses them: verifying that phone again makes a new registration.

**Deploy order** (rehearse on a test project first):

1. Run `npm test` and `npm run test:rules`.
2. Publish `firestore.rules`. It accepts both the old page's one request per UID and the new page's registrations, so the live page keeps working.
3. Deploy the app straight after.
4. With Firebase test phone numbers on a preview or test project, check: verifying the same number twice gives two separate pending requests; approving one does not let the other in; Allow All on admits each new registration on its own, and off makes each wait.
5. A day later, remove the `TRANSITION ONLY` line from the `sessionRequests` create rule, run `npm run test:rules`, and publish again. Until then, an old page left open can still create a request at `sessionRequests/{uid}` (once per phone, as before).

**Decision for you: rejected students.** A rejection now applies to one registration. Someone with the same phone can register again as a new student, and while "Allow all students" is on, that new registration is admitted automatically. Before, a rejection blocked the whole phone until an admin deleted it. If a rejection should also stop automatic admission for that phone, that is a small further change (a flag on the phone's counter that the rules check).

## 9. Student reports, saved by the server

**What is saved.** When a student's report is shown, the page sends the report, exactly as built and shown, to `POST /api/report`. The server stores it at `studentReports/{registrationId}`, one document per registration:

| Field | From |
|---|---|
| `report` | The whole report as JSON: overview, stream recommendation and confidence, the three charts' data, aptitude results, the five career cards and every other section of the two pages |
| `registrationId`, `uid` | The checked registration and the signed-in phone account |
| `name`, `age`, `city`, `email`, `phone`, `registrationCreatedAt` | The registration, **read by the server from Firestore**. Nothing the browser says about the student is stored |
| `stream`, `streamId`, `confidence`, `careers` | Copied from the report, for the admin list |
| `createdAt`, `updatedAt`, `saveCount`, `reportVersion` | Set by the server |

**Checks, on every save:**
- Firebase ID token verified (signature, project, expiry), phone sign-in only.
- The registration named in `X-Registration-Id` must belong to that phone account and be approved, or admitted by "Allow all students" and not rejected. The server reads it with the student's own token, so the rules apply, then reads it again as the service account to copy its details.
- The body may hold only `report`, in the shape the engine builds, up to 200 KB, with limits on text length, nesting and list sizes.
- Limit: 20 saves per phone account in 10 minutes, per server instance.

**Duplicates.** One document per registration. A repeat (a double tap, a retry, or the student changing their careers and seeing a new report) updates that document: the latest report is kept, `createdAt` stays, `saveCount` goes up. Refreshing the page ends the session; signing in again makes a new registration, which gets its own report.

**Who can read.** Only admins, on the dashboard under **Generated Reports**, which has two folders. **2027 Admissions** lists every report saved here; **2026 Admissions** lists the older `completedSessions` records. The folder comes from where a record is stored, never from today's date. Older records without a completion date are marked "Needs review" instead of being filed silently. Nothing is copied or written to sort them. Each folder lists date, name, age, city or school, phone, recommended stream and report status, with search, filters and sorting. Clicking a row opens the report for that registration ID, drawn with the same code and styles the student saw, with the same PDF download. Every registration, with or without a report, is listed under **Session Request History**. Students cannot read any report, not even their own. No browser can write or delete one.

**Not covered.**
- Reports from before this change were never stored and cannot be recovered. Those registrations show "Not completed".
- The report is built in the student's browser. The server checks its shape, not that its contents came from real answers, so a student with technical skill could save a made-up report for their own registration.
- Records in `completedSessions` from the previous app version are untouched, in "2026 Admissions".
- A later admissions cycle (2028) needs a rule for telling it apart from 2027. The simplest is for `/api/report` to store an `admissionYear` field. The dashboard already reads that field if present, and flags any year other than 2027 for review.

### If reports do not appear in the admin dashboard

Saving is on (`REPORT_SAVING.enabled = true`), and the report page tells students their report is stored. A student never sees a failed save, so check here:

1. **The red banner at the top of the admin dashboard.** On every open and Refresh, the dashboard asks `/api/report` (admins only) whether it can store reports, and shows what is wrong:
   - "FIREBASE_SERVICE_ACCOUNT is not set in Vercel", or "is not a valid service account key": do steps 2 to 4 below, then redeploy. A Vercel variable takes effect only after a new deployment.
   - "Google refused the service account key": create a new key and replace the variable.
   - "the service account is not allowed to write to Firestore": give it the **Cloud Datastore User** role in this project.
   - "Saved reports (2027 Admissions) could not be loaded: access was refused": publish the current `firestore.rules`.
2. **Vercel → Logs**, function `/api/report`: every save logs one line, for example `{"endpoint":"report","status":503,"code":"no_service_account","reason":"missing"}`. A code of `created` or `updated` means the report was stored. No report contents or student details are logged.
3. **The student's browser console** shows `Report not saved:` with the HTTP status and a short code.
4. A report that failed to save is not stored anywhere. If the student's page is still open, going back to the careers and continuing to the report again saves it. Otherwise the session has to be taken again, which makes a new registration. Once the setting is fixed, new reports appear in **Generated Reports → 2027 Admissions** within seconds.

### Deployment steps (do not skip the rehearsal)

**Before the day**

1. Review the branch. Run `npm test` and `npm run test:rules`.
2. In Google Cloud Console → IAM, create a service account for this project only, for example `curiousai-reports`, with the role **Cloud Datastore User** and nothing else.
3. Create a JSON key for it. Do not save it in the repository or share it.
4. In Vercel → Project → Settings → Environment Variables, add `FIREBASE_SERVICE_ACCOUNT` with the whole JSON key as the value, for **Production** and **Preview**, marked sensitive. Then delete the downloaded key file.
5. Rehearse steps 6 to 8 on a separate test Firebase project, with its own service account.

**On the day, back to back**

6. Publish `firestore.rules` (Firestore → Rules). It adds `studentReports` (admins read; nobody writes from a browser) and removes the phone's permission to list its registrations, which the new page no longer uses.
7. Deploy the app.
8. On a preview deployment, with Firebase test phone numbers:
   - Verify the same number twice: two new pending registrations, and no picker screen.
   - Approve one: only that one gets in. Turn Allow All on: a third verification is admitted at once; turn it off: the next one waits.
   - With saving switched on (after the wording change), finish a report for two registrations on the same number. Both appear in Generated Reports → 2027 Admissions, each opening its own report. Finish one again: still one row.
   - Check that `/api/report` without a sign-in returns 401.

**If something goes wrong:** remove `FIREBASE_SERVICE_ACCOUNT` from Vercel and redeploy. Saves then fail with "not configured", the student sees no difference, and nothing else changes. Keep the new rules.

**To rotate the key:** create a new key for the service account, replace the Vercel variable, redeploy, then delete the old key in Google Cloud.
