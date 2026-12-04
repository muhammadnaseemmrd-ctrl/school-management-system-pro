// The learning spaces, and the work inside one (M02).
//
// A teacher's work was spread across four screens that did not know about each other: homework,
// quizzes, term papers and scanned exams. This is the one list, assembled from those same records —
// each row still belongs to the screen that made it, and opening a row goes there.
//
// Nothing here can create or edit a piece of work. What it can change is what belongs to the list:
// the order, and whether learners can see something yet.

import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, ClipboardList, Eye, EyeOff, FileText, GraduationCap, ScanLine, Users } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../utils/apiClient';
import { Card, EmptyState, Pill, TableSkeleton, errMsg, fmtDate } from '../components/ui';

const ICON = { homework: ClipboardList, assessment: GraduationCap, paper: FileText, exam: ScanLine };
const WORD = { homework: 'Homework', assessment: 'Quiz', paper: 'Paper', exam: 'Exam' };

// Where a row really lives. The list never opens a copy; it sends you to the screen that owns it.
const SOURCE_SCREEN = {
  Homework: { teacher: '/teacher/dashboard#/homework', admin: '/admin/dashboard#/homework', student: '/student/dashboard#/homework' },
  Assessment: { teacher: '/teacher/dashboard#/assessments', admin: '/admin/dashboard#/assessments', student: '/student/dashboard#/quizzes' },
  TermPaper: { teacher: '/teacher/dashboard#/termPapers', admin: '/admin/dashboard#/termPapers' },
  OmrBatch: { teacher: '/teacher/dashboard#/omr', admin: '/admin/dashboard#/omr' },
};

export function SpaceList({ role }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    apiClient.get('/learning/spaces')
      .then((r) => setData(r.data))
      .catch((e) => { toast.error(errMsg(e, 'Your classes could not be loaded')); setData({ spaces: [] }); });
  }, []);

  if (!data) return <TableSkeleton rows={4} cols={3} />;
  const spaces = data.spaces || [];

  return (
    <div className="mx-auto max-w-[70rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <Users className="h-5 w-5 text-[#2a5cac]" /> Classes
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">{data.note}</p>
      </div>

      {!spaces.length ? (
        <EmptyState title="No classes yet" text="When a class is set up, it appears here with the work inside it." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {spaces.map((s) => (
            <Link key={s.id} to={`/app/learning/spaces/${s.id}/activities`}
              className="rounded-2xl border border-[#e3e7e7] bg-white p-4 transition hover:border-[#2a5cac]">
              <span className="flex items-start justify-between gap-2">
                <span className="text-base font-black text-[#1b2837]">{s.name}</span>
                <Pill value="Active">{s.activities} {s.activities === 1 ? 'thing' : 'things'}</Pill>
              </span>
              {s.year && <span className="mt-1 block text-xs text-[#5b6b7b]">{s.year}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function SpaceActivities({ role }) {
  const { spaceId } = useParams();
  const [params, setParams] = useSearchParams();
  const type = params.get('type') || '';
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');

  const load = () => {
    setData(null);
    apiClient.get(`/learning/spaces/${spaceId}/activities${type ? `?type=${type}` : ''}`)
      .then((r) => setData(r.data))
      .catch((e) => { toast.error(errMsg(e, 'That class could not be opened')); setData({ activities: [] }); });
  };
  useEffect(load, [spaceId, type]);

  const setVisible = async (a, visible) => {
    setBusy(a.id);
    try {
      await apiClient.patch(`/learning/activities/${a.id}`, { visibleToLearners: visible });
      load();
    } catch (e) { toast.error(errMsg(e, 'That could not be changed')); }
    finally { setBusy(''); }
  };

  if (!data) return <TableSkeleton rows={5} cols={3} />;
  const rows = data.activities || [];
  const staff = role === 'teacher' || role === 'admin';

  return (
    <div className="mx-auto max-w-[70rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="text-xl font-black text-[#1b2837]">{data.spaceName || 'Class'}</h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">{data.note}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[['', 'Everything'], ['homework', 'Homework'], ['assessment', 'Quizzes'], ['paper', 'Papers']].map(([id, label]) => (
          <button key={id || 'all'} type="button"
            onClick={() => { const n = new URLSearchParams(params); if (id) n.set('type', id); else n.delete('type'); setParams(n); }}
            aria-current={type === id ? 'page' : undefined}
            className={`rounded-full px-3 py-1.5 text-sm font-bold ${type === id ? 'bg-[#2a5cac] text-white' : 'border border-[#e3e7e7] bg-white text-[#3b4a5c]'}`}>
            {label}
          </button>
        ))}
      </div>

      {!rows.length ? (
        <EmptyState title="Nothing set yet" text={staff ? 'Work you set on the homework, quiz and paper screens appears here by itself.' : 'When your teacher sets something, it will be here.'} />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">Work in this class</caption>
            <thead className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
              <tr>
                <th scope="col" className="px-4 py-3 text-start">What</th>
                <th scope="col" className="px-4 py-3 text-start">Kind</th>
                <th scope="col" className="px-4 py-3 text-start">Due</th>
                {staff && <th scope="col" className="px-4 py-3 text-start">Learners see it</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const Icon = ICON[a.kind] || BookOpen;
                const to = (SOURCE_SCREEN[a.sourceType] || {})[role];
                return (
                  <tr key={a.id} className="border-t border-[#f0eeea]">
                    <td className="px-4 py-3">
                      <span className="flex items-start gap-2">
                        <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#2a5cac]" />
                        {to
                          ? <a href={to} className="font-bold text-[#2a5cac] hover:underline">{a.title || '(untitled)'}</a>
                          : <span className="font-bold text-[#1b2837]">{a.title || '(untitled)'}</span>}
                      </span>
                    </td>
                    <td className="px-4 py-3"><Pill value="Draft">{WORD[a.kind] || a.kind}</Pill></td>
                    <td className="px-4 py-3 text-xs text-[#5b6b7b]">{a.dueAt ? fmtDate(a.dueAt) : '—'}</td>
                    {staff && (
                      <td className="px-4 py-3">
                        <button type="button" disabled={busy === a.id} onClick={() => setVisible(a, !a.visibleToLearners)}
                          aria-pressed={a.visibleToLearners}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3e7e7] px-2 py-1 text-xs font-bold text-[#3b4a5c]">
                          {a.visibleToLearners ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          {a.visibleToLearners ? 'Yes' : 'Hidden'}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <p className="text-xs text-[#5b6b7b]">
        Opening something here takes you to the screen that keeps it. This list holds no work of its own.
      </p>
    </div>
  );
}
