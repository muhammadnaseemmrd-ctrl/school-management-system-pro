// The class timetable, for a family.
//
// Publishing a timetable tells every parent of a changed class that it has changed. Until now the
// notification took them to a page that did not exist, so they were dropped on Home with no way to
// see what had changed. This is that page: the same grid their child sees, read-only.

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import apiClient from '../../utils/apiClient';
import { useLang } from '../../i18n/LanguageContext';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const toMin = (hhmm = '') => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };

export default function FamilyTimetable({ classId, className = '' }) {
  const { t } = useLang();
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!classId) { setRows([]); return; }
    let live = true;
    setRows(null); setFailed(false);
    apiClient.get(`/timetables/class/${classId}`)
      .then((r) => { if (live) setRows(r.data.timetables || []); })
      .catch(() => { if (live) { setRows([]); setFailed(true); } });
    return () => { live = false; };
  }, [classId]);

  // One column per period, in clock order, built from whatever the school actually uses.
  const periods = useMemo(() => {
    const set = new Map();
    (rows || []).forEach((d) => (d.slots || []).forEach((s) => {
      if (s.startTime && s.endTime) set.set(`${s.startTime} - ${s.endTime}`, toMin(s.startTime));
    }));
    return [...set.entries()].sort((a, b) => a[1] - b[1]).map(([label]) => label);
  }, [rows]);

  const byDay = useMemo(() => {
    const m = new Map();
    (rows || []).forEach((d) => m.set(d.day, d.slots || []));
    return m;
  }, [rows]);

  if (rows === null) return <div className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-5 text-sm text-[#5b6b7b]">{t('Loading…')}</div>;

  if (!periods.length) {
    return (
      <div className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-5">
        <p className="text-sm text-[#3b4a5c]">
          {failed ? t('The timetable could not be loaded just now. Please try again later.') : t('The school has not published a timetable for this class yet.')}
        </p>
      </div>
    );
  }

  const days = DAYS.filter((d) => (byDay.get(d) || []).length);

  return (
    <div className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-5 shadow-sm">
      <h3 className="flex items-center gap-2 text-base font-black text-[#1b2837]">
        <CalendarDays className="h-5 w-5 text-[#2a5cac]" /> {t('Class timetable')}{className ? ` · ${className}` : ''}
      </h3>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <caption className="sr-only">{t('Class timetable')}</caption>
          <thead>
            <tr className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
              <th scope="col" className="border border-[#e3e7e7] px-3 py-2 text-start">{t('Day')}</th>
              {periods.map((p) => <th key={p} scope="col" className="border border-[#e3e7e7] px-3 py-2 text-start" data-no-i18n>{p}</th>)}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day}>
                <th scope="row" className="border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-start font-bold text-[#1b2837]">{t(day)}</th>
                {periods.map((p) => {
                  const slot = (byDay.get(day) || []).find((s) => `${s.startTime} - ${s.endTime}` === p);
                  const subject = slot && (slot.subjectName || slot.subject?.name || slot.subjectId?.name);
                  const teacher = slot && (slot.teacherName || slot.teacher?.name || slot.teacherId?.name);
                  return (
                    <td key={p} className="border border-[#e3e7e7] px-3 py-2 align-top">
                      {subject ? (
                        <>
                          <span className="block font-bold text-[#1b2837]">{subject}</span>
                          {teacher && <span className="block text-xs text-[#5b6b7b]">{teacher}</span>}
                          {slot.room && <span className="block text-xs text-[#5b6b7b]" data-no-i18n>{slot.room}</span>}
                        </>
                      ) : <span className="text-xs text-[#9aa7b4]">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
