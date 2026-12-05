# M05 — inclusive support and services

Depends on M02. Extends the support plans from pass 30 rather than sitting beside them, and keeps
the line those drew: **what to do is not private, why is**. 117 checks in `supportServicesChecks`.

Four things here are refusals rather than features, each enforced on the server.

## Speech is never the only way a learner may answer

A communication passport that accepts `spoken` alone is **refused**. A child who cannot speak would
have no permitted way to answer at all, and the only moment to catch that is when somebody writes
the passport. `acceptedResponses` is what the exam and assignment code reads, so there is no
separate place where speech could be made compulsory.

## A device records who signed for it, not where it is

INC-142 asks for custody without invasive person tracking, and that shaped `AssistiveDevice` more
than anything else: **there is no field for where a device is**. A device issued to a child stands
in for the child, so a product that records one records the other. What is kept is a custody chain
(who took responsibility, when) and a `baseLocation`, which is a cupboard.

Sending `location`, `gps`, `tracker` or `lastSeenAt` to the device endpoint is refused **by name**,
with the reason — rather than silently ignored, because a field that is quietly dropped gets
re-added by the next person who wants it.

## A device does not go to a child until a guardian has confirmed it

Checked before the loan opens, not chased afterwards. A family that has not agreed to be
responsible for a tablet has not agreed, and a loan recorded without that is a bill waiting to land
on them. Which guardian confirmed is recorded too.

## A provider is booked only for what they are approved to do

A provider with no approved scope cannot be created, because they could then be booked for
anything. Booking outside the scope is refused and the refusal names the scope. A lapsed
registration is refused with the date it lapsed, and shown on the provider list before anybody
tries.

## Nothing here claims the support worked

`ServiceSession` has **no field for a clinical outcome, a diagnosis or a measure of improvement**
(INC-118). A school management system is not a clinical record, and a `progress` field with a
number in it would be used as evidence that therapy worked — a claim this product cannot
substantiate and must not appear to. What is recorded is delivery: happened, did not happen, how
long, who was there. The fidelity report says so in its own output.

What it does measure is the gap between agreed and delivered, and whose side a failure was on. A
session the school cancelled and one the family missed are different problems, and only one of
them is the school's — so the state change is refused until somebody says which.

## The report that can leave the building

`utilisation` answers the question a school is actually asked: not what it bought, but **what it
could not provide**. Refused requests are kept with their reason, and the report groups them.

Small groups are suppressed, so it can be shown to a board or a funder without naming a child — a
school with two refused requests would otherwise be publishing those two children. The threshold is
the school's own, read from its analytics measure definitions (E25), and the highest in force wins:
a school that set 10 for privacy has said it wants 10.

## An adult decides for themselves

Guardian access to a support plan, a therapy record and a communication passport is granted because
the person is a child; it does not become the guardian's to keep (INC-165). The answer is not "the
guardian is removed" — the school cannot know a family's arrangements — but "the default no longer
applies, and somebody has to ask". A list of who turns 18 within two months lets a school ask
before the day rather than after.

## What was built

| Area | Rows | Where |
|---|---|---|
| Communication passport, staff view, family review | INC-053/054/060/061/062 | `models/CommPassport.js` |
| Accepted responses, speech never alone | INC-058/062 | `savePassport` |
| Staff acknowledgement, per term | INC-060, 158 | `acknowledgePassport` |
| Provider qualification and approved scope | INC-110 | `models/SpecialistProvider.js`, `bookable()` |
| Scoped provider access to case material | INC-116 | `caseViewFor()` |
| Service commitments, frequency agreed | INC-109 | `models/ServiceCommitment.js` |
| Booking with room and equipment, clashes refused | INC-111 | `book()` |
| Session states, duration, modality, whose side | INC-112/113 | `models/ServiceSession.js`, `recordSession()` |
| Fidelity against the plan's agreed frequency | INC-114 | `fidelity()` |
| Outside referral with family authorisation | INC-117 | `saveCommitment` |
| No clinical outcome claims | INC-118 | the absence of a field, and the report's own note |
| Device register, compatibility, personalisation | INC-140 | `models/AssistiveDevice.js` |
| Loan with condition and guardian confirmation | INC-141 | `models/DeviceLoan.js`, `issue()` |
| Custody without person tracking | INC-142 | no location field; the refusal in `saveDevice` |
| Preventive maintenance and replacement | INC-143 | `serviceDueOn`, recomputed on service |
| Spare pool and fault cover | INC-145 | `takeBack()` reports whether a spare exists |
| Funding code and procurement trail | INC-146, 167 | `models/SupportFunding.js` |
| Aid request linked to budget and authorisation | INC-168 | `request()`, `decide()` |
| Restricted funds and eligibility evidence | INC-170 | `SupportFunding.restricted` |
| Vendor invoice matched against delivered service | INC-172 | `matchInvoice()` |
| Family out-of-pocket transparency | INC-174 | `familyPays`, said when asked for |
| Utilisation and unmet need without identifying | INC-175 | `utilisation()` |
| Age of majority distinct from guardian default | INC-165 | `majority()`, `reachingMajority()` |

## What was deliberately not built

**Not started, and not claimed:** interpreter scheduling as its own bookable resource (INC-056) —
`interpreterLanguage` is on the passport but there is no interpreter roster; Pakistan Sign Language
content reference (INC-057), which is a licensing question of the same kind M03 handles and needs
a rights holder before anything is built; captions for live announcements (INC-059); accessible
housing and placement, proctoring bookings, course material conversion, transition passports,
vocational goals and job-coach scheduling (INC-159…164, 166); preventive maintenance *tickets* and
training session tracking as records of their own (INC-144) — training is recorded as a funding
request of kind `training` and nothing finer.

**Belongs with M03 or M10:** accessible content captions and transcripts (INC-044/045) are already
done in M03's content repository; text-to-speech availability notices (INC-047) and offline
accessible lessons with sync status (INC-050) need M10 and the offline work respectively.

**Accessible formats inventory (INC-147)** is M03's `ContentItem` with its accessibility fields;
borrowing history for those is the content download record, not a second register.

## Two defects found on the way

1. **`utils/advancement/service.js` could never read a school's suppression threshold.** It looked
   in `AppSetting`, which is a platform-wide key/value store with **no `schoolId` column at all**,
   so the lookup never matched and every school silently got 5 — including one that had set 10 for
   exactly this reason. Both that function and M05's now read the analytics measure definitions,
   where a school actually publishes the value, and take the highest in force.
2. The access token carries no name (found in M03, fixed there and in `backupController`).
