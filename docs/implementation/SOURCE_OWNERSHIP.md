# M00 — Source ownership

Which part of the code owns each requirement domain, and what is genuinely there. This is the map
that decided every row in `REQUIREMENT_STATUS.csv`: a requirement's evidence was only counted when
it came from the module named here, because an unrestricted keyword match read "standards
frameworks" and pointed at `Teacher.js`, which would have reported a missing feature as built.

The rule the package sets is *"do not assert any item missing without inspecting the source"*. The
converse matters more: do not assert anything built without it either.

| Domain | Stream | IDs | Owning source | Baseline | What is actually there |
|---|---|---:|---|---|---|
| 03 Banking, collections and reconciliation | FIN | 15 | `backend/models/BankStatementBatch.js`<br>`backend/models/BankStatementLine.js`<br>`backend/models/PaymentProof.js` | **ENHANCE** | Statement import, matching, manual proof approval and reconciliation exist. There is no bank API or gateway. |
| 01 Ledger and financial foundation | FIN | 14 | `backend/models/AcAccount.js`<br>`backend/models/AcJournal.js`<br>`backend/models/AcLine.js` | **ENHANCE** | Double entry with a chart of accounts, balanced journals, periods and maker-checker exists. It is not atomic: lib/pgdoc has no cross-table transaction, which the package calls out as the first thing to fix. |
| 02 Tuition, AR and student billing | FIN | 14 | `backend/models/FeeStructure.js`<br>`backend/models/FeeCharge.js`<br>`backend/models/FeeInvoice.js` | **ENHANCE** | Fee setup, rules, charges, invoices, adjustments and a per-student position exist and are tested end to end. |
| 04 Payables and supplier management | FIN | 13 | `backend/models/PcVendor.js`<br>`backend/models/PcInvoice.js`<br>`backend/models/PcOrder.js` | **ENHANCE** | Requisition, vendor, order, receipt, invoice and payment with separation of duties exist. Vendor credits and ageing do not. |
| 06 Budgets, forecasts and planning | FIN | 13 | `backend/models/AcBudget.js`<br>`backend/models/PcBudget.js`<br>`backend/models/PcBudgetLine.js` | **ENHANCE** | Budgets exist with approval by a second person; forecasting does not. |
| 15 Financial close, audit and risk controls | FIN | 13 | `backend/models/AcPeriod.js`<br>`backend/models/AuditFinding.js`<br>`backend/models/AuditLog.js` | **ENHANCE** | Period close, audit findings and an append-only trail exist. |
| 05 Procurement and spend management | FIN | 12 | `backend/models/PcRequisition.js`<br>`backend/models/PcContract.js`<br>`backend/models/PcVariation.js` | **ENHANCE** | Full procurement module exists. |
| 10 HR, payroll and employee finances | FIN | 12 | `backend/models/PayrollBatch.js`<br>`backend/models/PayrollRule.js`<br>`backend/models/StaffAdvance.js` | **ENHANCE** | Payroll with maker-checker, immutable payslips, advances and settlement exist. |
| 11 Funds, donations, grants and endowments | FIN | 12 | `backend/models/AcFund.js`<br>`backend/models/GivingFund.js`<br>`backend/models/DonorGift.js` | **ENHANCE** | Funds, restricted spending, gifts, pledges and campaigns exist. Gifts are not posted to the ledger. |
| 14 Tax, compliance and regional localization | FIN | 12 | *(nothing owns this)* | **BUILD** | No tax rules, withholding or statutory return support exists. |
| 16 Reporting, BI and data exploration | FIN | 12 | `backend/models/AnMetric.js`<br>`backend/controllers/analyticsController.js` | **ENHANCE** | Scheduled metrics exist; no ad-hoc exploration. |
| 22 Integrations, export and system migration | FIN | 12 | `backend/models/Connector.js`<br>`backend/models/IntState.js`<br>`backend/controllers/dataioController.js` | **ENHANCE** | Connectors, webhooks, imports and rollover exist. |
| 07 Projects, renovations and capital planning | FIN | 11 | `backend/models/PcProject.js`<br>`backend/models/PcPlan.js`<br>`backend/models/PcFund.js` | **ENHANCE** | Projects, plans, funds and variations exist. |
| 12 Higher education student finance | FIN | 11 | `backend/models/RegStudentProgram.js`<br>`backend/models/FeeCharge.js` | **BUILD** | No per-credit billing, aid packaging or disbursement exists. |
| 18 Finance automation and AI | FIN | 11 | `backend/models/AiPolicy.js` | **BUILD** | No finance automation or anomaly detection exists. |
| 21 Security, privacy and administration | FIN | 11 | `backend/utils/permissions.js`<br>`backend/models/PermissionGrant.js`<br>`backend/models/Consent.js` | **ENHANCE** | As the privacy domain above. |
| 08 Assets, depreciation and leases | FIN | 10 | `backend/models/PcAsset.js`<br>`backend/models/PcAssetEvent.js` | **ENHANCE** | An asset register with events exists. Depreciation runs and leases do not. |
| 09 Inventory, library, store and cost accounting | FIN | 10 | `backend/models/StSku.js`<br>`backend/models/StMovement.js`<br>`backend/models/StCount.js` | **ENHANCE** | Store stock, movements, counts and refunds, and a library with loans and fines, exist. Store sales post to the ledger; library charges do not. |
| 13 Multi-entity, campus and intercompany | FIN | 10 | `backend/models/Organization.js`<br>`backend/models/Campus.js`<br>`backend/controllers/directorController.js` | **ENHANCE** | Organisations, campuses and a group finance roll-up exist. Intercompany postings and consolidation do not. |
| 17 Multi-currency, treasury and debt | FIN | 10 | *(nothing owns this)* | **BUILD** | Single currency only. No treasury, no debt, no FX. |
| 19 Student and family finance UX | FIN | 10 | `frontend/src/components/fees`<br>`backend/controllers/feeCenterController.js` | **ENHANCE** | Families see charges, send proof and watch status; the journey is tested end to end. |
| 20 SaaS vendor billing and agents | FIN | 10 | `backend/models/Plan.js`<br>`backend/models/SaaSInvoice.js`<br>`backend/models/Agent.js` | **ENHANCE** | Plans, invoices, subscription payments, agents, commissions and payouts exist. Payment is recorded by the owner by hand. |
| Student finance | FIN | 10 | `backend/models/FeeInvoice.js`<br>`backend/models/FeeCharge.js` | **ENHANCE** | Student billing exists. |
| Collections | FIN | 10 | `backend/models/PaymentProof.js`<br>`backend/models/FeePayment.js` | **ENHANCE** | Manual collection with proof approval exists; no dunning engine. |
| Fund and grants | FIN | 9 | `backend/models/AcFund.js`<br>`backend/models/GivingFund.js` | **ENHANCE** | Funds exist. |
| Close and reports | FIN | 9 | `backend/models/AcPeriod.js` | **ENHANCE** | Period close exists. |
| Integrity | FIN | 8 | `backend/models/OmrReview.js`<br>`backend/models/AiAudit.js` | **ENHANCE** | As above. |
| Procure pay | FIN | 8 | `backend/models/PcInvoice.js` | **ENHANCE** | Procurement to payment exists. |
| Compliance | FIN | 8 | `backend/models/AuditLog.js`<br>`backend/models/AuditFinding.js` | **ENHANCE** | Audit trail and findings exist. |
| UX and adoption | FIN | 8 | `frontend/src/pages` | **ENHANCE** | Seven dashboards with a visual guide exist. |
| Platform security & governance | INC | 12 | `backend/utils/permissions.js`<br>`backend/models/AuditLog.js`<br>`backend/models/Consent.js` | **ENHANCE** | As above. |
| Individual learning & support plans | INC | 11 | `backend/models/SupportPlan.js`<br>`backend/controllers/inclusionController.js`<br>`backend/utils/support/catalogue.js` | **ENHANCE** | Support plans with the private need / shared adjustment split, consent, review dates and goals exist and are tested. |
| Accessible content & digital LMS | INC | 11 | `frontend/src/components` | **ENHANCE** | 24 screens verified clean at WCAG 2 A and AA; accessible content authoring does not exist. |
| Exam and assessment accessibility | INC | 11 | `backend/models/AssessAccess.js`<br>`backend/controllers/inclusionController.js` | **ENHANCE** | Standing exam arrangements flow from a support plan to the exam officer for approval, with extra time, large text, read aloud and separate sitting. |
| Intake & equitable enrollment | INC | 10 | `backend/models/AdmissionApplication.js`<br>`backend/models/AdmissionCapacity.js` | **ENHANCE** | Admissions exist; equity controls do not. |
| Case management & chronology | INC | 10 | `backend/models/CareCase.js`<br>`backend/models/CareNote.js`<br>`backend/models/CareGoal.js` | **ENHANCE** | Care cases, notes, goals, appointments and an access log exist. Time-based escalation does not. |
| UDL and differentiated teaching | INC | 10 | `backend/utils/support/catalogue.js` | **ENHANCE** | 37 adjustments across 8 categories exist; UDL planning does not. |
| Communication, speech & AAC | INC | 10 | *(nothing owns this)* | **BUILD** | No AAC or speech support exists. |
| Mobility, buildings & evacuation | INC | 10 | `backend/models/SchoolFacilities.js`<br>`backend/models/SafetyDrill.js` | **ENHANCE** | Facilities with caveats and drills exist; personal evacuation plans do not. |
| Specialist therapy & service delivery | INC | 10 | `backend/models/CareAppointment.js` | **BUILD** | Appointments exist; therapy service delivery and minutes do not. |
| University, training & transition | INC | 10 | `backend/models/RegException.js`<br>`backend/models/TrLearner.js` | **BUILD** | No transition planning exists. |
| Analytics, service quality & safeguarding | INC | 10 | `backend/models/AnMetric.js`<br>`backend/models/CareReport.js` | **ENHANCE** | Care reporting and metrics exist. |
| Workforce training & institution readiness | INC | 10 | `backend/models/TrCourse.js` | **ENHANCE** | Training module exists. |
| Vision, braille & independent mobility | INC | 9 | `backend/utils/support/catalogue.js` | **ENHANCE** | Large print and braille are adjustments in the catalogue; no braille production. |
| Hearing & Deaf access | INC | 9 | `backend/utils/support/catalogue.js` | **ENHANCE** | Sign language is an adjustment; no captioning. |
| Sensory, neurodivergent & cognitive supports | INC | 9 | `backend/utils/support/catalogue.js` | **ENHANCE** | Quiet space and sensory adjustments exist in the catalogue. |
| Health coordination & emergency needs | INC | 9 | `backend/models/HealthPlan.js`<br>`backend/models/HealthIncident.js`<br>`backend/models/MedicationLog.js` | **ENHANCE** | Health plans, incidents and medication logs exist. |
| Parent and learner participation | INC | 9 | `backend/models/SupportPlan.js`<br>`backend/models/GuardianLink.js` | **ENHANCE** | Family agreement is recorded and required; a learner-owned dashboard does not exist. |
| Assistive technology lifecycle | INC | 9 | `backend/utils/support/catalogue.js`<br>`backend/models/PcAsset.js` | **BUILD** | Assistive devices are a facility flag; no device lifecycle exists. |
| Inclusive transport & campus services | INC | 9 | `backend/models/TpPlan.js`<br>`backend/models/TpVehicle.js`<br>`backend/models/SchoolFacilities.js` | **ENHANCE** | Transport and accessible-transport facility flags exist. |
| Funding, scholarship & resource planning | INC | 9 | `backend/models/FeeRule.js`<br>`backend/models/GivingFund.js` | **BUILD** | No inclusion-specific funding model exists. |
| AI and inclusive content governance | INC | 9 | `backend/models/AiPolicy.js` | **ENHANCE** | AI policy and review gate exist. |
| ACTIVITY | INTEGRATION | 25 | *(nothing owns this)* | **BUILD** | No Activity object exists. Homework, Assessment, TermPaper, OmrBatch and Marks each own their own screens today. |
| NAV | INTEGRATION | 16 | `frontend/src/App.jsx`<br>`frontend/src/utils/notificationLink.js` | **BUILD** | Navigation today is seven hash-tab dashboards. The canonical /app/... route tree, deep-link resolver and guardian switching do not exist. |
| CONTEXT | INTEGRATION | 15 | *(nothing owns this)* | **BUILD** | No LearningSpace or course context object exists anywhere in the repository. |
| GRADE | INTEGRATION | 14 | `backend/models/Marks.js`<br>`backend/models/AssessAttempt.js` | **ENHANCE** | Marks and attempts exist with moderation and publication; a single grade projection across sources does not. |
| FINANCE | INTEGRATION | 12 | `backend/models/AcJournal.js`<br>`backend/models/FeeInvoice.js` | **ENHANCE** | Integration contracts over the existing finance core. |
| QA | INTEGRATION | 12 | `backend/test`<br>`qa` | **ENHANCE** | 61 backend suites, a cross-role journey suite, a link audit and a browser walk exist. |
| INCLUSION | INTEGRATION | 10 | `backend/models/SupportPlan.js` | **ENHANCE** | Integration contracts over the existing inclusion module. |
| SEO | INTEGRATION | 8 | *(nothing owns this)* | **BUILD** | The public marketing surface is a single-page app with one title. |
| Mobile, offline, language | LMS | 16 | `frontend/public/sw.js`<br>`backend/models/SyncMutation.js`<br>`frontend/src/i18n` | **ENHANCE** | A service worker, offline queue and whole-text-node Urdu translation exist. There is no installable app and newer screens are English with Urdu labels. |
| Course lifecycle and authoring | LMS | 15 | `backend/models/RegCourse.js`<br>`backend/models/RegSection.js`<br>`backend/models/TrCourse.js` | **ENHANCE** | Two course systems exist and neither serves school classes: Reg* for higher education, Tr* for short courses. No authoring, versioning, clone or publish states. |
| Content repository and media | LMS | 15 | `backend/models/BookLibrary.js`<br>`backend/models/StoredFile.js`<br>`backend/models/EyMedia.js` | **BUILD** | Files can be uploaded and a shared Drive can be browsed. There is no content repository with collections, licensing metadata, captions or transcripts. |
| Interactive practice | LMS | 15 | *(nothing owns this)* | **BUILD** | No practice engine, question drilling or adaptive sequencing exists. |
| Assessment and examination | LMS | 15 | `backend/models/Assessment.js`<br>`backend/models/AssessAttempt.js`<br>`backend/models/Exam.js` | **ENHANCE** | Quizzes, online exams, sealed papers, seeded variants and term papers from taught chapters all exist and are tested. Blueprints by outcome do not. |
| AI teaching and academic integrity | LMS | 15 | `backend/models/AiPolicy.js`<br>`backend/models/AiAudit.js`<br>`backend/models/AIApproval.js` | **ENHANCE** | An AI policy, audit trail and human approval gate exist, with term-paper generation from taught chapters. |
| Interoperability and migration | LMS | 15 | `backend/models/ImportJob.js`<br>`backend/controllers/dataioController.js`<br>`backend/models/RolloverRun.js` | **ENHANCE** | Import from spreadsheets across fourteen modules and year rollover exist. |
| Learning security and governance | LMS | 15 | `backend/utils/permissions.js`<br>`backend/models/AuditLog.js` | **ENHANCE** | Permission catalogue and audit log exist. |
| Curriculum and standards | LMS | 14 | `backend/models/Textbook.js`<br>`backend/models/ChapterCoverage.js`<br>`backend/models/Subject.js` | **BUILD** | Textbooks and chapter coverage exist. Learning standards, outcomes (CLO/PLO) and curriculum maps do not; AccStandard is accreditation, a different thing. |
| Assignments and submissions | LMS | 14 | `backend/models/Homework.js`<br>`backend/controllers/homeworkController.js` | **ENHANCE** | Homework can be set, handed in and graded. Rubric-linked submission, resubmission, late policy and plagiarism checks are not there. |
| Gradebook, rubrics and feedback | LMS | 14 | `backend/models/Marks.js`<br>`backend/models/Rubric.js`<br>`backend/controllers/marksController.js` | **ENHANCE** | Marks, rubrics, moderation and publication exist. A gradebook as a единый object, weighting schemes and feedback banks do not. |
| Pathways and mastery | LMS | 14 | *(nothing owns this)* | **BUILD** | No learning pathway, prerequisite graph or mastery tracking exists. |
| Early years and foundational literacy | LMS | 14 | `backend/models/EyProfile.js`<br>`backend/models/EyObs.js`<br>`backend/models/EyFramework.js` | **ENHANCE** | A full early-years module exists: rooms, ratios, care logs, observations, framework and family diary. Foundational literacy progressions do not. |
| Learning analytics and intervention | LMS | 14 | `backend/models/AnMetric.js`<br>`backend/models/AnRun.js`<br>`backend/models/AnAction.js` | **ENHANCE** | A scheduled metric engine with actions exists. Learner-level early warning and intervention tracking do not. |
| Platform operations and reliability | LMS | 14 | `backend/models/Backup.js`<br>`backend/models/RestoreDrill.js`<br>`backend/models/BackupRun.js` | **ENHANCE** | Backups, restore drills and bounded cron sweeps exist. There are no background workers; the function has a 60s ceiling. |
| Collaboration and communication | LMS | 13 | `backend/models/CmThread.js`<br>`backend/models/CmMessage.js` | **ENHANCE** | Family and staff messaging exists with delivery records. Course-level discussion, co-teaching and comments do not. |
| Commerce and enrolment | LMS | 13 | `backend/models/TrOrder.js`<br>`backend/models/TrCoupon.js`<br>`backend/models/TrBundle.js` | **ENHANCE** | Orders, coupons, bundles and entitlement gating exist for training. There is no payment gateway anywhere in the product. |
| Live and blended learning | LMS | 12 | *(nothing owns this)* | **BLOCKED** | Needs a video provider contract; nothing is wired and the package says to keep it off until one exists. |
| Credentials and certificates | LMS | 12 | `backend/models/TrCredential.js`<br>`backend/models/DocTemplate.js`<br>`backend/models/DocIssuance.js` | **ENHANCE** | Training credentials and immutable issued documents with serials exist. Open Badges, verification pages for learning credentials and expiry do not. |
| Skills and professional training | LMS | 12 | `backend/models/TrCourse.js`<br>`backend/models/TrCohort.js`<br>`backend/models/TrProgress.js` | **ENHANCE** | Short courses, cohorts, progress, submissions, credentials, sponsorship and commerce exist. |
| Assessment integrity and fair evaluation | LMS | 12 | `backend/models/OmrScan.js`<br>`backend/models/OmrReview.js`<br>`backend/models/AssessAccess.js` | **ENHANCE** | OMR with human review of doubtful marks, blind double marking and access arrangements exist. |
| Standards, integrations and data portability | LMS | 12 | `backend/utils/integrations/oneroster.js`<br>`backend/models/Connector.js`<br>`backend/models/WebhookDelivery.js` | **ENHANCE** | OneRoster v1.1 read, an open read API, LTI and SSO exist. QTI, Common Cartridge and xAPI do not. |
| Course operations and integration reliability | LMS | 12 | `backend/models/SyncMutation.js`<br>`backend/models/SyncConflict.js`<br>`backend/models/ImportJob.js` | **ENHANCE** | Offline sync with revisions and a conflict inbox exists, and imports report per-row results. |
| Portfolios and learner evidence | LMS | 11 | *(nothing owns this)* | **BUILD** | No portfolio object exists. |
| Interactive media and simulation | LMS | 11 | *(nothing owns this)* | **BUILD** | No interactive media runtime (H5P, SCORM, xAPI) exists. |
| AI tutor, teacher agent and safety | LMS | 11 | `backend/models/AssistantDraft.js`<br>`backend/models/AiPolicy.js` | **ENHANCE** | A drafting assistant with review exists; no learner-facing tutor. |
| Privacy, security and academic safeguards | LMS | 11 | `backend/utils/permissions.js`<br>`backend/models/PrivacyRequest.js`<br>`backend/models/DisclosureLog.js` | **ENHANCE** | Scoped grants, break-glass with review, access logs, subject access requests and disclosure logs exist. |
| Engagement and gamification | LMS | 10 | *(nothing owns this)* | **BUILD** | No points, streaks or badges exist. |
| Curriculum governance and crosswalks | LMS | 10 | `backend/models/AccStandard.js`<br>`backend/models/AccEvidence.js` | **BUILD** | Accreditation standards and evidence exist but are not learning standards; no curriculum crosswalk exists. |
| Evidence, mastery and learning science | LMS | 10 | *(nothing owns this)* | **BUILD** | Nothing in the repository models mastery evidence or spacing. |
| University, college and research workflows | LMS | 10 | `backend/models/RegProgram.js`<br>`backend/models/RegTranscript.js`<br>`backend/models/RegGradeChange.js` | **ENHANCE** | Programmes, versions, enrolment, transcripts, grade changes and appeals exist. Research workflows do not. |
| Enterprise, workforce and professional learning | LMS | 10 | `backend/models/TrSponsor.js`<br>`backend/models/TrEntitlement.js` | **ENHANCE** | Sponsored seats and entitlements exist; workforce competency frameworks do not. |
| Creators, course commerce and growth | LMS | 10 | `backend/models/TrOrder.js` | **BUILD** | No creator or marketplace surface exists. |
| Analytics, metrics and learning experience | LMS | 10 | `backend/models/AnMetric.js` | **ENHANCE** | School analytics exist; learning-experience analytics do not. |
| Multilingual, offline and inclusive learning | LMS | 10 | `frontend/src/i18n`<br>`backend/models/TranslationOverride.js` | **ENHANCE** | As above. |
| Sales, implementation and educational outcomes | LMS | 10 | `backend/models/Lead.js`<br>`backend/models/Quote.js`<br>`backend/models/Testimonial.js` | **ENHANCE** | Leads, quotes, agents, commissions and a help desk exist. |
| Foundational literacy and early years | LMS | 9 | `backend/models/EyFramework.js`<br>`backend/models/EyObs.js` | **ENHANCE** | As above. |
| Collaborative and social learning | LMS | 8 | *(nothing owns this)* | **BUILD** | No group work, peer review or shared workspace exists. |
| Credentials, portfolio and employability | LMS | 8 | `backend/models/TrCredential.js` | **BUILD** | Employability and portfolio surfaces do not exist. |
| Canonical domain | SEO | 1 | *(nothing owns this)* | **BLOCKED** | Needs domain ownership the owner holds. |
| Brand consistency | SEO | 1 | `frontend/src/pages/Home.jsx` | **ENHANCE** | A public home page and About exist. |
| Public HTML | SEO | 1 | `frontend/index.html` | **BUILD** | The app is a client-rendered SPA; there is no server-rendered public HTML. |
| Public routing | SEO | 1 | `frontend/src/App.jsx` | **ENHANCE** | Public routes exist but are client-rendered. |
| Private boundary | SEO | 1 | `backend/middleware/auth.js` | **REUSE** | Every private API requires a token; the public surface carries no institutional data. |
| Sitemap | SEO | 1 | *(nothing owns this)* | **BUILD** | No sitemap exists. |
| Robots | SEO | 1 | *(nothing owns this)* | **BUILD** | No robots.txt exists. |
| Indexing headers | SEO | 1 | *(nothing owns this)* | **BUILD** | No indexing headers are set. |
| Search Console | SEO | 1 | *(nothing owns this)* | **BLOCKED** | Needs the owner to verify the property. |
| Bing Webmaster | SEO | 1 | *(nothing owns this)* | **BLOCKED** | Needs the owner to verify the property. |
| 404 responses | SEO | 1 | `frontend/src/App.jsx` | **ENHANCE** | A client-side not-found page exists; the server answers 200 for unknown paths. |
| Crawl test | SEO | 1 | *(nothing owns this)* | **BUILD** | No crawl verification exists. |
| Metadata | SEO | 1 | `frontend/index.html` | **BUILD** | One static title and description for the whole app. |
| Page structure | SEO | 1 | *(nothing owns this)* | **BUILD** | No per-page heading structure for public pages. |
| Sector landing pages | SEO | 1 | *(nothing owns this)* | **BUILD** | No sector pages exist. |
| Feature pages | SEO | 1 | *(nothing owns this)* | **BUILD** | No per-feature public pages exist. |
| Pricing honesty | SEO | 1 | *(nothing owns this)* | **BUILD** | No public pricing page exists. |
| Site trust | SEO | 1 | *(nothing owns this)* | **BUILD** | No trust pages exist. |
| Structured data | SEO | 1 | *(nothing owns this)* | **BUILD** | No JSON-LD exists. |
| Core Web Vitals | SEO | 1 | *(nothing owns this)* | **RESEARCH** | Never measured. |
| IndexNow | SEO | 1 | *(nothing owns this)* | **BLOCKED** | Needs a key and domain ownership. |
| OpenAI crawler policy | SEO | 1 | *(nothing owns this)* | **BUILD** | No crawler policy is published. |
| SEO performance | SEO | 1 | *(nothing owns this)* | **RESEARCH** | Never measured. |
| Multilingual plan | SEO | 1 | `frontend/src/i18n` | **BUILD** | In-app Urdu exists; no multilingual public pages. |
| Lead funnel | SEO | 1 | `backend/models/Lead.js` | **ENHANCE** | Leads are captured; there is no public funnel. |
| Index inclusion QA | SEO | 1 | *(nothing owns this)* | **BUILD** | Nothing checks indexing. |
| Release monitoring | SEO | 1 | *(nothing owns this)* | **BUILD** | No SEO monitoring exists. |
| Long-form resources | SEO | 1 | *(nothing owns this)* | **BUILD** | No content library exists. |
| Institution migration guide | SEO | 1 | `SETUP.md`<br>`README.md` | **BUILD** | Repository docs exist; no public guide. |
| Comparison evidence | SEO | 1 | *(nothing owns this)* | **BUILD** | No comparison pages exist. |
| Original proof | SEO | 1 | *(nothing owns this)* | **BUILD** | No case studies exist. |
| Link earning | SEO | 1 | *(nothing owns this)* | **BUILD** | Nothing exists. |
| Content refresh | SEO | 1 | *(nothing owns this)* | **BUILD** | Nothing exists. |
| SEO experiments | SEO | 1 | *(nothing owns this)* | **BUILD** | Nothing exists. |
| AI visibility | SEO | 1 | *(nothing owns this)* | **BUILD** | Nothing exists. |
| Crawl-friendly docs | SEO | 1 | *(nothing owns this)* | **BUILD** | No public documentation site exists. |
| Helpful tools | SEO | 1 | *(nothing owns this)* | **BUILD** | No public tools exist. |
| Multi-domain policy | SEO | 1 | `backend/models/SchoolDomain.js` | **ENHANCE** | Custom domains map to a school; no public multi-domain SEO policy. |
| Image/video SEO | SEO | 1 | *(nothing owns this)* | **BUILD** | Nothing exists. |
| Security scans | SEO | 1 | *(nothing owns this)* | **BUILD** | No scheduled scanning exists. |
| Fee rules & lifecycle | VCH | 8 | `backend/models/FeeRule.js`<br>`backend/models/FeeStructure.js`<br>`backend/models/FeeCharge.js` | **ENHANCE** | Fee rules, concessions, siblings and late fees exist. |
| Challan print and template | VCH | 8 | `backend/utils/studio/baseTemplates.js`<br>`backend/models/DocTemplate.js`<br>`backend/models/DocIssuance.js` | **ENHANCE** | The studio draws challans, invoices and receipts with the school and bank logos, serials and a public verification page. Bank copy/student copy splits and barcodes are not all there. |
| Parent and learner experience | VCH | 8 | `frontend/src/components/fees`<br>`backend/controllers/feeCenterController.js` | **ENHANCE** | The family fee journey exists and is tested. |
| Provider lifecycle and protection | VCH | 8 | *(nothing owns this)* | **BLOCKED** | Needs a payment provider contract; none exists anywhere in the product. |
| Reconciliation and accounting | VCH | 8 | `backend/models/BankStatementLine.js`<br>`backend/models/LedgerJournal.js`<br>`backend/models/AcRecon.js` | **ENHANCE** | Statement matching and posting exist. |
| Exceptions, refunds, reversals | VCH | 8 | `backend/models/FeeAdjustment.js`<br>`backend/models/StRefund.js` | **ENHANCE** | Adjustments and store refunds with a second approver exist; fee refunds and reversals are thin. |
| School office operations | VCH | 8 | `backend/models/CashierSession.js`<br>`backend/controllers/feeCenterController.js` | **ENHANCE** | Cashier sessions with counted cash exist. |
| QA, compliance, portability | VCH | 8 | `backend/test`<br>`backend/controllers/dataioController.js` | **ENHANCE** | Tests and import/export exist. |

## Domains nothing owns

These are the places where the honest answer is that the repository contains no implementation at
all. They are the real scope of the programme.

- **14 Tax, compliance and regional localization** (12 IDs, FIN) — No tax rules, withholding or statutory return support exists.
- **17 Multi-currency, treasury and debt** (10 IDs, FIN) — Single currency only. No treasury, no debt, no FX.
- **ACTIVITY** (25 IDs, INTEGRATION) — No Activity object exists. Homework, Assessment, TermPaper, OmrBatch and Marks each own their own screens today.
- **AI visibility** (1 IDs, SEO) — Nothing exists.
- **Bing Webmaster** (1 IDs, SEO) — Needs the owner to verify the property.
- **CONTEXT** (15 IDs, INTEGRATION) — No LearningSpace or course context object exists anywhere in the repository.
- **Canonical domain** (1 IDs, SEO) — Needs domain ownership the owner holds.
- **Collaborative and social learning** (8 IDs, LMS) — No group work, peer review or shared workspace exists.
- **Communication, speech & AAC** (10 IDs, INC) — No AAC or speech support exists.
- **Comparison evidence** (1 IDs, SEO) — No comparison pages exist.
- **Content refresh** (1 IDs, SEO) — Nothing exists.
- **Core Web Vitals** (1 IDs, SEO) — Never measured.
- **Crawl test** (1 IDs, SEO) — No crawl verification exists.
- **Crawl-friendly docs** (1 IDs, SEO) — No public documentation site exists.
- **Engagement and gamification** (10 IDs, LMS) — No points, streaks or badges exist.
- **Evidence, mastery and learning science** (10 IDs, LMS) — Nothing in the repository models mastery evidence or spacing.
- **Feature pages** (1 IDs, SEO) — No per-feature public pages exist.
- **Helpful tools** (1 IDs, SEO) — No public tools exist.
- **Image/video SEO** (1 IDs, SEO) — Nothing exists.
- **Index inclusion QA** (1 IDs, SEO) — Nothing checks indexing.
- **IndexNow** (1 IDs, SEO) — Needs a key and domain ownership.
- **Indexing headers** (1 IDs, SEO) — No indexing headers are set.
- **Interactive media and simulation** (11 IDs, LMS) — No interactive media runtime (H5P, SCORM, xAPI) exists.
- **Interactive practice** (15 IDs, LMS) — No practice engine, question drilling or adaptive sequencing exists.
- **Link earning** (1 IDs, SEO) — Nothing exists.
- **Live and blended learning** (12 IDs, LMS) — Needs a video provider contract; nothing is wired and the package says to keep it off until one exists.
- **Long-form resources** (1 IDs, SEO) — No content library exists.
- **OpenAI crawler policy** (1 IDs, SEO) — No crawler policy is published.
- **Original proof** (1 IDs, SEO) — No case studies exist.
- **Page structure** (1 IDs, SEO) — No per-page heading structure for public pages.
- **Pathways and mastery** (14 IDs, LMS) — No learning pathway, prerequisite graph or mastery tracking exists.
- **Portfolios and learner evidence** (11 IDs, LMS) — No portfolio object exists.
- **Pricing honesty** (1 IDs, SEO) — No public pricing page exists.
- **Provider lifecycle and protection** (8 IDs, VCH) — Needs a payment provider contract; none exists anywhere in the product.
- **Release monitoring** (1 IDs, SEO) — No SEO monitoring exists.
- **Robots** (1 IDs, SEO) — No robots.txt exists.
- **SEO** (8 IDs, INTEGRATION) — The public marketing surface is a single-page app with one title.
- **SEO experiments** (1 IDs, SEO) — Nothing exists.
- **SEO performance** (1 IDs, SEO) — Never measured.
- **Search Console** (1 IDs, SEO) — Needs the owner to verify the property.
- **Sector landing pages** (1 IDs, SEO) — No sector pages exist.
- **Security scans** (1 IDs, SEO) — No scheduled scanning exists.
- **Site trust** (1 IDs, SEO) — No trust pages exist.
- **Sitemap** (1 IDs, SEO) — No sitemap exists.
- **Structured data** (1 IDs, SEO) — No JSON-LD exists.

45 of 147 domains have no owning code, covering 209 of 1236 requirement IDs.