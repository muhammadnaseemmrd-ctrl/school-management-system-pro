# M00 — Baseline audit of the actual repository

**Audited commit:** `55dc49e` on `main` (clean working tree)
**Audited:** 4 December 2026
**Against:** `AULENSIA_CLAUDE_CODE_FINAL_INTEGRATED_IMPLEMENTATION_2026.md` (V7), 1,236 requirement IDs

The package's rule is *"actual current code is the source of truth; uploaded snapshots are dated
evidence, not a current repository scan"*. So everything below was counted or read from the code at
the commit named above, not carried over from the package's own figures.

---

## 1. The snapshot was accurate

The package reports commit `da679b5` with 293 models, 94 controllers and 70 route files. Counted
again at `55dc49e`:

| | Package reported | Counted at HEAD |
|---|---|---|
| Models | 293 | **293** |
| Controllers | 94 | **94** |
| Route files | 70 | **70** |
| API mounts | — | **73** |
| **Endpoints** | — | **1,552** |
| Utility modules | — | 131 |
| Middleware | — | 5 |
| Backend test suites | — | 61 |
| Frontend components | — | 238 |
| Frontend pages | — | 37 |
| Frontend routes | — | 32 |
| Permission keys | — | 36 |

Screens the dashboards can actually render: admin 53, teacher 36, student 21, parent 17,
superadmin 13, agent 6, director 3 — 149 in all.

Every one of the 1,552 endpoints is resolved to its mount in `ROUTE_REGISTRY.csv`.

## 2. The decisive architectural finding

**There is no `LearningSpace` and no `Activity` anywhere in the repository.** This is not a gap in
one module; it is the absence of the organising idea the whole V7 specification is built around.

What exists instead is four unconnected teaching surfaces, each owning its own screens and data:

| Surface | Models | Who it serves |
|---|---|---|
| School class teaching | `Class`, `Subject`, `Textbook`, `ChapterCoverage`, `Homework` | school teachers |
| Assessment | `Assessment`, `AssessAttempt`, `Exam`, `TermPaper`, `QuestionItem`, `Marks`, `Omr*` | teachers, exam officers |
| Higher education | `RegProgram`, `RegProgramVersion`, `RegCourse`, `RegSection`, `RegEnrollment`, `RegTranscript` | registrar |
| Short courses | `TrCourse`, `TrCohort`, `TrLearner`, `TrProgress`, `TrCredential`, `TrOrder` | training institutes |

A school class is **not** a course: it has no course object, no enrolment record, no lesson object
and no content repository. The registrar and training modules each have their own course and
enrolment concepts that do not serve school classes and do not know about each other.

This is the single largest piece of work in the programme, and it is correctly placed at M01–M02.

## 3. What the audit confirmed exists and works

These are not claims from documentation; each is covered by tests that run at this commit.

- **Seven identity models** with separate logins, and `GuardianLink.rights` deciding a parent's
  access per child, with validity windows and `ContactRestriction` above it.
- **Director acting sessions** — `ActingSession` + `PendingChange`, where a write becomes a pending
  change that the account's owner approves, and approval replays the request over loopback HTTP so
  it passes every ordinary rule. 63 checks.
- **Separation of duties in eleven places** — payroll, procurement, store refunds, stock counts,
  document templates, bank-detail changes, grade changes, journals, budgets, month-end close,
  reconciliation.
- **Double-entry accounting** — chart of accounts, balanced journals, periods, funds,
  reconciliation, budgets.
- **The family fee journey end to end** — charge, family view, proof upload, approval by a second
  person, confirmation, with every refusal along it tested.
- **Assessment integrity** — sealed papers, seeded variants, blind double marking, OMR with human
  review of doubtful marks, access arrangements.
- **Inclusion** — support plans with the private-need / shared-adjustment split enforced in the view
  layer, consent required to start a plan, and exam adjustments flowing to the exam officer as a
  request.
- **Immutable issued documents** — 18 templates, serials, a public verification page, and a new
  version requiring a different administrator.

**Test baseline at this commit:** 7,346 / 7,346 backend assertions, 141 / 141 browser checks,
24 / 24 sampled screens clean at WCAG 2 A and AA.

## 4. Constraints that shape every milestone

1. **`lib/pgdoc` gives no cross-table transaction.** The accounting module is double-entry but its
   postings are not atomic. M06 cannot be built as sequential `await save()` calls; it needs a
   native PostgreSQL transactional core. This is the highest-risk item in the programme.
2. **One serverless function, 60-second ceiling, no workers.** Anything long-running — media,
   bulk export, reconciliation, SEO publishing — must be a durable, idempotent job driven by
   bounded cron sweeps or an approved external worker.
3. **`postcss-aulensia.js` rewrites hex colours at build time.** Fixed colours must be inline
   styles; keyframes and print stylesheets must contain no hex at all.
4. **`i18n/ur.js` matches whole text nodes.** A label built by concatenation will not translate.
5. **No payment gateway exists anywhere in the product.** Money moves only by a human confirming a
   bank transfer. Everything in the package that assumes a provider is BLOCKED until a contract
   exists.
6. **No child face recognition.** Requested previously, declined, and the endpoint returns 422. This
   stays INTENTIONALLY_EXCLUDED.
7. **Deliberate back-button trapping.** The admin dashboard fills thirty history entries so Back
   cannot leave the app; in-page hash changes are ignored. Fresh page loads do honour the hash. M01
   must not break notification deep links while changing this.

## 5. What the package's QA evidence does and does not cover

The package quotes the 4 December QA report correctly. To be explicit about its limits, which the
package itself notes:

- The browser walk covered **four roles** (admin, teacher, student, parent). **Director, agent and
  superadmin have no browser coverage**, which is why INT-102 is ENHANCE, not REUSE.
- No load or concurrency testing.
- No payment-gateway, hardware-bridge, live-Drive or external-message testing.
- Accessibility was sampled on 24 screens, not all 149.
- Urdu was exercised only insofar as the toggle renders.

## 6. Requirement classification result

All 1,236 IDs classified in `REQUIREMENT_STATUS.csv`, each carrying its owning module, the evidence
strength, and how the call was made.

| Disposition | Count | Share |
|---|---|---|
| ENHANCE — the owning module exists, this capability is not all there | 868 | 70% |
| BUILD — nothing in the repository does this | 317 | 26% |
| BLOCKED — needs a contract, credential or provider | 30 | 2% |
| REUSE — evidence says it is already built | 17 | 1% |
| RESEARCH — needs measurement before it can be judged | 2 | <1% |
| INTENTIONALLY_EXCLUDED | 2 | <1% |

By stream:

| Stream | n | ENHANCE | BUILD | BLOCKED | REUSE | Other |
|---|---|---|---|---|---|---|
| LMS | 476 | 325 | 134 | 14 | 2 | 1 |
| FIN | 328 | 272 | 43 | 3 | 9 | 1 |
| INC | 216 | 166 | 49 | 1 | 0 | 0 |
| INTEGRATION | 112 | 46 | 63 | 0 | 3 | 0 |
| VCH | 64 | 54 | 0 | 8 | 2 | 0 |
| SEO | 40 | 5 | 28 | 4 | 1 | 2 |

**How to read this honestly.** ENHANCE is the commonest answer because the product already has a
module for most domains and the requirement asks for more than that module does. It is not a claim
that 70% of the work is nearly done. The `confidence` column records how each call was made:
687 rows from the domain's verified ownership, 480 from the row's own words appearing in the owning
module's files, 33 from a concept the repository demonstrably lacks, 26 from a directory-level owner
too coarse to claim more, and 10 from an explicit external-dependency or exclusion rule.

**The 17 REUSE rows still need per-row confirmation before anyone treats them as done.** They are
the strongest claims in the file and therefore the ones most worth checking.

## 7. Where the integration stream really stands

The 112 integration requirements are the ones that make the product feel like one place, and they
are the least built: **63 of 112 are BUILD**, including every `CONTEXT` and `ACTIVITY` row.

- `CONTEXT` (15 rows) — all BUILD. No course context object exists.
- `ACTIVITY` (25 rows) — all BUILD. No Activity object exists.
- `NAV` (16 rows) — BUILD. Navigation is seven hash-tab dashboards; the `/app/...` tree, the
  deep-link resolver and guardian switching do not exist.
- `GRADE` (14 rows) — ENHANCE. Marks and attempts exist with moderation and publication; a single
  grade projection across sources does not.
- `QA` (12 rows) — ENHANCE. Suites exist for four roles, not seven.

## 8. Legacy routes that must survive

`CLASS_ACTIVITY_CROSSWALK.csv` maps each of the package's 15 legacy keys to the tab that exists
today. **14 of 15 were verified present**; the fifteenth (`public.features`) has no equivalent
because there is no public feature page. Every one of those 14 is reachable from a notification
today, and M01 must keep them reachable through aliases.
