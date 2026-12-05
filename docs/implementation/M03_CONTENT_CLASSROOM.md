# M03 — content and classroom

Depends on M02. Built: the curriculum foundation (frameworks, outcomes, maps), the content
repository with its licensing, and lesson plans with the review that goes with them. 236 checks
across `curriculumMapChecks` (75), `contentChecks` (86) and `lessonChecks` (75).

M03 is the layer M10 is tagged against, so the work here is deliberately about **authorship and
rights** rather than about teaching. Three decisions are worth stating because they shaped the rest.

## A framework is versioned, not edited

Every lesson and question tagged against version 1 has to keep meaning version 1. So a published
framework is frozen, and a revision copies the whole outcome tree into new records with their
ancestors remapped. A school may not edit a framework somebody else published at all — the SNC is
not ours to rewrite — and the refusal names the publisher and says what to do instead (copy it, or
write your own and map across).

A shared pack is a framework with no `schoolId`: readable by every school, editable by none.

## An outcome nobody can assess is reported, not refused

`understand fractions` cannot be marked, so nothing can report on it. The verb is read out of the
statement past "students will be able to", checked against the verbs that cannot be observed
(including the two-word "be aware of"), and placed at its Bloom level.

It is **saved anyway**, with the problem said in words and listed in the audit. Refusing it would
only move the bad verb into the statement, where nothing can see it — a check that people route
around is worse than no check.

## The interesting question about content is never where the file is

This product already holds a publisher's copyrighted series. So `ContentItem` carries its licence,
its attribution, the audience it was published to and the date its licence ends, and
`utils/content/repository.js` decides who may see and who may keep — asked by the list, the item
and the download separately, because a rule enforced in two of three is not a rule.

- An item whose terms nobody recorded (`licence: 'unknown'`) is shown to **nobody**, including
  staff, except an administrator auditing the shelf. It cannot be published.
- Audiences are sets, not a ladder: `school` means staff, and a learner is not inside it. Ranking
  them would have let a learner open staff material by being further along — which the first
  version of this did, until a test caught it.
- The list drops the URL out of a refused item rather than returning it with a flag. A flag is
  something a client can ignore.
- Search runs over what the asker may see, so it cannot be used to discover that staff material
  exists.
- A lapsed licence withdraws the item with its reason and **never deletes it**, so a school can see
  what it has lost rather than finding a gap.
- Reading and keeping are separate permissions.

## Whoever writes a lesson plan does not approve it

The same separation the product already uses for leave, pay runs, exam papers and fee proofs,
checked on the server. A returned plan carries the reason. The review tray leaves out the reader's
own plans, because a tray full of work you cannot act on is a tray people stop opening.

A plan cannot be built on material its author may not see — checked at save, so a plan does not
fail in front of a class. An item whose licence lapsed *after* the plan was written shows as
unusable with the reason, rather than vanishing from the plan.

## What was built

| Area | Rows | Where |
|---|---|---|
| Frameworks, versioning, shared packs | LMS-01-01/02/05, 23-01/02 | `models/CurFramework.js`, `controllers/curriculumMapController.js` |
| Outcome tree, measurable verbs, Bloom | LMS-01-03, 23-09 | `models/CurOutcome.js`, `utils/curriculum/outcomes.js` |
| CLO↔PLO and framework crosswalks | LMS-01-04, 23-03 | `models/CurLink.js` |
| Gap and overlap detection | LMS-01-09, 23-04 | `coverage()` |
| Prerequisite graph, loops refused | LMS-01-10 | `prerequisites()` |
| Pacing against what was actually covered | LMS-23-05 | `pacing()`, reads `ChapterCoverage` |
| Outcome synonyms and near-duplicate detection | LMS-23-09 | `similar()` |
| Content repository, folders, collections, topics | LMS-03-01/02 | `models/ContentItem.js` |
| Licences, attribution, expiry, reclamation | LMS-03-05/14 | `utils/content/repository.js` |
| Captions, transcripts, alt text, repair queue | LMS-03-03/04 | `accessibilityGaps()`, `repairQueue()` |
| Versioned content, chain preserved | LMS-03-06 | `newVersion()`, `chainOf()` |
| Drive-backed items | LMS-03-07 | `source: 'drive'` |
| Permission-scoped full-text search | LMS-03-13 | `contentController.list` |
| Download permission separate from viewing | LMS-03-15 (part) | `mayDownload()` |
| Lesson plans, templates, required sections, review | LMS-01-07, 23-08 | `models/Lesson.js`, `controllers/lessonController.js` |
| Outcome tagging on content and plans | LMS-01-08 | `outcomeIds` on both |
| Urdu statements and titles throughout | LMS-01-12 | `*Ur` fields |

## What was deliberately not built, and why

**Belongs with M10, which depends on M03 rather than the other way round.** Building half of it here
would have meant two owners for the same records: interactive video questions at timestamps
(LMS-03-08, 24-01), branching scenarios, image hotspots, audio answers, dictation, drag and drop,
graph and equation interaction, simulation embeds (LMS-24-02…10), and outcome-level remediation
plans (LMS-01-13), which need the mastery model M10 introduces.

**Belongs with M05.** Offline content packages (part of LMS-03-15) need M05's offline work.

**Cannot be built honestly on this platform, and should not be faked.** The backend is one Vercel
serverless function with a 60-second ceiling, no workers and no media pipeline:

- **File virus scanning (LMS-03-09).** There is no scanner here, and a function that returned
  "clean" without scanning would be worse than nothing, because people would rely on it.
- **Adaptive image and video delivery (LMS-03-10)** and **transcoded low-bandwidth alternatives
  (part of LMS-03-11).** Transcoding needs a worker and object storage. What *is* done is honest:
  size and duration are recorded and shown, so somebody on a slow connection knows what they are
  about to open.

Either would need a media service alongside the app. That is an infrastructure decision for the
owner, not something to approximate in a request handler.

**Partially done, and marked as such rather than claimed.**

- Curriculum evidence and inspection export (LMS-01-11, 23-10): the audit endpoint returns the
  data; there is no PDF or CSV export of it yet.
- Cross-campus curriculum gap map (LMS-23-04): coverage works per class and per framework, not
  aggregated across campuses.
- Year-to-year version compare (LMS-23-07): versions are chained and comparable, but there is no
  endpoint that diffs two of them.
- Accreditation evidence cross-links (LMS-01-14): `CurLink` can carry them, but it is not joined to
  the existing `AccStandard` records from E32.
- Cross-subject thematic units (LMS-23-06) and document annotations (LMS-03-12): not started.
- Accessibility repair is a queue a person works through. Nothing auto-generates a caption, because
  nothing here can.

`REQUIREMENT_STATUS.csv` has **not** been rewritten: it is the M00 baseline, and editing its
dispositions would destroy the record of what the audit found. This document is the delta.

## One defect found on the way

The access token carries only ids — no name. Six controllers read `req.user.name` to fill a
`createdByName` or `reviewedByName`, so every one of those audit fields had been saved **blank**.
`authenticate` already resolves `req.actorName` from the record for exactly this purpose, and the
three M03 controllers plus `backupController` now use it. The other three already did.
