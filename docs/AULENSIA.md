# Aulensia — complete product reference

A multi-tenant management system for schools, colleges, universities, coaching academies and
training institutes. One deployment serves many institutions; each one sees only its own data.

This document is the whole product: every feature, the tables behind it, and how the people who log
in are connected to each other and to the records. It is written from the code, not from a plan —
where the code and an older plan disagree, the code is what is described here.

| | |
|---|---|
| **Repository** | `muhammadnaseemmrd-ctrl/school-management-system-pro`, branch `main` |
| **Live** | https://schoolhub-pro-three.vercel.app |
| **Backend** | Express on a single Vercel serverless function, 60s limit |
| **Database** | Neon Postgres, reached through a Mongoose-compatible shim (`lib/pgdoc`) |
| **Frontend** | Vite + React 18, Tailwind 3, react-router-dom 6, Redux for auth |
| **Size** | 293 models · 94 controllers · 70 route files · 59 test suites · 7,202 assertions |

---

## 1. What the product is for

A school runs on a few hundred small decisions a day: who is here, who may collect which child, who
owes what, who is covering period four, which chapter the class has actually reached. Most systems
store those decisions. The design goal here is narrower and harder: make the record of a decision
match what really happened, and make it hard for one person acting alone to quietly change it.

Three ideas run through everything:

**Separation of duties.** The person who prepares something is not the person who approves it. This
is not a feature of the accounting module — it is enforced in payroll, procurement, store refunds,
stock counts, document templates, bank-detail changes, grade changes, journals, budgets, month-end
close and reconciliation. A school with a single administrator may approve its own work, and the
record says so, so an auditor can see where the control was thin.

**Least privilege, with a door.** Nobody holds a sensitive permission permanently just because of
their job title. A nurse, a librarian, a counsellor, a dispatcher, a purchasing officer and a
safeguarding lead each need a scoped, time-limited grant. Two permissions have a break-glass path
for emergencies, and every use of it is recorded and must be reviewed by someone else.

**The record survives the edit.** Issued documents never change — a mistake is revoked and
reissued. Attendance corrections keep the original. Deleting is almost always closing. An approved
change carries who approved it and when.

---

## 2. Architecture

```
Browser (Vite/React SPA)
        │  JWT in Authorization header
        ▼
api/index.js ──▶ server.js (Express)
        │
        ├─ middleware/auth.js        decode token → load the person → set req.user
        │                            ├─ school closed? → blocked
        │                            └─ acting session? → rules before anything else
        ├─ middleware/institutionGate  does this kind of institution have this screen?
        ├─ routes/*.js (70 files)      → controllers/*.js (94 files)
        └─ models/*.js (293)         → lib/pgdoc → Neon Postgres
```

### `lib/pgdoc`

The project was written against MongoDB and later moved to Postgres without rewriting 94
controllers. `lib/pgdoc` is a shim that accepts the Mongoose API — `Schema`, `model`, `findOne`,
`findByIdAndUpdate`, `populate`, `aggregate`, `index` — and stores each model as a Postgres table
with a `jsonb` document column plus real columns for the fields that get indexed or queried.

Consequences worth knowing:

- Model code reads exactly like Mongoose, so the 293 model files are portable either way.
- `_id` values are 24-character hex strings, as in Mongo.
- Indexes declared with `schema.index(...)` become real Postgres indexes.
- There are no cross-table transactions. Anything that must not half-happen is written as one
  document, or is made idempotent and retried.

### One function, no background workers

The whole backend is a single serverless function with a 60-second ceiling. Nothing can be a
long-running job. Work that would normally be a worker is instead:

- **a cron route** (`/api/cron/*`) called on a schedule, which does a bounded slice of work per call
  and records where it stopped;
- **an on-premises agent** that the school runs itself, which polls for instructions and posts
  results back (this is how cameras and attendance devices work — see §13);
- **a sweep** that is safe to run twice, because the second run notices the first one's work.

### Frontend constraints that bite

- `frontend/postcss-aulensia.js` rewrites hex colours at build time so each school's theme applies.
  A colour that must not change — a bank logo's background, a status pill in a printed document —
  has to be an inline style, and any keyframes or print stylesheet must contain no hex at all.
- Urdu translation (`i18n/ur.js`) matches whole text nodes. A string built by concatenation will not
  translate. `data-no-i18n` opts an element out.

---

## 3. Who logs in

Seven separate identity models, each its own table, each with its own login. There is no single
`users` table that everyone shares — a student and a director have almost nothing in common, and
merging them made every query about one of them a query about all of them.

| Role | Model | Scope | Created by |
|---|---|---|---|
| `superadmin` | `SuperAdmin` | the whole platform | seeded |
| `agent` | `Agent` | their own leads and schools | superadmin |
| `director` | `Director` | one `Organization`, so every school under it | superadmin |
| `admin` | `User` | one school | self-signup, superadmin, director, or seed |
| `teacher` | `Teacher` | one school, their classes and subjects | school admin |
| `student` | `Student` | themselves | school admin |
| `parent` | `Parent` | their linked children | school admin |

`controllers/authController.js` picks the table from the role on the login request; a token carries
`{ userId, schoolId, role }` and, during an acting session, an `actingAs` claim as well.

### How the people are linked

```
SuperAdmin ─────────── platform
    │
    ├── Agent ──── Lead ──── Quote ──── School            (sells it, earns commission)
    │
    └── Organization ──── Director
                               │  canCreateSchools / canAppointAdmins
                               ▼
                           School ◀──────────── Campus ──── CampusMembership
                             │  institutionType, plan, isActive
                             │
         ┌───────────────────┼────────────────────┬──────────────────┐
         ▼                   ▼                    ▼                  ▼
       User              Teacher               Student            Parent
      (admin)               │                     │                  │
         │            subjectIds[]          classId ──▶ Class         │
         │            classIds[]                 │                    │
         │            classTeacherOf             └── GuardianLink ────┘
         │                                            rights{}, pickup,
         │                                            validFrom/validTo
         └── PermissionGrant ──▶ any role, scoped to school/campus/class, with an expiry
```

Three things about this picture matter more than the rest:

**A parent is not a column on a student.** `Student` carries `father`, `mother` and `guardian` as
descriptive text, but the thing that grants *access* is a `GuardianLink` row: student, parent,
relationship, a `rights` object (`viewInfo`, `viewAttendance`, `viewMarks`, `viewFees`, `payFees`,
`receiveNotices`, `receiveMessages`, `pickup`) and a validity window. A separated parent can keep
notices and lose pickup. A link that ends keeps its `endedReason`. A `ContactRestriction` sits above
all of it and can override everything, without telling the person at the gate why.

**A teacher's reach is a list, not a role.** `subjectIds`, `classIds`, `subjectClassAssignments` and
`classTeacherOf` decide what a teacher can see. Being a teacher grants almost nothing by itself.

**A director does not become a school admin.** A director holds an `Organization` and sees its
schools rolled up. To do something *inside* a school as a particular person, they open an acting
session (§4), and what they do waits for that person's approval.

---

## 4. Acting as another person

A director who manages twelve schools is asked "it won't let me add the fee concession" twenty times
a week. They need to see what that person sees. Letting them simply log in as that person would mean
the record says a teacher did something a director did.

So: a director can **use** an account, and the work they do in it is **theirs until the account's
owner accepts it**.

```
Director ──▶ POST /api/acting/start { userId, reason }
                      │
                      ▼
              ActingSession  (open; records reads, blocked reads, changes)
                      │
              token with actingAs claim ──▶ every request passes through
                      │                     utils/acting/guard.js
                      ▼
        ┌─────────────┴──────────────┬───────────────────────┐
        ▼                            ▼                       ▼
    read → allowed            read → CLOSED            write → PendingChange
    (counted)                 (counted, refused)        state: waiting
                                                              │
                                              the account's owner sees a tray
                                                              │
                                             approve ─────────┴──────── reject
                                                 │                         │
                                     replayed as that person          nothing happens,
                                     through the real API              with a reason
```

**What a director may see.** The user chose *everything except care and safeguarding*. The closed
list in `utils/acting/guard.js` is: student care cases and notes, early-years care, safety and
diary, security evidence, complaints, student health, HR staff files, and the wellbeing pulse. A
blocked read is refused and counted, so the session record shows what was reached for.

**What a write becomes.** Nothing is written during the session. The request — method, path, body —
is stored as a `PendingChange` with a plain-English summary built by `guard.describe()`, and the
account's owner approves or rejects it from a tray in their own dashboard.

**How approval is applied.** Not by writing the record directly. `utils/acting/session.replay()`
mints a fresh token for the *target user* and makes a loopback HTTP request to the real endpoint.
The change therefore passes every validation, permission check and maker-checker rule that a normal
request would. If a rule refuses it, the change is marked `failed` with the server's own message —
which is exactly what should happen, and was how the design was confirmed to work.

**Never, even with approval.** Changing a password, changing permissions, closing the school,
running a backup, or anything under `/api/director` — a director cannot use someone else's account
to widen their own reach.

**Tables.** `ActingSession` (organizationId, schoolId, directorId/Name, userId/Role/Name, reason,
startedAt/endedAt/endedBy, reads, blockedReads, changes) and `PendingChange` (schoolId, sessionId,
director, user, method, path, body, summary, area, state `waiting|approved|rejected|failed|withdrawn`,
decidedAt/ByName, rejectReason, resultStatus/Message).

**Screens.** A banner across the top of every page while a session is open (`components/acting/
ActingBanner.jsx`, which reads the `actingAs` claim out of the JWT); a *Pending changes* tab for
admins and teachers; a *Use account* button and an *Accounts used* tab for the director.

---

## 5. Permissions

`utils/permissions.js` holds a catalogue of 36 named permissions. Each entry carries a label, a
scope (`platform`, `school`, `campus`, `class`), the roles that hold it by default, whether it can be
granted, whether it has a break-glass path, whether it is enforced today, and a one-line rule in
plain English that the UI shows to whoever is granting it.

```js
'safeguarding.case.read': {
  label: 'Read restriction reasons and court references',
  scope: 'school', defaults: [], grantable: true, breakGlass: true, implemented: true,
  rule: 'Nobody has it by default. Needs a granted window or an emergency break-glass. Every read is recorded.'
}
```

The catalogue, grouped:

| Area | Permissions |
|---|---|
| People | `people.write` |
| Academics | `academics.attendance.mark` |
| Safety | `safety.pickup.verify`, `safety.gate.operate`, `safety.pickup.override` |
| Safeguarding | `safeguarding.case.read` (break-glass) |
| Care | `care.case.work`, `care.safeguarding.lead` (break-glass), `care.health.manage`, `care.counsel`, `care.privacy.manage` |
| Fees | `finances.receipt.approve`, `finances.journal.post` |
| Accounting | `accounts.prepare`, `accounts.approve`, `accounts.audit` |
| HR | `hr.payroll.finalize` |
| Documents | `documents.issue`, `documents.template.manage`, `documents.print` |
| Library | `library.desk.operate` |
| Store | `store.till.operate`, `store.refund.approve` |
| Procurement | `procure.officer`, `procure.request` |
| Transport | `transport.manage`, `transport.dispatch` |
| Analytics | `analytics.lead` |
| AI | `ai.review` |
| Advancement | `alumni.lead`, `giving.officer` |
| Quality | `quality.lead` |
| Security | `security.lead`, `security.dpo`, `security.operate` |
| Platform | `platform.billing.manage` |

A grant beyond a role default is a `PermissionGrant` row: who, which permission, what scope, which
object, from when to when, who granted it and why. Grants expire on their own.

---

## 6. One product, five kinds of institution

`utils/institutionTypes.js` is the single place that knows what kind of place a tenant is. It
decides two things: the words the interface uses, and which screens exist at all.

| Type | Learner is called | Group is called | Screens it does not have |
|---|---|---|---|
| School | Student | Class | registrar |
| College | Student | Class | early years |
| University | Student | Section | early years, safety desk |
| Academy / coaching centre | Learner | Batch | early years, registrar, safety desk, advancement, migration |
| Training institute | Trainee | Course group | early years, registrar, safety desk, advancement, migration, timetable planning, OMR |

Switchable screens: `earlyYears`, `registrar`, `training`, `advancement`, `safetyDesk`, `careDesk`,
`omr`, `timetablePlan`, `migration`, `transport`, `library`. Everything else — attendance, fees,
books, messages, documents, staff, reports, settings — is shared by all five.

The gate is enforced twice: the server sends the hide-list to the browser so the menu is right, and
`middleware/institutionGate.js` refuses the API call as well. A university cannot reach the nursery
endpoints by typing the URL.

---

## 7. Tenancy

Every tenant is a `School` row — including a university, despite the name. 279 of the 293 models
carry a `schoolId`, and queries are scoped by it rather than by a database per tenant.

- `School` holds `institutionType`, plan, branding, payment info, academic-year history, `isActive`,
  an optional `agentId` (who sold it) and an optional `organizationId` (who owns it).
- `SchoolDomain` maps a custom domain to a school.
- `Campus` divides a large school into sites; `CampusMembership` puts a person on one or more of
  them, and `CampusPolicy` lets a campus differ on a few policies.
- Closing a school does not delete it. `isActive: false` makes `middleware/auth.js` refuse every
  login for it, which is why the acting-session hook sits *before* that check in the file.

---

## 8. Features, area by area

Each section below names what the feature does, who touches it, and the tables behind it.

### 8.1 Admissions

An inquiry becomes an application becomes a student, and capacity is checked before an offer.

- **Who** — school admin; a parent can follow their application through a public link.
- **Flow** — `AdmissionInquiry` → `AdmissionApplication` (documents, test marks, interview, decision)
  → an offer against `AdmissionCapacity` for that class and year → on acceptance, a `Student` row
  and its `GuardianLink`s.
- **Tables** — `AdmissionInquiry`, `AdmissionApplication`, `AdmissionCapacity`.

### 8.2 People

- **Who** — school admin writes; everyone else reads a slice.
- **Learners** — `Student` (admission number, roll number, class, division, house, medium, guardian
  text, medical summary, transport, library, documents). `StudentLeave` for an absence applied for
  in advance.
- **Families** — `Parent`, `GuardianLink` (the access-granting row, §3), `ContactRestriction`
  (a person who must not be given a child, with the reason behind `safeguarding.case.read`).
- **Staff** — `Teacher` (qualifications, subject and class assignments, class-teacher flag, leaves,
  salary details), `Employee`, `EmployeeRecord`, `EmployeeContract`, `Position`, `LeaveRequest`.
- **Groups** — `Class` (standard, division, class teacher, capacity, academic year, campus),
  `Subject` (with a required `code`), `Room`.
- **Privacy** — `PrivacyRequest` and `DisclosureLog`: a family can ask what is held about their
  child; the answer excludes safeguarding records and anything about other people, and erasure is
  refused while a legal hold applies.

### 8.3 Attendance

The largest area in the system, because the ways a school can get attendance wrong are many.

- **Who** — class teacher marks; admin corrects; parents are told; devices feed it.
- **Daily roll call** — `DailyAttendance` and `Attendance` per student per day; `AttendanceSession`
  for a period-wise mark; `RosterEntry` for who should be there.
- **Corrections** — `AttendanceCorrection` keeps the original mark, the new one, who changed it and
  why. Old dates stay with administrators.
- **Chasing** — `AttendanceAlert` and `AlertReceipt` tell a family about an absence and record that
  the message was delivered; `AttendanceCase` is opened when absence becomes a pattern;
  `AttendanceAnomaly` flags a mark that looks wrong (a whole class present on a day half the school
  was absent).
- **Devices** — `AttendanceDevice`, `DeviceIntegration`, `DeviceEvent`, `GateEntry`: a card or a
  door reader posts events to the bridge, which the server turns into attendance.
  `AttendanceConsent` governs any of it that touches a person's body.
  **There is no face recognition on children.** It was asked for and declined; the endpoint
  returns 422.
- **Cameras** — `Camera` plus the on-premises bridge (§13): counting, stillness and crowd detection,
  never identification. `MissingLabel` records a frame the detector could not name.
- **Staff** — `StaffAttendance`, `MusterRecord`, `Shift`, `OvertimeEntry`, `CoverAssignment` for who
  is covering an absent teacher.
- **Audit** — `AttendanceHistory`, `AttendanceMutation`, `AttendanceEvidence`.

### 8.4 Timetable

- **Who** — admin builds; teachers read; the roll call reads it to know who is where.
- **Tables** — `TimetableConfig` (periods, days, breaks), `Timetable` (the grid), `TimetableVersion`
  (a draft, and the version that went live), `TimetableSwap` (two teachers trading a period, which
  needs both to agree), `ServiceLog`.
- **Rule** — a published timetable is a version. Editing it makes a new draft; it does not silently
  change what teachers printed last week.

### 8.5 Teaching, homework and books

- **Who** — teachers; admins see coverage across the school.
- **Homework** — `Homework`, visible to the class and its families.
- **Books** — `Textbook` and `ChapterCoverage`: which chapters a class has actually been taught,
  which is what the paper generator reads (§12.1).
- **Contents-page import** — paste a book's contents page and the chapters are created from it. The
  parser deliberately only treats a trailing number as a page number when it is separated by two or
  more spaces, because "1 Numbers up to 100" is a chapter title and losing the 100 would persist all
  year.
- **Book library over Google Drive** — a shared Drive folder of scanned books, previewable and
  downloadable by admins and teachers. `BookLibrary` holds the connection; the service-account key
  is sealed with AES-256-GCM (`utils/integrations/vault.js`) and never returned by the API.
  Email-and-password storage was asked for and refused — Google blocks password sign-in for this,
  and a shared password in a SaaS database is a liability. `utils/library/drive.js` signs an RS256
  assertion, exchanges it for a token with `drive.readonly` scope, and turns any network failure
  into `DRIVE_UNREACHABLE` → 503 rather than a 500.
- **Tables** — `Homework`, `Textbook`, `ChapterCoverage`, `BookLibrary`, `TeacherDraft`.

### 8.6 Assessment and exams

- **Who** — admin schedules; teachers enter marks; an exam officer handles arrangements.
- **Tables** — `Exam`, `Marks`, `Assessment`, `AssessAttempt`, `AssessAccess` (one standing exam
  arrangement per student: extra time, large text, read aloud, separate sitting), `AssessAppeal`,
  `AnnualReport`.
- **OMR** — `OmrBatch`, `OmrForm`, `OmrKey`, `OmrScan`, `OmrReview`: printed answer sheets scanned
  back in, with anything ambiguous queued for a human rather than guessed.
- **Question bank** — `QuestionItem`, `Rubric`.

### 8.7 Fees

- **Who** — admin sets up; cashier takes money; parents pay and send proof; nobody approves their
  own receipt.
- **Setup** — `FeeStructure` and `FeeRule` (what a class pays, siblings, concessions, late fees).
- **Billing** — `FeeCharge` → `FeeInvoice` → `FeePayment`, with `FeeAdjustment` for a waiver or a
  correction and `StudentFee` as the per-student position.
- **Proof** — `PaymentProof`: a parent uploads a bank slip, an administrator approves or rejects it.
  `finances.receipt.approve` is not grantable — families can send proof, never approve it.
- **Cash** — `CashierSession` opens and closes a till with counted cash.
- **Bank** — `BankStatementBatch` and `BankStatementLine` for importing a statement and matching it
  against invoices; `LedgerJournal` posts the result.
- **Invoices and receipts** — drawn by the document studio (§8.19). A school's bank logo, bank name,
  account title, account number and branch appear on the invoice beside its own logo, with the
  amount in a themed box and a dotted tear-off stub. Templates: 18, including `fee-receipt-a4`.

### 8.8 Accounting

Double entry, with the controls that make it mean something.

- **Who** — an accountant with `accounts.prepare`; a controller with `accounts.approve`; an auditor
  with `accounts.audit`. Never the same person for one record.
- **Tables** — `AcAccount` (chart of accounts), `AcJournal` + `AcLine` (a journal and its lines, which
  must balance), `AcPeriod` (a month, open or closed), `AcBudget`, `AcFund`, `AcRecon` (bank
  reconciliation), `AcSource`, `FundSpend`, `GivingFund`.
- **Rules** — an accountant can prepare and submit but never post their own journal, approve their
  own budget, close a month or sign their own reconciliation.

### 8.9 Payroll

- **Who** — prepared by one administrator, finalized by another.
- **Tables** — `PayrollRule`, `PayrollBatch`, `StaffAdvance`, `FinalSettlement`.
- **Rules** — the preparer can never finalize. An unreviewed deduction rule blocks finalizing
  outright, so a new rule cannot ride into a live payroll unseen.

### 8.10 Procurement and assets

- **Who** — a teacher reports a fault; a requester raises a request; a purchasing officer runs the
  office; an administrator approves.
- **Flow** — `PcTicket` (fault) / `PcRequisition` (request) → `PcVendor` + quotes → `PcOrder` +
  `PcOrderLine` → `PcReceipt` (goods in) → `PcInvoice` (bill) → payment; `PcAsset` and
  `PcAssetEvent` for the asset register afterwards.
- **Projects and money** — `PcProject`, `PcPlan`, `PcBudget`, `PcBudgetLine`, `PcFund`,
  `PcFundEntry`, `PcContract`, `PcVariation`, `PcChange`.
- **Rules** — an officer can never approve a request, a budget, a bank-detail change or a payment,
  and never approves their own work.

### 8.11 Library

- **Who** — a librarian with `library.desk.operate`; students and families see their own loans.
- **Tables** — `LbTitle`, `LbCopy`, `LbLoan`, `LbReservation`, `LbFine`, `LbCard`, `LbImport`,
  `LbOp`.
- **Rules** — fines come from the published policy, not from the person at the desk, and a waiver
  needs an administrator and a reason.

### 8.12 School store

- **Who** — a cashier with `store.till.operate` and a till assigned to them.
- **Tables** — `StSku`, `StTill`, `StShift`, `StSale`, `StMovement`, `StCount`, `StRefund`.
- **Rules** — a cashier can never approve their own refund or their own stock count.

### 8.13 Transport

- **Who** — a transport manager; a dispatcher; families see their child's bus.
- **Tables** — `TpVehicle`, `TpDriver`, `TpPlan`, `TpStop`, `TpTrip`, `TpPing`, `TpBoard`,
  `TpEvent`, `TpIncident`, `TpInspection`, `TpOptOut`, plus the older `TransportRoute` and
  `TransportAssignment`.
- **Rules** — a vehicle that fails a critical inspection cannot start a trip until a later
  inspection passes. A dispatcher sees routes and riders only — no counselling, health or
  safeguarding records. Vehicle location exists only while a trip is active, and is not kept
  afterwards.

### 8.14 Student care and safeguarding

The most carefully fenced part of the product.

- **Who** — a pastoral lead, counsellor, nurse or safeguarding lead, each by grant.
- **Cases** — `CareCase`, `CareNote`, `CareGoal`, `CareReport`, `CareAppointment`, `MentorPair`,
  `Complaint`. A case marked confidential stays inside its circle.
- **Counselling** — `care.counsel` is held by nobody by default. Session notes stay with the
  counsellor who wrote them and are never shown to parents or other staff.
- **Health** — `HealthPlan`, `HealthIncident`, `MedicationLog`. Teachers see emergency alerts for
  children they teach and nothing else.
- **Access trail** — `CareAccess` and `CareAccessLog` record every read, which is what makes a
  break-glass grant safe to offer at all.
- **Training** — `CareTraining`, `CareCareer`.

### 8.15 Support for children who need more than the usual

Built from research into what schools actually provide, including Pakistani survey findings that
what decides whether a child can attend at all is ramps, an accessible toilet, a resource room and a
shadow teacher — not a plan document.

- **Catalogue** (`utils/support/catalogue.js`) — 11 needs, 37 adjustments across 8 categories
  (presentation, response, timing, setting, materials, people, behaviour, access), 18 facilities, and
  a mapping from needs to suggested adjustments.
- **The line down the middle** — a *need* is about the child and is private; an *adjustment* is about
  the school and is not. `SupportPlan` holds both sides, and the controller sends an administrator
  the whole plan and a teacher only the adjustments and the classroom note. A test asserts the
  diagnosis note cannot be found anywhere in what a teacher receives.
- **Rules** — a plan cannot start without the family's recorded agreement and a date to look at it
  again. Updates patch rather than replace, so moving a review date can no longer erase the family's
  private account of their child.
- **Into exams** — the adjustments that change how a paper is sat become one standing `AssessAccess`
  with the flags the exam screens already read: extra time becomes `extraTimePct`, large print or
  braille becomes `largeText`, read-aloud or sign becomes `readAloud`, separate room or scribe
  becomes `separateSitting`. It arrives as a request; a later change sends it back for approval
  rather than quietly altering a live arrangement.
- **What the school has** — `SchoolFacilities`: what exists, with caveats ("ramps at the main gate
  and the science block, not the old hall"), who to ask, and an optional statement published to
  families including what the school cannot do.
- **Tables** — `SupportPlan`, `SchoolFacilities`, `Accommodation`.

### 8.16 Safety desk

- **Who** — gate staff with `safety.gate.operate`; any staff member can verify a pickup.
- **Tables** — `PickupAuthorization`, `PickupEvent`, `GateHandover`, `GateLogItem`, `VisitorVisit`,
  `ContractorPass`, `SafetyDrill`, `IncidentEvidence`, `EvidenceAccess`, `EvidenceExport`,
  `SecurityAppeal`, `SecurityPilot`.
- **Rules** — a refusal at the gate never says why, and always asks staff to involve a person.
  `safety.pickup.override` releases a child without a second person in an emergency; it never works
  against a restriction, needs a written reason, tells every administrator, and must be reviewed by a
  different administrator.

### 8.17 Early years

A nursery is not a small school: ratios, nappies, naps and a daily diary parents read every evening.

- **Tables** — `EyProfile`, `EyPlacement`, `EyRoom`, `EyDay`, `EyPresence`, `EyCare`, `EyActivity`,
  `EyObs`, `EyMedia`, `EyPlan`, `EyPost`, `EyPractice`, `EyRoutine`, `EyFramework`, `EyRatioEvent`,
  `EyPickupChange`.
- **Rule** — `EyRatioEvent` records the moment a room went over its adult-to-child ratio, because
  that is the thing an inspector asks about and the thing a busy morning hides.

### 8.18 Registrar (colleges and universities)

- **Tables** — `RegProgram`, `RegProgramVersion`, `RegCourse`, `RegSection`, `RegTerm`,
  `RegEnrollment`, `RegStudentProgram`, `RegTranscript`, `RegGradeChange`, `RegException`,
  `RegAppeal`.
- **Rules** — a programme is versioned, so a student is held to the rules of the version they
  entered under. A grade change is a record with a reason and an approver, never an edit.

### 8.19 Training institute

- **Tables** — `TrCourse`, `TrCohort`, `TrLearner`, `TrInstructor`, `TrSlot`, `TrProgress`,
  `TrSubmission`, `TrCredential`, `TrEntitlement`, `TrOrder`, `TrCoupon`, `TrBundle`, `TrSponsor`,
  `TrSponsorship`, `TrPost`.
- **Use** — short courses sold to people who are not enrolled for a year, including sponsored seats
  and bundles.

### 8.20 Communication

- **Tables** — `CmThread`, `CmMessage`, `CmDelivery`, `CmPref`, `CmCanned`, `CmTicket`, `CmPtm`,
  `CmPtmSlot`, plus the older `Message`, `Notice`, `Event`, and `Notification` / `PushSubscription`.
- **Notes** — `CmDelivery` records that a message reached a person, which is what an attendance
  alert or a fee reminder needs to be worth anything. `CmPref` is how a family says how they want to
  be reached. `CmPtm` and `CmPtmSlot` run parent–teacher meeting booking.
- **API shape** — `notify({ schoolId, recipients, title, body, link, key, urgent })` writes one
  `Notification` row per person, keyed by `userId`.

### 8.21 Documents, printing and brand

- **Tables** — `DocTemplate`, `DocTemplateVersion`, `DocIssuance`, `DocCounter`, `PrintBatch`,
  `StudioAsset`, `ThemeVersion`, `TranslationOverride`, `StoredFile`.
- **The studio** — 18 templates (ID cards, certificates, report cards, invoices, receipts, gate
  passes), drawn in code with a small layout primitive. Each template declares its fields; the
  service fills them from the school.
- **Rules** — a draft template can change; a new version goes live only when a *different*
  administrator approves it. An issued document never changes — `DocIssuance` keeps the serial
  number and the design it was printed with, and a mistake is revoked and reissued.
- **Brand** — each school's colours and logo; `ThemeVersion` keeps the history, and the build-time
  hex rewriter applies it.

### 8.22 Analytics and quality

- **Tables** — `AnMetric`, `AnRun`, `AnAction`, `AnPulse`, `AnSchedule`, `QaCycle`, `AccStandard`,
  `AccEvidence`, `AuditFinding`.
- **Notes** — metrics are computed by a scheduled run rather than on page load. `AnPulse` is a staff
  wellbeing pulse, which is closed to an acting director. `AccStandard` and `AccEvidence` map
  accreditation requirements to the evidence that satisfies them.

### 8.23 Advancement

- **Tables** — `AlumniProfile`, `AlumniEvent`, `AlumniRsvp`, `DonorGift`, `DonorPledge`,
  `FundraisingCampaign`, `BoardMeeting`, `BoardMember`.

### 8.24 Integrations and offline

- **Tables** — `Connector`, `IntState`, `WebhookDelivery`, `SyncConflict`, `SyncMutation`,
  `SyncRevision`, `ImportJob`.
- **Standards** — OneRoster v1.1 (`/api/oneroster/v1p1`), an open read API (`/api/open/v1`), LTI
  (`/api/lti`), SSO (`/api/sso`).
- **Offline** — a teacher in a building with no signal marks attendance anyway. The device queues
  `SyncMutation`s, the server assigns `SyncRevision`s, and a genuine clash becomes a `SyncConflict`
  for a person to settle rather than a silent last-write-wins.
- **Import** — `ImportJob` with per-row results, so a 900-row spreadsheet that fails on row 412
  tells you which row and why. Students and teachers keep `importJobId` and `importRow`, so an
  import can be traced or undone.

### 8.25 Platform operations

- **Tables** — `Backup`, `BackupRun`, `RestoreDrill`, `RolloverRun`.
- **Year rollover** — `RolloverRun` moves a school into a new academic year: classes advance,
  leavers are closed, the old year is kept in the school's year history. Classes and students carry
  `rolloverRunId` so a rollover can be audited.
- **Restore drills** — a backup nobody has restored is a hope, not a backup, so `RestoreDrill`
  records the last time one was actually tested.

### 8.26 Selling the product

- **Tables** — `Plan`, `SaaSInvoice`, `SubscriptionPayment`, `Agent`, `AgentPayout`, `Commission`,
  `Lead`, `Quote`, `Offer`, `Testimonial`, `SupportCase`, `PlatformCounter`.
- **Who** — the superadmin owns the platform and has *no implicit access to learner records inside a
  school*. An agent sells: a `Lead` becomes a `Quote` becomes a `School`, and `Commission` and
  `AgentPayout` track what they earn. `SupportCase` is the help desk.

---

## 9. AI features

Three features use a model. All three are built so a wrong answer is visible and correctable, and
none of them decides anything about a person on its own.

### 9.1 Term papers from what was actually taught

- **Who** — teachers and admins.
- **How** — the system knows which chapters a class has covered (`ChapterCoverage`), so a paper is
  generated from the taught chapters rather than from the whole book. Chapters come from a
  `Textbook`, entered by hand, pasted from a contents page, or read from the Drive library.
- **Output** — a `TermPaper` draft with a marks breakdown, which a teacher edits before it is a
  paper. Nothing is sent to a class unreviewed.
- **Review** — `AIApproval`, `AiAudit`, `AiPolicy` and `AiSource`: what was asked, what came back,
  what source it drew on, and who accepted it. `ai.review` is a named permission.

### 9.2 Cameras

- **What it does** — counting, stillness and crowd detection on existing CCTV, old or new.
- **What it does not do** — identify anybody. **No face recognition on children.** This was
  requested and declined; the endpoint returns 422 and will keep returning 422.
- **Why a bridge** — a serverless function with a 60-second limit and no GPU cannot watch a camera.
  The school runs an on-premises bridge agent that talks to its own cameras on its own network,
  processes frames locally, and posts only events — never video — to `/api/device-events`.
  `Camera` holds the configuration; `MissingLabel` records a frame the detector could not name, so
  the gaps are visible rather than guessed at.

### 9.3 Door attendance without biometrics

- **What it does** — a card or a door reader at an entrance posts events through the same bridge;
  the server turns them into attendance marks.
- **Guard rails** — `AttendanceConsent` governs anything that touches a person's body, and a device
  event never overwrites a teacher's mark without leaving the original in `AttendanceCorrection`.

### 9.4 Writing assistant

`AssistantDraft` and `TeacherDraft`: drafting a notice, a letter home or a report comment. A draft
is a draft until a person sends it.

---

## 10. What each role sees

### Superadmin — the platform
Schools and their plans, billing and invoices, agents and commissions, leads and quotes, the help
desk, platform settings, the Drive book library connection. **No implicit access to learner records
inside any school.**

### Director — an organisation
Schools, money rolled up across them, *Accounts used* (acting sessions), and the visual guide. A
director reaches into a school only through an acting session, and what they do there waits for the
account owner.

### School administrator
The whole school, in groups: Overview · How it works · People (users, students, teachers, parents,
staff and payroll) · Admissions and records (admissions, registrar, import from Excel, import and
new year) · Academics (classes, subjects, teacher assignments, timetable, timetable planning, exams,
term papers, books and chapters, book library, support for special needs, quizzes, OMR, training) ·
Attendance and safety (student attendance, staff attendance, attendance desk, gate and safety,
nursery, student care) · Money (fee collection, fee setup, payments, school accounts, purchasing and
assets) · Communication (notices, family messages, grievances, writing assistant, documents studio) ·
Campus services (library and store, transport) · Organisation (branches, campus group, measures,
alumni and giving) · Settings (school setup, brand and theme, access and permissions, security
devices, **changes to approve**, connections, offline sync, help and invoices).

### Teacher
Home and Today · How it works · My classes and students · Homework and grading · Timetable ·
Notices · Exams, quizzes, term papers · **Changes to approve** · Book library · Support for special
needs (adjustments and the classroom note only) · OMR · Courses and advising · Training ·
Attendance desk, gate and safety, nursery, student care (each by grant) · Family messages · Writing
assistant · Documents studio · My staff record · Timetable and cover · Library · Transport · School
accounts · Measures · Security devices.

### Student
Overview · How it works · Learning (homework, quizzes, timetable, academic record, training courses,
my documents) · Attendance and wellbeing (roster and attendance; leave, alerts and check-in;
wellbeing and support; **what devices recorded** about me) · School life (notices, library and
store, school bus, community service).

### Parent
Home · School life · Learning · Family and care · Fees and account — all of it bounded by the
`rights` object on each `GuardianLink`, so two parents of the same child can legitimately see
different things.

### The visual guide
Every dashboard has a *How it works* screen: a map of all the roles and 18 animated flows showing
how a record moves between them.

---

## 11. API surface

73 mount points under `/api`. The gate (`gate`) marks a route behind the institution-type check;
`require` marks one loaded lazily.

| Mount | What it serves |
|---|---|
| `/api/auth` · `/api/profile` · `/api/permissions` | login, the person's own profile, permission grants |
| `/api/schools` · `/api/campuses` · `/api/organizations` · `/api/group` · `/api/consents` | tenancy |
| `/api/students` · `/api/teachers` · `/api/parents` · `/api/guardians` · `/api/classes` · `/api/subjects` | people and groups |
| `/api/admissions` · `/api/registrar` | admissions, higher-education records |
| `/api/attendance` · `/api/daily-attendance` · `/api/attendance-ops` · `/api/device-events` | attendance, devices, cameras |
| `/api/timetables` · `/api/timetable-ops` · `/api/teacher-today` | timetable, cover, a teacher's day |
| `/api/homework` · `/api/curriculum` · `/api/book-library` | teaching, chapters, the Drive library |
| `/api/marks` · `/api/assess` · `/api/omr` | marks, assessment, scanned papers |
| `/api/fees` · `/api/finance` · `/api/accounts` | fees, collection, double entry |
| `/api/hr` | staff records, payroll |
| `/api/procure` · `/api/library` · `/api/store` · `/api/transport` | procurement, library, store, buses |
| `/api/care` · `/api/inclusion` · `/api/safety` · `/api/early` | care, support plans, gate, nursery |
| `/api/comms` · `/api/messages` · `/api/notices` · `/api/events` · `/api/complaints` · `/api/notifications` | communication |
| `/api/studio` · `/api/theme` · `/api/files` · `/api/upload` | documents, brand, files |
| `/api/analytics` · `/api/ai` · `/api/advancement` · `/api/training` | measures, AI, alumni, courses |
| `/api/security` · `/api/backup` · `/api/migration` · `/api/dataio` · `/api/sync` | security, backups, rollover, import, offline |
| `/api/integrations` · `/api/oneroster/v1p1` · `/api/open/v1` · `/api/lti` · `/api/sso` | standards and connectors |
| `/api/acting` · `/api/director` | acting sessions, the director's own screens |
| `/api/superadmin` · `/api/agent` · `/api/support` | the platform, agents, the help desk |
| `/api/dashboard` · `/api/cron` · `/api/public` | dashboards, scheduled sweeps, public pages |

---

## 12. Database

### Conventions

- One table per model, 293 in all. 279 carry `schoolId`; queries are scoped by it.
- `_id` is a 24-character hex string.
- Deletions are closures: `isActive`, `status`, `endedAt`, `closedAt`, `softDelete`.
- Who did it is stored as a name as well as an id (`createdByName`, `decidedByName`), so a record
  still reads correctly after the person leaves and their account is closed.
- Anything that is a decision carries its reason. Anything that was approved carries the approver
  and the time.
- There are no cross-table transactions — see §2.

### Every table, by area

| Area | Tables |
|---|---|
| **Tenancy, identity, access** (29) | `School` `SchoolDomain` `User` `SuperAdmin` `Director` `Organization` `Campus` `CampusMembership` `CampusPolicy` `PermissionGrant` `Consent` `AppSetting` `PlatformCounter` `AuditLog` `Plan` `SaaSInvoice` `SubscriptionPayment` `Agent` `AgentPayout` `Commission` `Lead` `Quote` `Offer` `Testimonial` `SupportCase` `Position` `ActingSession` `PendingChange` |
| **Learners, families, staff** (15) | `Student` `Parent` `GuardianLink` `Teacher` `Employee` `EmployeeRecord` `EmployeeContract` `Class` `Subject` `Room` `StudentLeave` `LeaveRequest` `ContactRestriction` `PrivacyRequest` `DisclosureLog` |
| **Admissions** (3) | `AdmissionInquiry` `AdmissionApplication` `AdmissionCapacity` |
| **Attendance** (23) | `Attendance` `DailyAttendance` `AttendanceSession` `AttendanceAlert` `AttendanceAnomaly` `AttendanceCase` `AttendanceConsent` `AttendanceCorrection` `AttendanceDevice` `AttendanceEvidence` `AttendanceHistory` `AttendanceMutation` `StaffAttendance` `MusterRecord` `DeviceEvent` `DeviceIntegration` `GateEntry` `Camera` `MissingLabel` `AlertReceipt` `CoverAssignment` `Shift` `OvertimeEntry` |
| **Timetable** (6) | `Timetable` `TimetableConfig` `TimetableSwap` `TimetableVersion` `RosterEntry` `ServiceLog` |
| **Teaching, books, AI** (13) | `Homework` `Textbook` `ChapterCoverage` `TermPaper` `QuestionItem` `Rubric` `TeacherDraft` `BookLibrary` `AiSource` `AiPolicy` `AiAudit` `AIApproval` `AssistantDraft` |
| **Assessment and exams** (12) | `Exam` `Marks` `Assessment` `AssessAttempt` `AssessAccess` `AssessAppeal` `OmrBatch` `OmrForm` `OmrKey` `OmrReview` `OmrScan` `AnnualReport` |
| **Fees** (12) | `FeeStructure` `FeeRule` `FeeCharge` `FeeInvoice` `FeePayment` `FeeAdjustment` `StudentFee` `PaymentProof` `CashierSession` `BankStatementBatch` `BankStatementLine` `LedgerJournal` |
| **Accounting** (10) | `AcAccount` `AcBudget` `AcFund` `AcJournal` `AcLine` `AcPeriod` `AcRecon` `AcSource` `FundSpend` `GivingFund` |
| **Payroll** (4) | `PayrollBatch` `PayrollRule` `StaffAdvance` `FinalSettlement` |
| **Procurement and assets** (18) | `PcAsset` `PcAssetEvent` `PcBudget` `PcBudgetLine` `PcChange` `PcContract` `PcFund` `PcFundEntry` `PcInvoice` `PcOrder` `PcOrderLine` `PcPlan` `PcProject` `PcReceipt` `PcRequisition` `PcTicket` `PcVariation` `PcVendor` |
| **Library** (8) | `LbTitle` `LbCopy` `LbLoan` `LbFine` `LbReservation` `LbCard` `LbImport` `LbOp` |
| **Store** (7) | `StSku` `StCount` `StMovement` `StRefund` `StSale` `StShift` `StTill` |
| **Transport** (13) | `TpVehicle` `TpDriver` `TpPlan` `TpStop` `TpTrip` `TpPing` `TpEvent` `TpIncident` `TpInspection` `TpOptOut` `TpBoard` `TransportRoute` `TransportAssignment` |
| **Care and safeguarding** (17) | `CareCase` `CareNote` `CareGoal` `CareReport` `CareAppointment` `CareAccess` `CareAccessLog` `CareTraining` `CareCareer` `HealthPlan` `HealthIncident` `MedicationLog` `Accommodation` `SupportPlan` `SchoolFacilities` `MentorPair` `Complaint` |
| **Safety desk** (12) | `PickupAuthorization` `PickupEvent` `GateHandover` `GateLogItem` `VisitorVisit` `ContractorPass` `SafetyDrill` `IncidentEvidence` `EvidenceAccess` `EvidenceExport` `SecurityAppeal` `SecurityPilot` |
| **Early years** (16) | `EyProfile` `EyPlacement` `EyRoom` `EyDay` `EyPresence` `EyCare` `EyActivity` `EyObs` `EyMedia` `EyPlan` `EyPost` `EyPractice` `EyRoutine` `EyFramework` `EyRatioEvent` `EyPickupChange` |
| **Registrar** (11) | `RegProgram` `RegProgramVersion` `RegCourse` `RegSection` `RegTerm` `RegEnrollment` `RegStudentProgram` `RegTranscript` `RegGradeChange` `RegException` `RegAppeal` |
| **Training institute** (15) | `TrCourse` `TrCohort` `TrLearner` `TrInstructor` `TrSlot` `TrProgress` `TrSubmission` `TrCredential` `TrEntitlement` `TrOrder` `TrCoupon` `TrBundle` `TrSponsor` `TrSponsorship` `TrPost` |
| **Communication** (13) | `CmThread` `CmMessage` `CmDelivery` `CmPref` `CmCanned` `CmTicket` `CmPtm` `CmPtmSlot` `Message` `Notice` `Event` `Notification` `PushSubscription` |
| **Documents and brand** (9) | `DocTemplate` `DocTemplateVersion` `DocIssuance` `DocCounter` `PrintBatch` `StudioAsset` `ThemeVersion` `TranslationOverride` `StoredFile` |
| **Analytics and quality** (9) | `AnMetric` `AnRun` `AnAction` `AnPulse` `AnSchedule` `QaCycle` `AccStandard` `AccEvidence` `AuditFinding` |
| **Advancement** (8) | `AlumniProfile` `AlumniEvent` `AlumniRsvp` `DonorGift` `DonorPledge` `FundraisingCampaign` `BoardMeeting` `BoardMember` |
| **Integrations and sync** (7) | `Connector` `IntState` `WebhookDelivery` `SyncConflict` `SyncMutation` `SyncRevision` `ImportJob` |
| **Operations** (4) | `Backup` `BackupRun` `RestoreDrill` `RolloverRun` |

---

## 13. The on-premises bridge

Cameras and door devices live on the school's own network and cannot be reached from a serverless
function — nor should they be. The school runs a small agent that:

1. authenticates as the school and polls for its instructions;
2. talks to its own cameras and readers locally;
3. processes frames on the premises — counting, stillness, crowd density, never identity;
4. posts *events* to `/api/device-events`, never video or images of children.

`DeviceIntegration` holds the pairing, `DeviceEvent` the stream, `Camera` the configuration, and
`MissingLabel` the frames the detector could not classify. Two detector bugs found during the build
are worth recording: the stillness check originally sat inside a branch that required movement
first, so it never fired; and crowd detection was rewritten as a rolling average because a single
frame of a corridor at bell time is not a crowd.

---

## 14. Tests

| | |
|---|---|
| Backend | `node backend/test/smoke.js` — 59 suites, 7,202 assertions |
| One suite | `node backend/test/runOne.js <suite>` |
| Browser | Playwright + axe in `postwork/qa`, against the built frontend |

The harness starts a real HTTP server on an ephemeral port and passes its base URL to the suites, so
the acting-session loopback replay is exercised for real rather than mocked.

Seven failures are known and are date-boundary or time-of-day dependent (three in `syncChecks`, two
in `commsChecks2`, two in medicine). They were verified identical against a pristine earlier commit
in a separate worktree, so they are not regressions.

Suites worth knowing by name: `actingChecks` (63), `inclusionChecks` (63), `bookLibraryChecks` (38),
`feeDocLogoChecks` (16), `studioChecks`, `careChecks`, `safetyChecks`, `omrChecks`, `syncChecks`.

---

## 15. Deployment

- A push to `main` deploys. Vercel project `schoolhub-pro`.
- `vercel.json` routes everything to one function, `maxDuration` 60.
- Environment: `JWT_SECRET`, `JWT_EXPIRE`, the Neon connection string, `PUBLIC_BASE_URL` (used by
  the acting-session replay to call itself), and the sealed Drive service-account key.
- The frontend is built with `npx vite build` and served as static assets.

---

## 16. What is deliberately not built

Recording these is as much a part of the product as the features.

- **Face recognition on children.** Asked for, declined, and the endpoint returns 422. Identifying
  a child by their face to take attendance is a biometric record of a minor, kept forever, to solve
  a problem a card solves.
- **Google account email and password storage** for the Drive library. Google blocks password
  sign-in for this, and one shared password in a multi-tenant database is a breach waiting for a
  date. A service-account key, sealed, does the same job.
- **Child-level fee detail for a director.** A director sees money rolled up, not which family is
  behind. This is asserted by tests and is still an open question worth revisiting with the user.
- **Care and safeguarding during an acting session.** Chosen deliberately: a director can see
  everything *except* care and safeguarding.
- **Video leaving the premises.** The bridge posts events, not footage.

### Licensing note

The Drive folder used as the source for term papers and the book library holds a publisher's
copyrighted material (Afaq series). The system can read it because the owner shared it. Whether it
may be *redistributed* to other schools through a commercial product is a licensing decision for
the product owner, not a technical one, and nothing in the code makes that decision safe.

---

*Generated from the code at commit `da679b5`.*
