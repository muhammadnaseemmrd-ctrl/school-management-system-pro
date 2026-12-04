# M00 — Migration plan

How to add the specification's structures to a live product without duplicating a learner, a grade,
a fee balance or an approval — the package's second governing rule, and the one most easily broken
by accident.

---

## 1. The rule that decides every schema question

> *"Do not create second learners, term papers, grades, fee balances or independent approvals."*

Every new table below is therefore a **reference**, not a copy. `Activity` holds the id of the
`Homework`, `Assessment`, `TermPaper` or `OmrBatch` that owns the data; it never holds a question,
a mark or a due date of its own. If a field appears in both places, the source wins and the
Activity's copy is a bug.

The test for this is mechanical and should be written before the models: *delete the Activity and
nothing academic is lost; delete the source and the Activity is orphaned.* That asymmetry is the
proof that ownership stayed where it was.

## 2. What `lib/pgdoc` allows, and what it does not

`lib/pgdoc` stores each model as a Postgres table with a `jsonb` document column plus real columns
for indexed fields, and accepts the Mongoose API. Two things follow:

- **Adding a model is cheap and non-destructive.** A new model creates a new table on first use; no
  existing table is touched. The first request after a deploy pays for the creation, which is why
  the live site is slow on its first call after a deploy.
- **There is no cross-table transaction.** `await a.save(); await b.save();` can leave `a` written
  and `b` not. The accounting module is double-entry but not atomic today.

So migrations split into two kinds, and only the second is risky.

## 3. Additive migrations — safe, reversible, no downtime

New models, new fields with defaults, new indexes. These need no data movement and roll back by
not being used.

| Milestone | New models | Notes |
|---|---|---|
| M02 | `LearningSpace`, `Activity`, `SpaceMembership` | `LearningSpace` is derived from an existing `Class`, `RegSection` or `TrCohort`, and holds its id. Membership is derived from the existing roster, not re-entered. |
| M03 | `Lesson`, `ContentItem`, `ContentLicense` | `ContentItem` references `StoredFile`; licensing metadata is new. |
| M04 | `GradeProjection` | A read model only. It must be derivable from `Marks` + `AssessAttempt` + `OmrScan` at any moment; if it ever holds a grade that cannot be recomputed, it has become a second gradebook. |
| M06 | `AcOutbox` | Durable events for cross-module consequences. |
| M08 | `TaxRule`, `Currency`, `ExchangeRate` | Greenfield. |

**Backfill rule:** every one of these is populated by a bounded, idempotent cron sweep that can be
run repeatedly, not by a single long migration. The 60-second ceiling makes a one-shot backfill
impossible for a school with real data.

## 4. The one structural migration: the transactional core

This is the only change that touches how existing data is written, and it is the highest-risk item
in the programme.

**What it is.** A native `pg` client with real `BEGIN`/`COMMIT`, used by a small posting service
that writes a journal and its lines in one transaction, and appends to an outbox in the same
transaction.

**Why it cannot be deferred.** Both the Activity-to-source reference (M02) and the journal posting
(M06) need the same guarantee. Building it once, early, is cheaper than building M02–M05 on
sequential saves and reworking them.

**How to introduce it without breaking what works.**

1. Add the transactional helper beside `lib/pgdoc`, not inside it. Nothing existing changes.
2. Write the new posting service to use it, behind a feature flag, for **new** journals only.
3. Run both paths in parallel on a copy of real data and compare balances daily.
4. Move existing posting call sites one at a time, each with its own test, starting with the one
   with the fewest callers (`GivingFund`) and ending with the one with the most (`FeePayment`).
5. The old path stays until every call site has moved and a full period has closed cleanly on the
   new one.

**Rollback:** the flag. Because step 2 only affects new journals, turning the flag off stops new
writes on the new path and leaves every existing row valid under the old one.

## 5. Route migration, and the thing that will break

M01 introduces `/app/...`. The danger is not the new routes; it is the notifications already sitting
in people's bells pointing at `/teacher/dashboard#/omr`.

**What is already known about this surface**, from the QA pass at this commit:

- 14 of the package's 15 legacy route keys were verified to exist today
  (`CLASS_ACTIVITY_CROSSWALK.csv`).
- Each dashboard accepts hashes from a **hand-written list**, and six screens were missing from it
  until recently — a drift that a test now catches.
- A fresh page load honours the hash; an in-page hash change does not, and Back is deliberately
  trapped.

**The migration therefore is:**

1. Build `/app/...` beside the dashboards. Do not move anything.
2. For every legacy hash, add an alias that resolves to the canonical route, and extend the existing
   `notifyLinkChecks` suite so it resolves **both** forms. That suite already reads every link out
   of the source and checks it against what the dashboard will open; it is the natural place for
   this and it will fail the build if an alias is missed.
3. Only once every alias is proved, change `resolveNotificationLink` to emit canonical routes for
   **new** notifications. Old rows keep their old links and the aliases keep working.
4. Leave the dashboards in place until the `/app` tree has been through a full term of use.

**What must not happen:** rewriting stored `Notification.link` values. They are a historical record
of what a person was told; an alias is reversible and a data rewrite is not.

## 6. Checksums and evidence

Every migration step produces, before and after:

- row counts per affected table,
- for finance, the trial-balance total and the count of unbalanced journals (which must be zero
  both times),
- for learning, the count of Activities whose source id does not resolve (which must be zero),
- the test-suite result at that commit.

These are recorded in the milestone's own note. A migration without a before-and-after count is not
finished, whatever the code does.

## 7. What is explicitly not migrated

- **The existing dashboards.** They stay until the `/app` tree is proven.
- **Stored notification links.** Aliased, never rewritten.
- **Issued documents.** Immutable by design; a mistake is revoked and reissued, never edited.
- **Attendance corrections, grade changes, acting-session pending changes.** All append-only
  histories. New structures read them; nothing rewrites them.
- **The seeded demo school.** The demo passwords in `scripts/seedDemo.js` should be changed or
  removed before a real school uses the live site; that is a deployment action, not a migration.
