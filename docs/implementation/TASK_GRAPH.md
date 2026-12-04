# M00 — Task graph

What has to be built, in what order, and what each step depends on. Derived from
`REQUIREMENT_STATUS.csv` and the architectural findings in `BASELINE_AUDIT.md`, not from the
package's milestone table alone — the ordering below differs from it in two places, and says why.

---

## The shape of the problem

The existing product is wide and shallow where the specification is narrow and deep. 293 models
cover nearly every domain the specification names, which is why 70% of requirements classify as
ENHANCE. But the specification's organising idea — one `LearningSpace` with `Activity` objects that
reference the existing Homework, Assessment, TermPaper, OmrBatch and Marks records — **does not
exist at all**, and nothing can be built on top of it until it does.

So the critical path is not the 317 BUILD requirements spread across the streams. It is this:

```
M01 canonical route tree + deep-link aliases
      │   (nothing below has a URL to live at until this exists)
      ▼
M02 LearningSpace + Activity as references, never as copies
      │   (every LMS requirement below needs a context to hang from)
      ├──────────────┬───────────────┬────────────────┐
      ▼              ▼               ▼                ▼
M03 content     M04 assessment   M05 inclusive   M10 ecosystem
    & lessons       & grades         & offline        & analytics
                         │
                         ▼
                   GRADE projection (one published outcome from several sources)

M06 atomic finance core ──▶ M07 challans & collections ──▶ M08 advanced finance
      │  (independent of the LMS path; can run in parallel)
      ▼
   blocked at the provider boundary without a bank contract

M09 public site & SEO  (independent of both; blocked only on domain ownership)
```

## Two places this differs from the package's order

**1. The transactional core belongs before M02, not at M06.** The package puts atomic finance at
M06. But `lib/pgdoc` has no cross-table transaction, and M02's Activity-to-source references have
exactly the same integrity requirement as a journal posting: an Activity that references a
TermPaper which was never created is the same class of defect as a debit without a credit. Building
the transactional core once, early, serves both. Doing it at M06 means M02–M05 are built on
sequential saves and then reworked.

**Recommendation: insert M01.5 — native PostgreSQL transactional core and durable outbox — before
M02.** It is the single highest-risk item in the programme and everything downstream inherits it.

**2. The seven-role QA gap belongs at M00, not M11.** Director, agent and superadmin have no
browser coverage at all. M11 is where the package puts full regression, but three roles with no
coverage means every milestone in between is measured against a baseline that cannot see them.

**Recommendation: close the three-role browser gap now, as part of M00.** It is small — the walk
harness exists and needs three more logins — and it makes every later milestone's evidence real.

## Milestone breakdown with real counts

Counts are requirement IDs whose domain maps to that milestone.

| Milestone | IDs | BUILD | Depends on | First thing to do |
|---|---:|---:|---|---|
| **M00** audit & baseline | — | — | — | *done: this document set; plus close the 3-role QA gap* |
| **M01** route tree, aliases, shell | 16 (NAV) | 16 | M00 | `/app` tree beside the dashboards; alias every one of the 14 verified legacy hashes |
| **M01.5** transactional core *(inserted)* | — | — | M01 | native `pg` transaction helper + outbox table; prove debit=credit under crash |
| **M02** LearningSpace + Activity | 40 (CONTEXT, ACTIVITY) | 40 | M01.5 | `LearningSpace` from existing `Class`; `Activity` as a reference, never a copy |
| **M03** content & classroom | 60 | 44 | M02 | content repository; lesson objects; the 15 `Content repository and media` rows are all BUILD |
| **M04** assessment, OMR, grades | 55 | 12 | M02, M01.5 | GRADE projection over existing Marks/Assessment/Omr; no new gradebook store |
| **M05** inclusive & offline | 216 (INC) | 49 | M02 | accessible content authoring; AAC; assistive-technology lifecycle |
| **M06** atomic finance | 70 | 8 | M01.5 | move existing `AcJournal`/`AcLine` posting onto the transactional core |
| **M07** challans & collections | 64 (VCH) | 0 | M06 | bank/student copy split, barcodes; provider work stays BLOCKED |
| **M08** advanced finance | 120 | 35 | M06 | tax rules, multi-currency, treasury — all greenfield |
| **M09** public site & SEO | 40 | 28 | none | prerendered public HTML, sitemap, robots, per-page metadata |
| **M10** extended LMS | 150 | 95 | M02, M03 | practice engine, pathways, portfolios, badges — all greenfield |
| **M11** regression & handoff | 12 (QA) | 0 | all | seven-role E2E, load, migration rehearsal, sign-offs |

## What is blocked, and on whom

30 requirements are BLOCKED. Not one of them is blocked on engineering — each needs something only
the owner can obtain. Listing them so they are not mistaken for undone work:

| Blocked on | IDs | What unblocks it |
|---|---:|---|
| Payment provider / bank contract | 11 | a signed agreement and sandbox credentials |
| Video conferencing provider | 6 | a provider account |
| Domain ownership & search properties | 7 | DNS control, Search Console and Bing verification |
| SMS / email / WhatsApp delivery | 4 | provider accounts |
| Academic content licensing | 2 | a licence from the publisher |

Until then the correct behaviour is an adapter that reports **not connected**, never a stub that
pretends. The package says this explicitly and the existing product already does it for Drive.

## What stays excluded

Two requirements classify as INTENTIONALLY_EXCLUDED and should never move:

- Child face recognition and biometric attention surveillance. Previously requested, declined,
  endpoint returns 422.
- Covert or continuous tracking of children.

## Order of work from here

1. **Close the three-role browser gap** (director, agent, superadmin) so the baseline is honest.
2. **M01** — the `/app` route tree with every legacy hash aliased and proved by test.
3. **M01.5** — the transactional core, because M02 and M06 both depend on it.
4. **M02** — `LearningSpace` and `Activity` as references over the existing sources.
5. Then M03/M04 on the learning path and M06/M07 on the finance path, which can proceed in
   parallel from that point.

M09 (public site and SEO) depends on nothing and can be done at any time; it is the only stream
that could be delivered independently if the owner wants visible progress early.
