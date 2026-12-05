// Communication passports and the record of support actually delivered (M05).
//
// The passport screen shows a teacher how to communicate with a child and does not show them why.
// That is not a presentation choice — the server sends a different shape to a teacher than to the
// coordinator, so there is nothing here to leak even if this file were wrong.
//
// The delivery report leads with the shortfall, because a support plan that promises a service
// nobody delivers is worse than one that promises nothing: the family stopped looking elsewhere.

import React, { useEffect, useState } from 'react';
import { BookOpenCheck, CheckCircle2, AlertCircle, Hand, MessageSquare, Volume2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../utils/apiClient';
import { Card, EmptyState, Pill, TableSkeleton, errMsg } from '../components/ui';

export function Passports({ role }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');

  const load = () => apiClient.get('/support-services/passports')
    .then((r) => setData(r.data))
    .catch((e) => { toast.error(errMsg(e, 'The passports could not be loaded')); setData({ passports: [] }); });

  useEffect(() => { load(); }, []);

  const markRead = async (studentId) => {
    setBusy(studentId);
    try {
      await apiClient.post(`/support-services/passports/${studentId}/read`, {});
      toast.success('Recorded');
      await load();
    } catch (e) { toast.error(errMsg(e, 'That could not be recorded')); }
    setBusy('');
  };

  if (!data) return <TableSkeleton rows={4} cols={2} />;
  const list = (data.passports || []).filter((p) => p.state === 'Active');
  const unread = new Set((data.unread || []).map((u) => String(u._id)));

  return (
    <div className="mx-auto max-w-[70rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <MessageSquare className="h-5 w-5 text-[#2a5cac]" /> How to talk with
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">
          What to do, for each learner who communicates differently. Why is private to the family
          and the people named on their plan, so it is not here.
        </p>
      </div>

      {!list.length ? (
        <EmptyState title="Nothing yet" hint="Passports come into use once a family has agreed to them." />
      ) : (
        <ul className="space-y-3">
          {list.map((p) => (
            <li key={p._id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="flex-1 font-black text-[#1b2837]">{p.studentName}</h2>
                  {unread.has(String(p._id)) ? (
                    <button type="button" disabled={busy === String(p.studentId)} onClick={() => markRead(p.studentId)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-white"
                      style={{ background: '#2a5cac' }}>
                      <BookOpenCheck aria-hidden="true" className="h-4 w-4" /> I have read this
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: '#166534' }}>
                      <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" /> read
                    </span>
                  )}
                </div>

                {p.greeting && <p className="mt-2 text-[#1b2837]"><strong>Starting:</strong> {p.greeting}</p>}
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {p.yes && <p className="text-sm text-[#1b2837]"><strong>Yes looks like:</strong> {p.yes}</p>}
                  {p.no && <p className="text-sm text-[#1b2837]"><strong>No looks like:</strong> {p.no}</p>}
                </div>
                {p.distress && (
                  <p className="mt-2 rounded-xl px-3 py-2 text-sm" style={{ background: '#fffbeb', color: '#92400e' }}>
                    <strong>If upset:</strong> {p.distress}
                  </p>
                )}
                {p.helps && <p className="mt-2 text-sm text-[#1b2837]"><strong>Helps:</strong> {p.helps}</p>}
                {p.avoid && <p className="mt-1 text-sm text-[#1b2837]"><strong>Please do not:</strong> {p.avoid}</p>}

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5b6b7b]">
                    <Hand aria-hidden="true" className="h-3.5 w-3.5" /> answers by
                  </span>
                  {(p.acceptedResponses || []).map((r) => (
                    <span key={r} className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                      style={{ background: '#f0f9ff', color: '#075985' }}>{r.replace('-', ' ')}</span>
                  ))}
                </div>
                {(p.acceptedResponses || []).includes('spoken') && (p.acceptedResponses || []).length > 1 && (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#5b6b7b]">
                    <Volume2 aria-hidden="true" className="h-3 w-3" /> speaking is one of these, never the only one
                  </p>
                )}
                {!!(p.aids || []).length && (
                  <ul className="mt-2 text-sm text-[#5b6b7b]">
                    {p.aids.map((a, n) => (
                      <li key={n}>{a.kind}{a.detail ? ` — ${a.detail}` : ''}{a.whereKept ? ` · kept: ${a.whereKept}` : ''}</li>
                    ))}
                  </ul>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ServiceDelivery() {
  const [data, setData] = useState(null);

  useEffect(() => {
    apiClient.get('/support-services/fidelity')
      .then((r) => setData(r.data))
      .catch((e) => { toast.error(errMsg(e, 'The report could not be loaded')); setData({ rows: [] }); });
  }, []);

  if (!data) return <TableSkeleton rows={4} cols={4} />;
  const short = data.shortfall || [];

  return (
    <div className="mx-auto max-w-[70rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <AlertCircle className="h-5 w-5 text-[#2a5cac]" /> Support delivered
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">
          What the school agreed to provide, against what happened, from {data.from} to {data.to}.
        </p>
      </div>

      {!short.length ? (
        <Card className="p-4">
          <p className="font-bold" style={{ color: '#166534' }}>Everything agreed has been delivered in this period.</p>
        </Card>
      ) : (
        <Card className="p-4">
          <h2 className="font-black" style={{ color: '#9f1239' }}>
            {short.length} {short.length === 1 ? 'commitment is' : 'commitments are'} short of what was agreed
          </h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Support agreed against support delivered</caption>
              <thead>
                <tr className="border-b border-[#e3e7e7] text-left">
                  <th scope="col" className="py-1.5 pr-3">Service</th>
                  <th scope="col" className="py-1.5 pr-3">Agreed</th>
                  <th scope="col" className="py-1.5 pr-3">Owed</th>
                  <th scope="col" className="py-1.5 pr-3">Delivered</th>
                  <th scope="col" className="py-1.5 pr-3">Short by</th>
                  <th scope="col" className="py-1.5">Our cancellations</th>
                </tr>
              </thead>
              <tbody>
                {short.map((r) => (
                  <tr key={r.commitmentId} className="border-b border-[#e3e7e7] last:border-0">
                    <td className="py-1.5 pr-3 font-medium text-[#1b2837]">{r.service}</td>
                    <td className="py-1.5 pr-3 text-[#5b6b7b]">{r.agreed}</td>
                    <td className="py-1.5 pr-3">{r.due}</td>
                    <td className="py-1.5 pr-3">{r.delivered}</td>
                    <td className="py-1.5 pr-3 font-bold" style={{ color: '#9f1239' }}>{r.shortBy}</td>
                    <td className="py-1.5">{r.cancelledBySchool}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <p className="text-sm text-[#5b6b7b]">{data.note}</p>
    </div>
  );
}

export default Passports;
