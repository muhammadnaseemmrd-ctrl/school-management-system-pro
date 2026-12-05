// Lesson plans, and the tray of plans waiting for somebody else to read them (M03).
//
// The tray deliberately leaves out the reader's own plans. A tray holding work you are not allowed
// to act on is a tray people stop opening, and the server refuses a self-approval anyway, so
// showing them would only be a way of offering a button that cannot work.

import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileEdit, RotateCcw } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../utils/apiClient';
import { Card, EmptyState, Pill, TableSkeleton, errMsg, fmtDate } from '../components/ui';

export function LessonList({ role }) {
  const [list, setList] = useState(null);

  useEffect(() => {
    apiClient.get('/lessons')
      .then((r) => setList(r.data || []))
      .catch((e) => { toast.error(errMsg(e, 'The lesson plans could not be loaded')); setList([]); });
  }, []);

  if (!list) return <TableSkeleton rows={5} cols={3} />;

  return (
    <div className="mx-auto max-w-[70rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <FileEdit className="h-5 w-5 text-[#2a5cac]" /> Lesson plans
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">
          What a lesson is for, what it uses, and how it runs. A plan is read by somebody other than
          the person who wrote it before it is approved.
        </p>
      </div>

      {!list.length ? (
        <EmptyState title="No plans yet" hint="A plan started from one of the school's templates will appear here." />
      ) : (
        <ul className="space-y-2">
          {list.map((l) => (
            <li key={l._id}>
              <Card className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-[14rem] flex-1">
                  <p className="font-bold text-[#1b2837]">{l.title}</p>
                  <p className="mt-0.5 text-sm text-[#5b6b7b]">
                    {l.onDate ? fmtDate(l.onDate) : 'no date'}
                    {l.authorName ? ` · ${l.authorName}` : ''}
                    {(l.outcomeIds || []).length ? ` · ${l.outcomeIds.length} outcome${l.outcomeIds.length === 1 ? '' : 's'}` : ' · not tagged to an outcome'}
                  </p>
                  {l.state === 'Returned' && l.reviewNote && (
                    <p className="mt-1 rounded-lg px-2 py-1 text-sm" style={{ background: '#fffbeb', color: '#92400e' }}>
                      Returned: {l.reviewNote}
                    </p>
                  )}
                </div>
                <Pill value={l.state}>{l.state}</Pill>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LessonReview() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');

  const load = () => apiClient.get('/lessons/pending')
    .then((r) => setData(r.data))
    .catch((e) => { toast.error(errMsg(e, 'The tray could not be loaded')); setData({ lessons: [] }); });

  useEffect(() => { load(); }, []);

  const decide = async (id, approve) => {
    let note = '';
    if (!approve) {
      note = window.prompt('Why is it going back? The teacher sees this.') || '';
      if (!note.trim()) return;
    }
    setBusy(id);
    try {
      await apiClient.post(`/lessons/${id}/review`, { approve, note });
      toast.success(approve ? 'Approved' : 'Sent back');
      await load();
    } catch (e) { toast.error(errMsg(e, 'That could not be recorded')); }
    setBusy('');
  };

  if (!data) return <TableSkeleton rows={4} cols={3} />;
  const rows = data.lessons || [];

  return (
    <div className="mx-auto max-w-[70rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <ClipboardCheck className="h-5 w-5 text-[#2a5cac]" /> Plans to read
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">
          Plans written by other members of staff. Your own are not here: whoever writes a plan
          cannot be the one who approves it.
        </p>
        {data.mineWaiting > 0 && (
          <p className="mt-2 text-sm text-[#5b6b7b]">
            {data.mineWaiting} of your own {data.mineWaiting === 1 ? 'plan is' : 'plans are'} waiting for somebody else.
          </p>
        )}
      </div>

      {!rows.length ? (
        <EmptyState title="Nothing to read" hint="Plans submitted by other staff will appear here." />
      ) : (
        <ul className="space-y-2">
          {rows.map((l) => (
            <li key={l._id}>
              <Card className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-[14rem] flex-1">
                  <p className="font-bold text-[#1b2837]">{l.title}</p>
                  <p className="mt-0.5 text-sm text-[#5b6b7b]">
                    {l.authorName}{l.onDate ? ` · ${fmtDate(l.onDate)}` : ''}
                    {l.submittedAt ? ` · submitted ${fmtDate(l.submittedAt)}` : ''}
                  </p>
                </div>
                <button type="button" disabled={busy === l._id} onClick={() => decide(l._id, true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-white"
                  style={{ background: '#2c776c' }}>
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> Approve
                </button>
                <button type="button" disabled={busy === l._id} onClick={() => decide(l._id, false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#e3e7e7] px-3 py-1.5 text-sm font-bold text-[#1b2837]">
                  <RotateCcw aria-hidden="true" className="h-4 w-4" /> Send back
                </button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default LessonList;
