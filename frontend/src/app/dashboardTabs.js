// The tabs each dashboard actually has, in one place.
//
// These lists used to be written out inside each dashboard, and the notification resolver had no
// copy at all. So a notification could carry a tab no dashboard knew ('#/wellbeing' to a teacher,
// '#/attendance-ops' to anyone), the hash would be set to something unrecognised, and the dashboard
// would quietly fall back to the tab the person was last on — which reads as "the link did nothing".
// One list, imported by both, is what stops that.

export const DASH_TABS = {
  admin: ['inclusion', 'bookShelf', 'pendingChanges', 'termPapers', 'books', 'guide', 'staffAttendance', 'branches', 'dataCentre', 'assistant', 'advancement', 'securityDevices', 'overview', 'teachers', 'students', 'classes', 'subjects', 'exams', 'notices', 'grievances', 'fees', 'teacherAssignments', 'timetable', 'parents', 'attendance', 'feesCenter', 'access', 'admissions', 'finance', 'staff', 'attendanceDesk', 'safetyDesk', 'earlyYears', 'familyDesk', 'careDesk', 'timetablePlan', 'syncDesk', 'studio', 'assessments', 'omr', 'brand', 'saasSupport', 'migration', 'registrar', 'training', 'library', 'purchasing', 'transport', 'accounts', 'analytics', 'group', 'integrations', 'setup'],
  teacher: ['overview', 'students', 'homework', 'notices', 'timetable', 'attendance', 'marks', 'profile', 'grievances', 'security', 'staff', 'attendanceDesk', 'safetyDesk', 'timetablePlan', 'today', 'earlyYears', 'familyDesk', 'careDesk', 'studio', 'assessments', 'omr', 'registrar', 'training', 'library', 'purchasing', 'transport', 'accounts', 'analytics', 'assistant', 'advancement', 'securityDevices', 'guide', 'termPapers', 'pendingChanges', 'bookShelf', 'inclusion'],
  student: ['service', 'devices', 'dashboard', 'homework', 'attendance', 'notices', 'timetable', 'marks', 'fees', 'profile', 'grievances', 'security', 'desk', 'documents', 'quizzes', 'support', 'record', 'courses', 'library', 'bus', 'guide'],
  parent: ['home', 'guide', 'attendance', 'timetable', 'desk', 'messages', 'wellbeing', 'quizzes', 'documents', 'consent', 'library', 'bus', 'devices', 'fees', 'notices', 'nursery', 'account'],
};

// The tab a dashboard opens on when a link names none, or names one it does not have.
export const DEFAULT_TAB = { admin: 'overview', teacher: 'overview', student: 'dashboard', parent: 'home' };

export const isTabOf = (role, tab) => !!tab && (DASH_TABS[role] || []).includes(tab);

// Some screens are named differently per role, so one notification link can serve them all.
// These used to live only in the notification resolver, which meant they applied when the bell was
// clicked but not when the same address was opened directly — so a phone push on '#/care' landed
// on an unknown tab and the dashboard fell back to wherever the person had been.
export const TAB_ALIASES = {
  admin: { care: 'careDesk', 'attendance-ops': 'attendance', studio: 'studio' },
  teacher: { care: 'careDesk', 'attendance-ops': 'attendanceDesk', support: 'inclusion', messages: 'familyDesk' },
  parent: { care: 'wellbeing', earlyYears: 'nursery', 'attendance-ops': 'attendance', grievances: 'messages' },
  student: { care: 'support', wellbeing: 'support', 'attendance-ops': 'attendance', assessments: 'quizzes' },
};

export const canonicalTab = (role, tab) => (TAB_ALIASES[role] || {})[tab] || tab || '';

// The tab the current address asks for, aliases applied, or null when it names none this
// dashboard has. Every dashboard reads its hash through this, so the bell, a phone push and a
// pasted link all behave the same way.
export const tabFromHash = (role, hash = (typeof window !== 'undefined' ? window.location.hash : '')) => {
  const tab = canonicalTab(role, String(hash).replace(/^#\/?/, ''));
  return isTabOf(role, tab) ? tab : null;
};
