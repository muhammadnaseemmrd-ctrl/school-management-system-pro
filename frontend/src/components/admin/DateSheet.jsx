// The exam date sheet, as the office writes it.
//
// A date sheet is a table: every subject, one row each, in date order. So it is edited as a table
// and saved in one go — the rows on the screen become the sheet. It stays a draft until the school
// is ready to show it, because a sheet being worked out changes several times before it is right
// and a family reading a draft turns up on the wrong day.
import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { CalendarDays, Eye, EyeOff, Loader2, Plus, Printer, Trash2 } from 'lucide-react';
import apiClient from '../../utils/apiClient';

const inputCls = 'w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none focus:border-[#2a5cac]';
const btn = 'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition';
const errMsg = (e, f) => e?.response?.data?.message || f;

export default function DateSheet({ classes = [], subjects = [] }) {
  const [sheets, setSheets] = useState([]);
  const [classId, setClassId] = useState('');
  const [term, setTerm] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [published, setPublished] = useState(false);

  const refresh = () => apiClient.get('/datesheet').then((r) => setSheets(r.data.sheets || [])).catch(() => {});
  useEffect(() => { refresh(); }, []);

  const load = async (cid, t) => {
    setClassId(cid); setTerm(t); setRows([]); setPublished(false);
    if (!cid || !t) return;
    setLoading(true);
    try {
      const { data } = await apiClient.get('/datesheet/sheet', { params: { classId: cid, term: t } });
      setRows(data.rows || []);
      setPublished((data.rows || []).length > 0 && data.rows.every((r) => r.published));
    } catch (e) { toast.error(errMsg(e, 'Could not open that date sheet')); }
    setLoading(false);
  };

  const setRow = (i, patch) => setRows((rs) => rs.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, { subjectId: '', date: '', startTime: '09:00', endTime: '11:00', room: '', syllabus: '', totalMarks: 100, passingMarks: 35 }]);
  const dropRow = (i) => setRows((rs) => rs.filter((_, n) => n !== i));

  const save = async () => {
    if (!classId || !term.trim()) { toast.error('Choose a class and name the exam.'); return; }
    setSaving(true);
    try {
      const { data } = await apiClient.put('/datesheet/sheet', { classId, term: term.trim(), rows });
      setRows(data.rows || []);
      toast.success('Date sheet saved');
      refresh();
    } catch (e) { toast.error(errMsg(e, 'Could not save the date sheet')); }
    setSaving(false);
  };

  const togglePublish = async () => {
    setSaving(true);
    try {
      const { data } = await apiClient.post('/datesheet/publish', { classId, term: term.trim(), published: !published });
      setRows(data.rows || []); setPublished(data.published);
      toast.success(data.published ? 'The school can see it now' : 'Taken back to a draft');
      refresh();
    } catch (e) { toast.error(errMsg(e, 'Could not change that')); }
    setSaving(false);
  };

  const clash = (() => {
    const seen = new Map();
    for (const r of rows) {
      if (!r.date || !r.startTime) continue;
      const k = `${r.date} ${r.startTime}`;
      if (seen.has(k)) return `Two papers start at ${r.startTime} on ${r.date}.`;
      seen.set(k, true);
    }
    return '';
  })();

  const className = (id) => { const c = classes.find((x) => String(x._id) === String(id)); return c ? `${c.standard}-${c.division}` : ''; };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#e3e7e7] bg-white p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#1b2837]"><CalendarDays className="h-5 w-5 text-[#2a5cac]" /> Exam date sheet</h2>
        <p className="mt-1 text-sm text-[#5b6b7b]">
          One sheet per class per exam. Write it, check it, then show it to the school — students and parents see
          only what has been published.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block"><span className="mb-1 block text-xs font-bold text-[#3b4a5c]">Class</span>
            <select className={inputCls} value={classId} onChange={(e) => load(e.target.value, term)}>
              <option value="">Choose a class</option>
              {classes.map((c) => <option key={c._id} value={c._id}>{c.standard}-{c.division}</option>)}
            </select>
          </label>
          <label className="block"><span className="mb-1 block text-xs font-bold text-[#3b4a5c]">Which exam</span>
            <input className={inputCls} placeholder="First Term 2026" value={term} onChange={(e) => setTerm(e.target.value)} onBlur={(e) => load(classId, e.target.value)} />
          </label>
          <div className="flex items-end gap-2">
            <button type="button" className={`${btn} bg-[#2a5cac] text-white hover:bg-[#234c91] disabled:opacity-50`} disabled={saving || !classId || !term.trim()} onClick={save}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save
            </button>
            {!!rows.length && (
              <button type="button" className={`${btn} border border-[#e3e7e7] bg-white text-[#2a5cac] hover:bg-[#2a5cac]/5 disabled:opacity-50`} disabled={saving} onClick={togglePublish}>
                {published ? <><EyeOff className="h-4 w-4" /> Take it back</> : <><Eye className="h-4 w-4" /> Show the school</>}
              </button>
            )}
          </div>
        </div>

        {!!rows.length && (
          <p className={`mt-3 rounded-lg px-3 py-2 text-xs font-bold ${published ? 'bg-[#2c776c]/10 text-[#2c776c]' : 'bg-[#8a5a00]/10 text-[#8a5a00]'}`}>
            {published
              ? `Published — ${className(classId)} and their families can see this sheet.`
              : 'Draft — nobody outside the office can see this yet.'}
          </p>
        )}
        {clash && <p className="mt-2 rounded-lg bg-[#be123c]/10 px-3 py-2 text-xs font-bold text-[#be123c]">{clash}</p>}
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-[#5b6b7b]">Opening…</p>
      ) : classId && term.trim() ? (
        <div className="rounded-2xl border border-[#e3e7e7] bg-white p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-black text-[#1b2837]">Papers</p>
            <div className="flex gap-2">
              <button type="button" className={`${btn} border border-[#e3e7e7] bg-white text-[#2a5cac] hover:bg-[#2a5cac]/5`} onClick={addRow}><Plus className="h-3.5 w-3.5" /> Add a paper</button>
              {!!rows.length && <button type="button" className={`${btn} border border-[#e3e7e7] bg-white text-[#2a5cac] hover:bg-[#2a5cac]/5`} onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print</button>}
            </div>
          </div>

          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#e3e7e7] bg-[#f7f6f2] p-6 text-center text-xs text-[#5b6b7b]">
              No papers yet. Add one for each subject this class sits.
            </p>
          ) : (
            <ul className="space-y-2">
              {[...rows].map((r, i) => (
                <li key={i} className="rounded-xl border border-[#f0eeea] p-3">
                  <div className="grid gap-2 sm:grid-cols-12">
                    <select aria-label={`Subject for paper ${i + 1}`} className={`${inputCls} sm:col-span-3`} value={r.subjectId} onChange={(e) => setRow(i, { subjectId: e.target.value })}>
                      <option value="">Subject</option>
                      {subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                    </select>
                    <input aria-label={`Date for paper ${i + 1}`} type="date" className={`${inputCls} sm:col-span-3`} value={r.date} onChange={(e) => setRow(i, { date: e.target.value })} />
                    <input aria-label={`Start time for paper ${i + 1}`} type="time" className={`${inputCls} sm:col-span-2`} value={r.startTime} onChange={(e) => setRow(i, { startTime: e.target.value })} />
                    <input aria-label={`End time for paper ${i + 1}`} type="time" className={`${inputCls} sm:col-span-2`} value={r.endTime} onChange={(e) => setRow(i, { endTime: e.target.value })} />
                    <input aria-label={`Room for paper ${i + 1}`} className={`${inputCls} sm:col-span-1`} placeholder="Room" value={r.room} onChange={(e) => setRow(i, { room: e.target.value })} />
                    <button type="button" aria-label={`Remove paper ${i + 1}`} className="sm:col-span-1 rounded-lg p-2 text-[#be123c] hover:bg-[#fff1f2]" onClick={() => dropRow(i)}><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <input aria-label={`What paper ${i + 1} covers`} className={`${inputCls} mt-2`} placeholder="What this paper covers — chapters, topics (optional)" value={r.syllabus} onChange={(e) => setRow(i, { syllabus: e.target.value })} />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {!!sheets.length && (
        <div className="rounded-2xl border border-[#e3e7e7] bg-white p-5">
          <p className="text-sm font-black text-[#1b2837]">Date sheets already written</p>
          <ul className="mt-2 divide-y divide-[#f0eeea]">
            {sheets.map((s) => (
              <li key={`${s.term}|${s.classId}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <button type="button" className="text-start" onClick={() => load(s.classId, s.term)}>
                  <p className="text-sm font-bold text-[#2a5cac]">{s.term} · {s.className}</p>
                  <p className="text-[11px] text-[#5b6b7b]">{s.papers} paper{s.papers === 1 ? '' : 's'}{s.from ? ` · ${s.from} to ${s.to}` : ''}</p>
                </button>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${s.state === 'Published' ? 'bg-[#2c776c]/10 text-[#2c776c]' : s.state === 'Draft' ? 'bg-[#8a5a00]/10 text-[#8a5a00]' : 'bg-[#a5553f]/10 text-[#a5553f]'}`}>{s.state}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
