// Using a school account from the group office.
//
// The screen is written to make the director hesitate for a second, because they should: they are about to enter
// somebody else's working account, that person will be told, and everything they do will land in that person's tray
// to judge. A reason is required, and it is shown to the person — not kept for an audit nobody reads.

import React, { useEffect, useState } from 'react';
import { KeyRound, ShieldAlert, UserCog } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import { Card, EmptyState, Field, Pill, TableSkeleton, btnGhost, btnPrimary, errMsg, fmtDate, inputCls } from '../ui';

export default function UseAccount({ schoolId, schoolName, onClose }) {
  const [data, setData] = useState(null);
  const [pick, setPick] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient.get(`/director/schools/${schoolId}/people`)
      .then((r) => setData(r.data))
      .catch((e) => toast.error(errMsg(e, 'The people at this school could not be listed')));
  }, [schoolId]);

  const start = async () => {
    if (reason.trim().length < 10) { toast.error('Say why, in a sentence they will understand'); return; }
    setBusy(true);
    try {
      const r = await apiClient.post('/director/act-as', { schoolId, userId: pick.id, role: pick.role, reason: reason.trim() });
      localStorage.setItem('accessToken', r.data.token);
      localStorage.removeItem('refreshToken');          // an acting spell cannot be refreshed into a longer one
      Object.keys(localStorage).filter((k) => k.startsWith('aulensia-cache:') || k.endsWith('ActiveTab') || k === 'aulensia-profile').forEach((k) => localStorage.removeItem(k));
      sessionStorage.removeItem('loggedOut');
      window.location.assign(`/${pick.role}/dashboard`);
    } catch (e) { toast.error(errMsg(e, 'That could not be started')); setBusy(false); }
  };

  if (!data) return <TableSkeleton rows={5} cols={3} />;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#e3d4ac] bg-[#fffbeb] p-3">
        <p className="text-sm text-[#7c5e10]">
          <ShieldAlert aria-hidden="true" className="me-1 inline h-4 w-4" />
          {data.note}
        </p>
      </div>

      {!data.people.length ? (
        <EmptyState title="Nobody to use" text="This school has no active administrator or teacher yet." />
      ) : !pick ? (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[32rem] text-sm">
            <caption className="px-4 pt-4 text-start text-sm font-black text-[#1b2837]">Whose account at {schoolName || data.schoolName}?</caption>
            <thead className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
              <tr>
                <th scope="col" className="px-4 py-3 text-start">Name</th>
                <th scope="col" className="px-4 py-3 text-start">Role</th>
                <th scope="col" className="px-4 py-3 text-end">&nbsp;</th>
              </tr>
            </thead>
            <tbody>
              {data.people.map((p) => (
                <tr key={`${p.role}-${p.id}`} className="border-t border-[#f0eeea]">
                  <td className="px-4 py-3">
                    <span className="font-bold text-[#1b2837]">{p.name}</span>
                    <span className="block text-[11px] text-[#5b6b7b]">{p.email}</span>
                  </td>
                  <td className="px-4 py-3"><Pill value={p.role === 'admin' ? 'Active' : 'Draft'}>{p.role === 'admin' ? 'Administrator' : 'Teacher'}</Pill></td>
                  <td className="px-4 py-3 text-end">
                    {p.inUse
                      ? <span className="text-xs text-[#5b6b7b]">already in use</span>
                      : <button type="button" onClick={() => setPick(p)} className="inline-flex items-center gap-1 text-xs font-bold text-[#2a5cac] hover:underline"><UserCog className="h-3.5 w-3.5" /> Use this account</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card>
          <h3 className="text-sm font-black text-[#1b2837]">Use {pick.name}&rsquo;s account</h3>
          <p className="mt-1 text-sm text-[#5b6b7b]">
            {pick.name} will be told straight away, and will see this reason. Everything you change goes to their tray
            and happens only if they approve it. Care records and safeguarding will stay closed to you.
          </p>
          <div className="mt-3">
            <Field label="Why do you need their account?" hint="They will read this. A sentence is enough.">
              <textarea className={inputCls} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Setting up the fee heads they asked us to copy from the other campus" />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={start} disabled={busy} className={btnPrimary}><KeyRound className="h-4 w-4" /> {busy ? 'Starting…' : `Use ${pick.name}'s account`}</button>
            <button type="button" onClick={() => setPick(null)} className={btnGhost}>Back</button>
            {onClose && <button type="button" onClick={onClose} className={btnGhost}>Cancel</button>}
          </div>
        </Card>
      )}
    </div>
  );
}

/* ───────────────────────── what the group office proposed, and what came of it ───────────────────────── */

export function MySessions() {
  const [data, setData] = useState(null);
  useEffect(() => { apiClient.get('/director/act-as/sessions').then((r) => setData(r.data)).catch(() => setData({ sessions: [] })); }, []);
  if (!data) return <TableSkeleton rows={4} cols={4} />;
  if (!data.sessions.length) return <EmptyState title="No accounts used yet" text="When you use somebody's account, what you proposed and what they decided will show here." />;
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full min-w-[42rem] text-sm">
        <caption className="px-4 pt-4 text-start text-sm font-black text-[#1b2837]">{data.note}</caption>
        <thead className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
          <tr>
            <th scope="col" className="px-4 py-3 text-start">Whose account</th>
            <th scope="col" className="px-4 py-3 text-start">When</th>
            <th scope="col" className="px-4 py-3 text-start">Why</th>
            <th scope="col" className="px-4 py-3 text-start">What came of it</th>
          </tr>
        </thead>
        <tbody>
          {data.sessions.map((s) => (
            <tr key={s.id} className="border-t border-[#f0eeea]">
              <td className="px-4 py-3"><span className="font-bold text-[#1b2837]">{s.userName}</span><span className="block text-[11px] text-[#5b6b7b]">{s.userRole === 'admin' ? 'Administrator' : 'Teacher'}</span></td>
              <td className="px-4 py-3 text-xs text-[#5b6b7b]">{fmtDate(s.startedAt)}{s.endedAt ? '' : ' · still open'}</td>
              <td className="px-4 py-3 text-xs text-[#3b4a5c]">{s.reason}</td>
              <td className="px-4 py-3 text-xs text-[#3b4a5c]">
                {s.tally.approved ? `${s.tally.approved} approved` : ''}{s.tally.waiting ? `${s.tally.approved ? ', ' : ''}${s.tally.waiting} still waiting` : ''}
                {s.tally.rejected ? `${s.tally.approved || s.tally.waiting ? ', ' : ''}${s.tally.rejected} rejected` : ''}
                {s.tally.failed ? `${s.tally.approved || s.tally.waiting || s.tally.rejected ? ', ' : ''}${s.tally.failed} could not be done` : ''}
                {!s.tally.approved && !s.tally.waiting && !s.tally.rejected && !s.tally.failed ? 'nothing was changed' : ''}
                {s.blockedReads ? <span className="block text-[11px] text-[#9f1239]">{s.blockedReads} attempt{s.blockedReads === 1 ? '' : 's'} at closed records</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
