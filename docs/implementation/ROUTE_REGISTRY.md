# M00 — Route registry

Every endpoint the server exposes and every route the browser serves, read from the code at
`55dc49e`. M01 introduces the canonical `/app/...` tree; nothing in it may break a path listed here
without an alias proved by a test.

- **1,552 API endpoints** across **73 mounts**, all resolved.
- **32 frontend routes**, of which the authenticated ones are role prefixes (`/admin/*`) that render
  a dashboard whose screen is chosen by the URL hash.
- **149 screens** are reachable by hash across the seven dashboards.

Full detail: `ROUTE_REGISTRY.csv` (one row per endpoint).

## Endpoints by method

| Method | Count |
|---|---:|
| POST | 706 |
| GET | 659 |
| PUT | 110 |
| DELETE | 43 |
| PATCH | 34 |

## Endpoints by mount

| Mount | Endpoints |
|---|---:|
| `/api/early` | 92 |
| `/api/advancement` | 78 |
| `/api/care` | 78 |
| `/api/procure` | 77 |
| `/api/superadmin` | 73 |
| `/api/registrar` | 63 |
| `/api/assess` | 58 |
| `/api/hr` | 56 |
| `/api/safety` | 56 |
| `/api/comms` | 50 |
| `/api/accounts` | 48 |
| `/api/attendance-ops` | 48 |
| `/api/transport` | 46 |
| `/api/security` | 44 |
| `/api/studio` | 43 |
| `/api/library` | 37 |
| `/api/store` | 35 |
| `/api/finance` | 34 |
| `/api/analytics` | 33 |
| `/api/timetable-ops` | 29 |
| `/api/omr` | 28 |
| `/api/public` | 26 |
| `/api/ai` | 25 |
| `/api/fees` | 23 |
| `/api/migration` | 21 |
| `/api/theme` | 19 |
| `/api/curriculum` | 18 |
| `/api/director` | 18 |
| `/api/cron` | 17 |
| `/api/admissions` | 14 |
| `/api/auth` | 12 |
| `/api/group` | 12 |
| `/api/consents` | 11 |
| `/api/inclusion` | 11 |
| `/api/organizations` | 11 |
| `/api/sync` | 11 |
| `/api/agent` | 10 |
| `/api/campuses` | 10 |
| `/api/schools` | 10 |
| `/api/classes` | 9 |
| `/api/marks` | 9 |
| `/api/dataio` | 8 |
| `/api/students` | 8 |
| `/api/teachers` | 8 |
| `/api/book-library` | 7 |
| `/api/complaints` | 7 |
| `/api/daily-attendance` | 7 |
| `/api/guardians` | 7 |
| `/api/homework` | 7 |
| `/api/messages` | 7 |
| `/api/notifications` | 7 |
| `/api/support` | 7 |
| `/api/acting` | 6 |
| `/api/events` | 6 |
| `/api/notices` | 6 |
| `/api/parents` | 6 |
| `/api/permissions` | 6 |
| `/api/profile` | 6 |
| `/api/subjects` | 6 |
| `/api/timetables` | 6 |
| `/api/attendance` | 5 |
| `/api/backup` | 5 |
| `/api/dashboard` | 4 |
| `/api/device-events` | 2 |
| `/api/files` | 2 |
| `/api/teacher-today` | 2 |
| `/api/upload` | 1 |

## Frontend routes

- `*`
- `/`
- `/about`
- `/admin/*`
- `/agent/*`
- `/agent/login`
- `/alumni/:token`
- `/annual/:code`
- `/campaigns/:code`
- `/courses/:code`
- `/courses/:code/:slug`
- `/director/*`
- `/director/login`
- `/driver`
- `/learn`
- `/login`
- `/parent/*`
- `/proposal/:token`
- `/register`
- `/service/:token`
- `/sponsor/:key`
- `/sso-complete`
- `/student/*`
- `/superadmin/*`
- `/superadmin/login`
- `/teacher/*`
- `/verify`
- `/verify-credential`
- `/verify-credential/:key`
- `/verify-transcript`
- `/verify-transcript/:key`
- `/verify/:token`

## The shape M01 has to change

Authenticated navigation today is not a route tree. `/admin/*` renders one dashboard component and
the screen is chosen by `location.hash`, read once in a `useState` initialiser against a
hand-written list of accepted hashes. Three consequences:

1. A screen exists only if its id is in that list. Six screens were missing from it until the QA
   pass, so notifications pointing at them opened the default page instead.
2. An in-page hash change does not move the screen, and the Back button is deliberately trapped by
   thirty pushed history entries.
3. There is no URL for anything below a screen — no class, no activity, no child. `/app/learning/
   spaces/:spaceId/activities` has nothing to migrate from; it has to be built beside the dashboards
   and the old hashes aliased onto it.