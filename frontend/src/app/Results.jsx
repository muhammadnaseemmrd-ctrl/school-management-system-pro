// One record of what a learner achieved (M04).
//
// Until now a family looked at quiz results on one screen and exam marks on another, and nobody saw
// them together. This is the one list, read from those same records each time — it stores nothing,
// so it cannot show a mark the exam no longer says.
//
// A family sees only what the school has released. That is decided by the server, not here.

import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Award, FileText, GraduationCap, ScanLine } from 'lucide-react';
import apiClient from '../utils/apiClient';
import { Card, EmptyState, Pill, TableSkeleton, errMsg, fmtDate } from '../components/ui';

const ICON = { Marks: FileText, AssessAttempt: GraduationCap, OmrScan: ScanLine };
const WORD = { Marks: 'Exam', AssessAttempt: 'Quiz', OmrScan: 'Scanned paper' };

export default function Results({ role }) {
  const { studentId } = useParams();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    setData(null); setFailed('');
    apiClient.get(`/learning/results/${studentId}`)
      .then((r) => setData(r.data))
      .catch((e) => setFailed(errMsg(e, 'Those results could not be opened')));
  }, [studentId]);

  if (failed) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <Card><p className="text-sm text-[#3b4a5c]">{failed}</p></Card>
      </div>
    );
  }
  if (!data) return <TableSkeleton rows={5} cols={4} />;

  const rows = data.results || [];
  const s = data.summary || {};
  const staff = role === 'teacher' || role === 'admin';

  return (
    <div className="mx-auto max-w-[62rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <Award className="h-5 w-5 text-[#2a5cac]" /> Results
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">{data.note}</p>
      </div>

      {!!rows.length && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card><span className="block text-xs font-bold uppercase tracking-wide text-[#5b6b7b]">Results</span>
            <span className="mt-1 block text-2xl font-black text-[#1b2837]">{s.total}</span></Card>
          <Card><span className="block text-xs font-bold uppercase tracking-wide text-[#5b6b7b]">Average</span>
            <span className="mt-1 block text-2xl font-black text-[#1b2837]">{s.average === null || s.average === undefined ? '—' : `${s.average}%`}</span></Card>
          {staff && (
            <Card><span className="block text-xs font-bold uppercase tracking-wide text-[#5b6b7b]">Not released</span>
              <span className="mt-1 block text-2xl font-black text-[#1b2837]">{s.waiting}</span></Card>
          )}
        </div>
      )}

      {!rows.length ? (
        <EmptyState title="Nothing yet" text={staff ? 'When marks are entered, quizzes finished or sheets scanned, they all appear here together.' : 'When the school releases a result, it will be here.'} />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[38rem] text-sm">
            <caption className="sr-only">Results</caption>
            <thead className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
              <tr>
                <th scope="col" className="px-4 py-3 text-start">What</th>
                <th scope="col" className="px-4 py-3 text-start">Kind</th>
                <th scope="col" className="px-4 py-3 text-start">Result</th>
                <th scope="col" className="px-4 py-3 text-start">When</th>
                {staff && <th scope="col" className="px-4 py-3 text-start">Released</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const Icon = ICON[r.source] || FileText;
                return (
                  <tr key={`${r.source}-${r.sourceId}`} className="border-t border-[#f0eeea]">
                    <td className="px-4 py-3">
                      <span className="flex items-start gap-2">
                        <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#2a5cac]" />
                        <span>
                          <span className="block font-bold text-[#1b2837]">{r.of}</span>
                          {r.subject && <span className="block text-xs text-[#5b6b7b]">{r.subject}</span>}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3"><Pill value="Draft">{WORD[r.source] || r.source}</Pill></td>
                    <td className="px-4 py-3">
                      {Number.isFinite(r.got) && Number.isFinite(r.max)
                        ? <span className="font-bold text-[#1b2837]" data-no-i18n>{r.got} / {r.max}{r.percent !== null ? ` · ${r.percent}%` : ''}</span>
                        : <span className="text-xs text-[#9aa7b4]">—</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5b6b7b]">{r.at ? fmtDate(r.at) : '—'}</td>
                    {staff && (
                      <td className="px-4 py-3">
                        <Pill value={r.published ? 'Active' : 'Draft'}>{r.published ? 'Yes' : 'Held'}</Pill>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {staff && !!(data.gaps || []).length && (
        <Card className="border-[#e3d4ac] bg-[#fffbeb]">
          {data.gaps.map((g, i) => <p key={i} className="text-sm text-[#7c5e10]">{g}</p>)}
        </Card>
      )}
    </div>
  );
}
