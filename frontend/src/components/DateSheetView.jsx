// The date sheet as a family reads it: when each paper is, where, and what it covers.
// Only published sheets reach here — a sheet the office is still working out is not shown.
import React, { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import apiClient from '../utils/apiClient';

const day = (d) => {
  const t = new Date(`${d}T00:00:00`);
  return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};
const clock = (s, e) => (s ? `${s}${e ? ` – ${e}` : ''}` : 'Time to be confirmed');
const isPast = (d) => d < new Date().toISOString().slice(0, 10);

export default function DateSheetView({ title = 'Exam date sheet' }) {
  const [sheets, setSheets] = useState(null);
  useEffect(() => {
    let alive = true;
    apiClient.get('/datesheet/mine')
      .then((r) => { if (alive) setSheets(r.data.sheets || []); })
      .catch(() => { if (alive) setSheets([]); });
    return () => { alive = false; };
  }, []);

  if (sheets === null) return null;

  return (
    <div className="rounded-3xl border border-[#e3e7e7] bg-white p-6 shadow-sm">
      <h2 className="flex items-center gap-2 text-xl font-bold text-[#1b2837]"><CalendarDays className="h-5 w-5 text-[#2a5cac]" /> {title}</h2>
      {sheets.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-[#e3e7e7] bg-[#f7f6f2] p-5 text-center text-xs text-[#5b6b7b]">
          No date sheet has been published yet. It will appear here as soon as the school puts one out.
        </p>
      ) : (
        <div className="mt-4 space-y-6">
          {sheets.map((s) => (
            <div key={`${s.term}|${s.className}`}>
              <p className="text-sm font-black text-[#1b2837]">
                {s.term} <span className="font-normal text-[#5b6b7b]">· class {s.className}{s.forNames?.length ? ` · ${s.forNames.join(', ')}` : ''}</span>
              </p>
              <ul className="mt-2 divide-y divide-[#f0eeea] rounded-2xl border border-[#f0eeea]">
                {s.rows.map((r) => (
                  <li key={r._id} className={`flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 ${isPast(r.date) ? 'opacity-55' : ''}`}>
                    <span className="w-28 shrink-0 text-xs font-black text-[#2a5cac]">{day(r.date)}</span>
                    <span className="min-w-0 flex-1 text-sm font-bold text-[#1b2837]">{r.subject || 'Subject'}</span>
                    <span className="text-xs font-bold text-[#3b4a5c]">{clock(r.startTime, r.endTime)}</span>
                    {r.room && <span className="text-xs text-[#5b6b7b]">Room {r.room}</span>}
                    <span className="text-xs text-[#5b6b7b]">{r.totalMarks} marks</span>
                    {r.syllabus && <span className="w-full text-[11px] text-[#5b6b7b]">Covers: {r.syllabus}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
