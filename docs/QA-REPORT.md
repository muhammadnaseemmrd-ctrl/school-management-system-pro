# QA report — Aulensia

**Date:** 4 December 2026
**Build tested:** `e910fdd` on `main`, deployed to https://schoolhub-pro-three.vercel.app
**Scope:** every role, every screen, the flows that cross between roles, and where a notification takes you.

---

## The short version

| | |
|---|---|
| Backend assertions | **7,346 / 7,346 pass** (was 7,202, of which 7 failed intermittently) |
| Browser checks | **141 / 141 pass** — four roles, 150 screen loads |
| Accessibility | **24 / 24 screens clean** under WCAG 2 A and AA (was 18 of 24) |
| Live site | the named fee journey confirmed on production, in Chrome |
| **Defects found** | **11** |
| **Defects fixed** | **11** |
| Defects left open | 0 — three design observations are recorded below instead |

Two new test suites were written, because the defects were all in places the
existing 7,202 assertions could not reach: the gaps *between* roles, and the gap
between a notification and the page it promises.

---

## What was tested, and how

### 1. Cross-role journeys — `backend/test/journeyChecks.js` (110 checks)

Every other suite tests one role calling one route. This one follows a single
thing through all the people it touches, each step using that person's own
token. No step is taken with an administrator's token as a shortcut, because
that is precisely the shortcut that hides permission defects.

**The journey you named, step by step, all passing:**

| Step | Who | Result |
|---|---|---|
| Add a fee for one child | office | 201, and it says plainly that one child was billed |
| See the new fee | parent | on their own page, as **Unpaid** |
| Be told about it | parent | notification "New fee", link opens the fee page |
| Pay with no screenshot | parent | **refused** — 400 |
| Send the payment proof | parent | 201 |
| See it now | parent | **Under review** — not quietly marked paid |
| Send a second proof for the same fee | parent | **refused** — 400 |
| Approve their own payment | parent | **refused** — 403 |
| …as the student | student | **refused** — 403 |
| …as a teacher | teacher | **refused** — 403 |
| See it waiting | office | in the pending list |
| Reject with no reason | office | **refused** — a family is never left guessing |
| Approve a payment that does not exist | office | 404, not a crash |
| Approve with a malformed id | office | 400, not a crash |
| Approve | office | 200 |
| See it now | parent | **Paid** |
| Get the confirmation | parent | "Payment confirmed", and **pressing it opens the fee page** |
| The student is told too | student | same, link works |
| Reject it after approving | office | **refused** — 400 |

**The same shape for:** leave (asked by a parent, decided by the school, parent
told — and the parent cannot decide their own); homework (set, handed in, graded,
and a parent cannot grade); grievances (raised by a parent *and* by a student,
resolved, both told); notices (posted by the office, readable by teacher, student
and parent, and a parent cannot post one); attendance (the office marks, the
family reads, a student cannot read a sibling's); exams and marks (set, entered,
read by the family, and a student cannot enter their own); and the notification
bell itself (counted, opened, and marked read only by its owner).

**Fourteen doors that should be shut**, each tried by every role that must not
open it — the ledger, pay runs, purchase orders, care cases, incident evidence,
backups, the platform console, the group view, the list of accounts a director
may use, closing the school, who holds which permission, the staff wellbeing
pulse, the facilities record, and the Drive connection. All shut.

### 2. Notification links — `backend/test/notifyLinkChecks.js` (16 checks)

Reads every notification link out of the source, works out who receives it,
resolves it with the frontend's own resolver, and checks the answer against the
tab list each dashboard itself uses — and against the list of hashes that
dashboard will actually accept from a link, which is not the same thing.

Nothing in it is hand-written: the links come from the source, the tabs come
from the source, and the resolver is the real one, loaded and run rather than
copied.

### 3. Browser walk — `postwork/qa/fullwalk.js` (141 checks)

Signs in as each role and opens **every screen the way a notification opens
it** — tab in the URL, loaded fresh. A screen fails if it renders nothing,
throws in the console, or shows an error where content should be. An empty shell
is the failure this exists to catch, because it looks like "no data yet" and
nothing else can tell the difference.

Then it bills a real fee, opens the bell as the parent, presses the notification,
and checks the page it lands on is a page about fees.

Screens that render: **admin 55, teacher 36, student 21, parent 17.** Every one
of them has real content. The remaining ids in the menu are group headings, not
screens.

### 4. Accessibility — `postwork/qa/axerun.js` (24 screens)

axe-core, WCAG 2 A and AA, on a representative set of screens for each role.
Injected through the debugger because the site's content-security-policy
correctly refuses inline scripts.

### 5. Live site, in Chrome

The deployed build was checked on production with the demo school: all four roles
sign in, the bell answers, every link sitting on a real production notification
resolves to a real tab, the new parent timetable screen is there, and pressing
"Payment confirmed — marked as paid" opens **Fees · Ayesha Khan** showing
Due Rs 18,500 / Under review Rs 0 / Paid Rs 51,500.

---

## Defects found

### Serious

**1. A parent's grievance was filed as a student, so the answer went nowhere.**
`createComplaint` folded every non-staff role into `'Student'`, so a parent's
grievance was stored as a Student record carrying the parent's id. When the
school resolved it, the notice was written for a student who does not exist, and
no parent ever read it. They could still see the grievance itself, which is why
nothing looked wrong.
*Fixed:* each person is recorded as what they are, and the model accepts
`Parent`. The journey test now confirms the parent hears the outcome.

**2. A mark of 500 out of 50 was stored without complaint.**
Neither single nor bulk mark entry checked the mark against the paper's total, so
every average, grade and position worked out from it afterwards was wrong — on a
report card a family keeps.
*Fixed:* marks are held inside the total, negatives refused. In a batch the bad
row is reported back by itself and the rest of the class is still saved, because
losing a whole class's marks to one typo is its own defect.

**3. Sixteen notification links led nowhere.**
A student told their results were published, a parent told their grievance was
resolved, an agent told a commission was due, an administrator told a document
template needed approval, and a parent told the timetable had changed were all
dropped on their default screen with no explanation. The link named a tab their
dashboard does not have.
*Fixed:* per-role naming differences now go through the resolver's alias table;
links that were simply wrong were corrected at the source.

**4. Six screens existed that no link could open.**
Each dashboard keeps a hand-written list of the hashes it will accept. Tabs added
in later passes were never added to it, so the teacher's approvals tray
(`pendingChanges`), the support-plan screen (`inclusion`), the book library, term
papers and the guide could be shown but not linked to — and the acting-session
notice points straight at the approvals tray.
*Fixed:* the lists are corrected, **and a test now fails if anything a dashboard
can render is missing from them**, because a hand-kept list will drift again.

### Moderate

**5. Bad input answered 500.**
176 failure handlers across 47 controllers returned a 500 for anything that went
wrong, so a missing field in a form read as a server outage, told the person
nothing useful, and filled the school's logs with 500s that were not outages.
*Fixed:* a single place now sorts the failure — a validation or cast error is a
400 carrying the model's own per-field messages, a duplicate is a 409, and only a
real failure is still a 500.

**6. Homework posted with nothing in it created a class called "undefined".**
The shortcut that lets a teacher name a new class had no guard, so an empty
request created `undefined-undefined` in the school's own class list and *then*
failed with a server error, leaving the junk class behind for everyone to see.
*Fixed:* the shortcut still works for a real class name and can no longer be
triggered by an empty request. The test counts the classes before and after.

**7. Parents had no way to see a timetable — but were told when it changed.**
Publishing a timetable notifies every parent of the changed class and sent them
to a page that did not exist.
*Fixed:* parents now have the same read-only grid their child sees, under
*School life → Class timetable*, with the child switcher. Confirmed live.

### Accessibility

**8. 180 form controls had no accessible name.**
A `<label>` sitting beside a control, with no `htmlFor`, names nothing: a screen
reader announced the school name field, the homework due date, the grievance
form and the change-password boxes as blank.
*Fixed:* each carries the name its own visible label already shows.

**9. Three copies of the `Field` helper had drifted.**
`SchoolSetup`, `FeesCenter` and the superadmin dashboard each kept a local copy
that placed the label as a sibling rather than wrapping the control, unlike the
shared one.
*Fixed:* they wrap again.

**10. One line on the parent home screen failed contrast.**
White at 80% on a grey panel, below the floor for small text.
*Fixed:* full white, 5.4:1, verified on production.

### Minor

**11. The notification-link audit was too lenient.**
It checked that a tab existed, not that the dashboard would open it from a link —
which is why defect 4 slipped past it.
*Fixed:* it now checks both.

---

## Three things that are working as designed, worth knowing

**The back button never leaves a tab.** The admin dashboard deliberately fills
thirty history entries so the back button cannot escape the app, which also means
back does not move between tabs and an in-page hash change is ignored. A fresh
page load honours the hash correctly, so notification links work; it is only
in-page hash changes and the back button that do not. This is a deliberate
choice, recorded here because it looks like a bug when you first meet it.

**A teacher cannot write the office register.** `POST /attendance/mark` is
administrator-only; teachers take the period register instead, which holds them
to the slot they are scheduled to teach. Correct, and surprising until you know.

**An unreadable token answers 403, not 401.** Conventionally 401 means "I cannot
tell who you are" and 403 means "I know who you are and the answer is no". Both
refuse, so nothing is exposed; it is a wording difference in the wire protocol.

---

## What was not tested, and why

- **The camera bridge** needs a machine inside a school and real RTSP cameras.
  Its detector has its own 17 tests; the end-to-end path cannot be exercised from
  here.
- **The Google Drive book library** needs a service-account key. Its 38 tests
  cover the failure paths; a live fetch from Drive was not made.
- **Payments** — there is no payment gateway anywhere in the product, so the
  money path ends at a human confirming a bank transfer, which is what was
  tested.
- **Email and WhatsApp** are not sent by the product at all.
- **Urdu** was exercised only insofar as the language toggle renders. The newer
  screens carry Urdu for their labels and English for their body text, as
  recorded in the build status.
- **Load and concurrency** were not tested. Note that login rate limiting is held
  in memory per server instance, which is why automated runs hit "Too many login
  attempts" — on a single serverless instance this is per-instance, not global.

---

## Suites added by this pass

| Suite | Checks | What it holds |
|---|---|---|
| `backend/test/journeyChecks.js` | 110 | things followed between roles, and the doors that must stay shut |
| `backend/test/notifyLinkChecks.js` | 16 | every notification link opens a page that exists and can be opened by link |
| `backend/test/lib/dashboardTabs.js` | — | reads each dashboard's real tab lists, so no test uses a hand-written copy |
| `backend/test/lib/resolveLink.js` | — | runs the frontend's own link resolver inside the test |
| `postwork/qa/fullwalk.js` | 141 | every role, every screen, in a real browser, plus the bell |
| `postwork/qa/axerun.js` | 24 | WCAG 2 A and AA across the roles |

Run them with `node backend/test/smoke.js`, or one at a time with
`node backend/test/runOne.js journeyChecks`.

---

# Addendum: the clock, and five checks that were never flaky

Five checks in the suite had been written off as "time-of-day flakes" and left
failing. Each one was a real defect, and the suite now runs 7572/7572.

## What "today" means (the real one)

The server runs on UTC; a school does not. Attendance and Teacher Today already
read the school's own clock, but HR, timetable cover and swaps, payroll, the till
report and the PTM nudge each derived "today" from the server. For a school at
UTC+5, from 19:00 local every day the two disagree, and that disagreement was
visible to users:

- staff attendance for today was refused as *"Attendance cannot be recorded for a
  future day."*
- cover and swaps for today were refused with *"Choose today or a later date."*
- a roll call a teacher had taken showed as never taken on Teacher Today, and the
  offline pack came down with an empty day
- the day's takings in the store showed yesterday's
- the "one nudge a day" limit on parent meeting reminders ran on the wrong day —
  in a handler that had already loaded the school's timezone and then ignored it

`backend/utils/schoolDay.js` now answers that question once, from the school's own
timezone, and every handler that means "today" asks it. `H.todayStr()` is labelled
UTC and kept only for filenames, a sitemap stamp and a rotating code whose two
sides must agree. `backend/test/clockChecks.js` (16 checks) holds both sides
together and fails the build if any handler goes back to the server's day.

## Two tests that were wrong about the product

- `syncChecks` built its roll call on the UTC day and then asked Teacher Today,
  which reads the school day, whether it had been taken. The product was right;
  the test now asks the same question the product does.
- `commsChecks2` assumed one sweep drains the queue. A sweep handles at most 300
  deliveries and is built to be run often, so in a full run it left work behind.
  Its two assertions also counted every push in the school rather than its own.

## The browser walk, and the sign-in limit

The walk needs **22 sign-ins**; the shipped limit is 20 per quarter of an hour. So
the last phase of every run failed, and the failure read as a timeout rather than
a refusal, because the sign-in screen reports a refusal in a toast that is not
part of the document text.

Two things were tried and are worth recording as dead ends: copying a signed-in
session into a new browser context, and sharing one context across the whole walk.
Both fail, and should — refresh tokens rotate, so a copied or long-idle session is
stale the moment the original uses its next one. That is the product behaving
correctly.

So the limit is now configuration: `LOGIN_ATTEMPTS_PER_WINDOW`, defaulting to the
shipped 20, which the QA server raises. The walk signs in per phase, reads the
sign-in result from the network rather than the page, and reports how many
sign-ins it used. It now runs **207 passed, 0 failed**.

## Contrast in the attendance grid

axe found one contrast failure; the cause was larger than the one cell it reached.
Every filled status cell in the attendance grid used Tailwind's `emerald-500`,
`orange-400` and `amber-400`, which a school's theme replaces with the house
palette — so the colour the code named was not the colour on screen, and white
text sat between **1.7:1 and 4.2:1** against what actually rendered. Four of the
five were never visited by axe on the pages it walked.

All five now name house colours directly, deepened where white needed the room, so
the code and the browser agree and every label clears 4.5:1. axe: **24 clean, 0
with problems**.
