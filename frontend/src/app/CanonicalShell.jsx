// The shell that gives every screen an address (INT-001, INT-004, INT-008, INT-011, INT-013).
//
// It does not reimplement a single screen. A canonical address is resolved against the registry,
// checked against the person's role, and then handed to the dashboard that already renders that
// screen. The migration plan's rule is "build beside, do not move": the dashboards keep working
// exactly as they did, legacy hashes keep opening, and the new tree is an additional way in.
//
// The one piece of plumbing worth explaining: each dashboard decides its screen by reading
// location.hash once, as it mounts. So the shell writes the mapped hash before the dashboard
// mounts — with replaceState, so no navigation happens and the canonical address in the bar is
// untouched. When M02 gives spaces and activities real components, they replace the dashboard here
// and the addresses do not change.

import React, { useMemo } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ChevronRight, Lock } from 'lucide-react';
import { ROUTES, routeFor, screenFor, trail } from './routes';

import AdminDashboard from '../pages/admin/Dashboard';
import TeacherDashboard from '../pages/teacher/Dashboard';
import StudentDashboard from '../pages/student/Dashboard';
import ParentDashboard from '../pages/parent/Dashboard';
import DirectorDashboard from '../pages/director/Dashboard';
import { SpaceList, SpaceActivities } from './Learning';
import Results from './Results';
import { ContentLibrary, ContentReview } from './ContentLibrary';
import { FrameworkList, FrameworkView } from './Curriculum';
import { LessonList, LessonReview } from './Lessons';
import { Passports, ServiceDelivery } from './Support';
import { ReviewQueue, MasteryView } from './Mastery';
import Finder from './Finder';
import useCapabilities from './useCapabilities';

// Routes that now have a screen of their own rather than a dashboard behind them (M02). Anything
// not listed here still falls through to the dashboard that owns it, which is how the tree grows
// without a flag day.
const OWN_SCREEN = {
  '/app/learning/spaces': SpaceList,
  '/app/learning/spaces/:spaceId/activities': SpaceActivities,
  '/app/learning/spaces/:spaceId': SpaceActivities,
  '/app/children/:studentId/learning': Results,
  '/app/curriculum': FrameworkList,
  '/app/curriculum/frameworks': FrameworkList,
  '/app/curriculum/frameworks/:frameworkId': FrameworkView,
  '/app/library': ContentLibrary,
  '/app/library/review': ContentReview,
  '/app/review': ReviewQueue,
  '/app/mastery/:studentId': MasteryView,
  '/app/support/passports': Passports,
  '/app/support/delivered': ServiceDelivery,
  '/app/lessons': LessonList,
  '/app/lessons/review': LessonReview,
};

const BY_ROLE = {
  admin: AdminDashboard, teacher: TeacherDashboard, student: StudentDashboard,
  parent: ParentDashboard, director: DirectorDashboard,
};

// Where each role lands when they ask for /app with nothing after it.
export const HOME_FOR = {
  admin: '/app/finance', teacher: '/app/learning/spaces', student: '/app/learning/spaces',
  parent: '/app/children', director: '/app/acting/sessions',
};

const Refused = ({ what }) => (
  <div className="mx-auto mt-16 max-w-xl rounded-3xl border border-[#e3e7e7] bg-white p-8 text-center">
    <Lock aria-hidden="true" className="mx-auto h-8 w-8 text-[#9aa7b4]" />
    <h1 className="mt-3 text-lg font-black text-[#1b2837]">This is not yours to open</h1>
    <p className="mt-2 text-sm text-[#5b6b7b]">
      Your account cannot open {what}. If you think it should, ask whoever looks after permissions at your school.
    </p>
  </div>
);

// The trail above the current screen, so a person always knows what they are inside of (INT-008).
const Breadcrumbs = ({ path, params }) => {
  const crumbs = trail(path);
  if (crumbs.length < 2) return null;
  const fill = (p) => p.replace(/:(\w+)/g, (_, k) => params[k] || `:${k}`);
  return (
    <nav aria-label="Where you are" className="text-xs text-[#5b6b7b]">
      <ol className="flex flex-wrap items-center gap-1">
        {crumbs.map((c, i) => (
          <li key={c.path} className="flex items-center gap-1">
            {i > 0 && <ChevronRight aria-hidden="true" className="h-3 w-3 text-[#9aa7b4]" />}
            {i === crumbs.length - 1
              ? <span aria-current="page" className="font-bold text-[#1b2837]">{c.title}</span>
              : <a href={fill(c.path)} className="hover:underline">{c.title}</a>}
          </li>
        ))}
      </ol>
    </nav>
  );
};

// One bar above every canonical screen: where you are, one search across what you may open, and a
// word when a time-limited permission is about to run out (INT-015, INT-016).
//
// Somebody working under a grant — a nurse covering the sick bay for an afternoon, a counsellor
// with a window on one case — used to find out it had ended only when an action was refused. The
// hook re-asks the server at the moment the earliest grant expires, so the warning disappears and
// the menu stops offering the action at the same instant the server stops allowing it.
const TopBar = ({ path, params }) => {
  const { expiresAt, can } = useCapabilities();
  const granted = Object.values(can || {}).filter((c) => c && c.via && c.via !== 'role').length;
  const endsIn = expiresAt ? Math.round((new Date(expiresAt).getTime() - Date.now()) / 60000) : null;
  const soon = endsIn !== null && endsIn > 0 && endsIn <= 120;

  return (
    <div className="mx-auto max-w-[90rem] px-4 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumbs path={path} params={params} />
        <Finder />
      </div>
      {soon && (
        <p role="status" className="mt-2 rounded-xl border border-[#e3d4ac] bg-[#fffbeb] px-3 py-2 text-xs text-[#7c5e10]">
          {granted === 1 ? 'A permission you were given' : `${granted} permissions you were given`}
          {endsIn <= 1 ? ' ends in under a minute.' : ` ends in about ${endsIn} minutes.`} After that this screen will
          stop offering what it allowed, without you having to reload.
        </p>
      )}
    </div>
  );
};

export default function CanonicalShell() {
  const location = useLocation();
  const params = useParams();
  const { user } = useSelector((s) => s.auth);
  const role = user && user.role;
  const path = location.pathname;

  const route = routeFor(path);

  // Work out the screen and set the hash before the dashboard below mounts, because that is where
  // it reads which screen to show. useMemo runs during render, ahead of the children.
  const tab = useMemo(() => {
    if (!route || !role) return null;
    const want = screenFor(route.path, role)
      || (location.search.includes('type=') ? screenFor(`${route.path}${location.search}`, role) : null);
    if (want && typeof window !== 'undefined' && window.location.hash !== `#/${want}`) {
      window.history.replaceState(window.history.state, '', `${path}${location.search}#/${want}`);
    }
    return want;
  }, [route, role, path, location.search]);

  if (!role) return <Navigate to="/login" replace />;
  if (path === '/app' || path === '/app/') return <Navigate to={HOME_FOR[role] || `/${role}/dashboard`} replace />;
  if (!route) return <Refused what="that address" />;
  if (!route.roles.includes(role)) return <Refused what={`"${route.title}"`} />;

  // A route with a screen of its own renders it, inside the same breadcrumbs.
  const Own = OWN_SCREEN[route.path];
  if (Own) {
    return (
      <>
        <TopBar path={route.path} params={params} />
        <Own role={role} />
      </>
    );
  }

  const Dashboard = BY_ROLE[role];
  if (!Dashboard) return <Navigate to={`/${role}/dashboard`} replace />;

  // A route that exists but has no screen for this role yet — the space and activity pages, which
  // arrive with M02. Say so plainly rather than rendering an empty frame.
  if (!tab) {
    return (
      <div className="mx-auto mt-16 max-w-xl rounded-3xl border border-[#e3e7e7] bg-white p-8 text-center">
        <h1 className="text-lg font-black text-[#1b2837]">{route.title}</h1>
        <p className="mt-2 text-sm text-[#5b6b7b]">
          This page has an address but not yet a screen of its own. Until it does, the work it will hold
          is on your dashboard.
        </p>
        <a href={`/${role}/dashboard`} className="mt-4 inline-block rounded-xl bg-[#2a5cac] px-4 py-2 text-sm font-bold text-white">
          Go to my dashboard
        </a>
      </div>
    );
  }

  return (
    <>
      <TopBar path={route.path} params={params} />
      <Dashboard />
    </>
  );
}
