// The public pages, and what each one says it is (M09).
//
// The whole site is one client-rendered page with one title, so every address a search engine or a
// person shares looks identical: the same title, the same description, nothing about what is
// actually on it. There is no robots file and no sitemap, so nothing tells a crawler which parts
// are public and which are a school's private records.
//
// This file is the list of pages that are genuinely public, with the words each one should carry.
// Everything else — every dashboard, every /app address, every verification link that names a real
// document — is private and is told so explicitly rather than by omission.
//
// Nothing here describes a feature the product does not have. A public page that promises something
// the software cannot do is a lie that outlives the person who wrote it.

const SITE_NAME = 'Aulensia';
const TAGLINE = 'School management that keeps the record honest';

/** Pages a crawler is welcome to read and index. */
const PUBLIC_PAGES = [
  {
    path: '/',
    title: `${SITE_NAME} — ${TAGLINE}`,
    description: 'Aulensia runs admissions, attendance, fees, exams, payroll and school accounts for schools, colleges, universities and academies — with separation of duties built into every part of it.',
    h1: 'School management that keeps the record honest',
    changefreq: 'weekly',
    priority: '1.0',
  },
  {
    path: '/about',
    title: `About ${SITE_NAME}`,
    description: 'Who builds Aulensia, what it is for, and the principles it is built on: separation of duties, least privilege, and a record that survives the edit.',
    h1: 'About Aulensia',
    changefreq: 'monthly',
    priority: '0.6',
  },
  {
    path: '/features/attendance',
    title: 'Attendance that can be corrected without being rewritten — Aulensia',
    description: 'Daily and period attendance, corrections that keep the original mark, alerts families actually receive, and door devices that never use a child’s face.',
    h1: 'Attendance',
    body: [
      'A teacher marks the register; an administrator can correct it afterwards and the original mark is kept beside the new one, with who changed it and why.',
      'A family is told about an absence and the system records that the message arrived, because an alert nobody received is not an alert.',
      'Cards and door readers can fill the register, with the teacher signing it off. There is no face recognition on children and there will not be.',
    ],
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/features/fees',
    title: 'Fees, challans and payments a second person approves — Aulensia',
    description: 'Fee structures, concessions, challans printed from your own design with your bank’s details, family payment proof, and approval by somebody other than the person who took the money.',
    h1: 'Fees and collections',
    body: [
      'Fee rules handle siblings, concessions and late fees, so what a family owes is worked out the same way every month.',
      'A family pays at the bank and uploads the slip. An administrator approves it — never the family, and never the person who prepared the charge.',
      'Challans and receipts print from your school’s own design, carrying your logo, your bank and a serial that can be checked on a public page.',
    ],
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/features/exams',
    title: 'Exams, papers and marks that can be audited — Aulensia',
    description: 'Question banks, sealed papers, seeded variants, blind double marking, scanned answer sheets with human review, and access arrangements that follow a support plan.',
    h1: 'Exams and assessment',
    body: [
      'Papers are sealed before they are sat, and each learner can get a seeded variant of the same blueprint.',
      'Scanned answer sheets are read automatically and anything doubtful is queued for a person rather than guessed.',
      'A learner’s access arrangements — extra time, large print, a reader, a separate room — arrive from their support plan as a request the exam officer approves.',
    ],
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/features/accounts',
    title: 'Double-entry school accounts with separation of duties — Aulensia',
    description: 'A chart of accounts, journals that balance, months that close, funds that cannot be spent on the wrong thing, and nobody approving their own work.',
    h1: 'School accounts',
    body: [
      'Journals balance or they are not posted, and a journal and its lines are written together or not at all.',
      'The person who prepares a journal never posts it; the person who prepares a pay run never finalises it.',
      'Restricted funds are checked before money is spent, and a month that is closed stays closed.',
    ],
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/features/inclusion',
    title: 'Support for children who need more than the usual — Aulensia',
    description: 'Support plans that keep a need private and an adjustment shared, consent recorded before a plan starts, and a school’s real facilities published honestly.',
    h1: 'Inclusion and support',
    body: [
      'A need is about the child and stays private. An adjustment is about the school and goes to whoever teaches them — a class teacher is told what to do, never the diagnosis.',
      'A plan cannot start without the family’s recorded agreement and a date to look at it again.',
      'A school can publish what it genuinely has, caveats and all, including what it cannot do. A family choosing a school deserves that.',
    ],
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/features/institution-types',
    title: 'One system for schools, colleges, universities and academies — Aulensia',
    description: 'The kind of institution is a rule, not a label: a plain school has no registrar, an academy has no nursery, and a university’s menu says learners and sections.',
    h1: 'Built for more than one kind of institution',
    changefreq: 'monthly',
    priority: '0.7',
  },
];

/**
 * Everything a crawler must not index. These are not forgotten; they are refused on purpose.
 * A verification link names a real document belonging to a real person, so it is as private as a
 * dashboard even though it needs no password.
 */
const PRIVATE_PREFIXES = [
  '/app', '/admin', '/teacher', '/student', '/parent', '/director', '/agent', '/superadmin',
  '/login', '/register', '/sso-complete',
  '/verify', '/verify-transcript', '/verify-credential',
  '/proposal', '/sponsor', '/alumni', '/campaigns', '/service', '/annual',
  '/api', '/uploads',
];

const byPath = (p) => PUBLIC_PAGES.find((x) => x.path === p) || null;
const isPrivate = (p) => PRIVATE_PREFIXES.some((pre) => p === pre || p.startsWith(`${pre}/`));

module.exports = { SITE_NAME, TAGLINE, PUBLIC_PAGES, PRIVATE_PREFIXES, byPath, isPrivate };
