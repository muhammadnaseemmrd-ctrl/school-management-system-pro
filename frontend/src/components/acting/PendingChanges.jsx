// Changes somebody from the group office made while using your account, waiting for you to say yes or no.
//
// The thing this screen has to get across, in the first line and not in small print, is that none of it has
// happened. Everything else — what it was, who did it, when — serves that one decision.

import React, { useEffect, useState } from 'react';
import { Check, Clock, Inbox, ShieldAlert, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import { Card, EmptyState, Pill, TableSkeleton, btnGhost, btnPrimary, errMsg, fmtDate } from '../ui';

const STATE = { waiting: 'Waiting for you', approved: 'Done', rejected: 'Rejected', failed: 'Could not be done', withdrawn: 'Withdrawn' };
const TONE = { waiting: 'Draft', approved: 'Active', rejected: 'Retired', failed: 'Retired', withdrawn: 'Retired' };

export default function PendingChanges() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [show, setShow] = useState(null);

  const load = async () => {
    try { const r = await apiClient.get('/acting/changes'); setData(r.data); }
    catch (e) { toast.error(errMsg(e, 'This could not be loaded')); }
  };
  useEffect(() => { load(); }, []);

  const decide = async (id, what, reason) => {
    setBusy(id);
    try {
      const r = await apiClient.post(`/acting/changes/${id}/${what}`, reason ? { reason } : {});
      toast.success(r.data.message || 'Done');
      await load();
    } catch (e) {
      const m = e?.response?.data?.message;
      if (e?.response?.status === 422) toast.error(m || 'It could not be put through'); else toast.error(errMsg(e, 'That could not be done'));
      await load();
    } finally { setBusy(''); }
  };

  const decideAll = async (what) => {
    const reason = what === 'reject' ? window.prompt('Why are you rejecting all of these?') : null;
    if (what === 'reject' && !reason) return;
    setBusy('all');
    try {
      const r = await apiClient.post('/acting/changes/decide-all', { decision: what, reason });
      toast.success(r.data.message);
      await load();
    } catch (e) { toast.error(errMsg(e, 'That could not be done')); }
    finally { setBusy(''); }
  };

  const reject = async (id) => {
    const reason = window.prompt('Why are you rejecting this? The group office will see it.');
    if (reason === null) return;
    await decide(id, 'reject', reason);
  };

  if (!data) return <TableSkeleton rows={5} cols={4} />;

  const waiting = (data.changes || []).filter((c) => c.state === 'waiting');
  const settled = (data.changes || []).filter((c) => c.state !== 'waiting');

  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-black text-[#1b2837]"><Inbox className="h-5 w-5 text-[#2a5cac]" /> Changes to approve</h2>
        <p className="mt-1 max-w-3xl text-sm text-[#5b6b7b]">{data.note}</p>
      </div>

      {!!(data.openNow || []).length && (
        <Card className="border-[#e3d4ac] bg-[#fffbeb]">
          {data.openNow.map((s) => (
            <div key={s.id} className="flex flex-wrap items-start justify-between gap-3">
              <p className="min-w-0 flex-1 text-sm text-[#7c5e10]">
                <ShieldAlert aria-hidden="true" className="me-1 inline h-4 w-4" />
                <strong>{s.directorName}</strong> from the group office is using your account right now.
                <span className="block text-xs">Reason given: {s.reason} · started {fmtDate(s.startedAt)}</span>
              </p>
              <button
                type="button" className={btnGhost}
                onClick={async () => { try { await apiClient.post('/acting/stop'); toast.success('They have been signed out of your account'); await load(); } catch (e) { toast.error(errMsg(e, 'That could not be done')); } }}
              >
                End it now
              </button>
            </div>
          ))}
        </Card>
      )}

      {!waiting.length ? (
        <EmptyState title="Nothing is waiting" text="When somebody from the group office changes something while using your account, it will wait here for you." />
      ) : (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-[#1b2837]">{waiting.length} waiting for you</h3>
            <span className="flex gap-2">
              <button type="button" disabled={busy === 'all'} onClick={() => decideAll('approve')} className={btnPrimary}><Check className="h-4 w-4" /> Approve all</button>
              <button type="button" disabled={busy === 'all'} onClick={() => decideAll('reject')} className={btnGhost}><X className="h-4 w-4" /> Reject all</button>
            </span>
          </div>
          <ul className="divide-y divide-[#f0eeea]">
            {waiting.map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#1b2837]">{c.summary}</p>
                    <p className="mt-0.5 text-xs text-[#5b6b7b]">
                      {c.area} · by {c.directorName} · {fmtDate(c.createdAt)}
                      <button type="button" onClick={() => setShow(show === c.id ? null : c.id)} className="ms-2 font-bold text-[#2a5cac] hover:underline">
                        {show === c.id ? 'Hide the detail' : 'See exactly what it would do'}
                      </button>
                    </p>
                    {show === c.id && (
                      <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-[#f7f6f2] p-2 text-[10px] text-[#1b2837]" dir="ltr">{c.method} {c.path}{'\n'}{JSON.stringify(c.body, null, 2)}</pre>
                    )}
                  </div>
                  <span className="flex shrink-0 gap-2">
                    <button type="button" disabled={busy === c.id} onClick={() => decide(c.id, 'approve')} className={btnPrimary}><Check className="h-4 w-4" /> Approve</button>
                    <button type="button" disabled={busy === c.id} onClick={() => reject(c.id)} className={btnGhost}><X className="h-4 w-4" /> Reject</button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!!settled.length && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-sm">
            <caption className="px-4 pt-4 text-start text-sm font-black text-[#1b2837]">Already decided</caption>
            <thead className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
              <tr>
                <th scope="col" className="px-4 py-3 text-start">What</th>
                <th scope="col" className="px-4 py-3 text-start">Who asked</th>
                <th scope="col" className="px-4 py-3 text-start">When</th>
                <th scope="col" className="px-4 py-3 text-start">Outcome</th>
              </tr>
            </thead>
            <tbody>
              {settled.map((c) => (
                <tr key={c.id} className="border-t border-[#f0eeea]">
                  <td className="px-4 py-3">
                    {c.summary}
                    {c.rejectReason && <span className="block text-[11px] text-[#5b6b7b]">You said: {c.rejectReason}</span>}
                    {c.state === 'failed' && <span className="block text-[11px] text-[#9f1239]">{c.resultMessage}</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5b6b7b]">{c.directorName}</td>
                  <td className="px-4 py-3 text-xs text-[#5b6b7b]"><Clock aria-hidden="true" className="me-1 inline h-3 w-3" />{fmtDate(c.decidedAt || c.createdAt)}</td>
                  <td className="px-4 py-3"><Pill value={TONE[c.state]}>{STATE[c.state]}</Pill></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
