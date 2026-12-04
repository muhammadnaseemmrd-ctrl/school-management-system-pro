// One search across the things this account may already open (INT-012).
//
// The filtering happens on the server, inside the same rules that govern each kind of record, so
// this cannot become a way round a permission: it shows whatever comes back and asks for nothing
// it was not given.

import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, ClipboardList, FileText, GraduationCap, ScanLine, Search, User, Users } from 'lucide-react';
import apiClient from '../utils/apiClient';

const ICON = {
  class: Users, homework: ClipboardList, assessment: GraduationCap, paper: FileText,
  exam: ScanLine, learner: User, child: User,
};
const WORD = {
  class: 'Class', homework: 'Homework', assessment: 'Quiz', paper: 'Paper',
  exam: 'Exam', learner: 'Learner', child: 'Child',
};

export default function Finder() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const navigate = useNavigate();
  const box = useRef(null);
  const run = useRef(null);

  useEffect(() => {
    if (run.current) clearTimeout(run.current);
    if (q.trim().length < 2) { setRows([]); setNote(''); return undefined; }
    run.current = setTimeout(async () => {
      try {
        const { data } = await apiClient.get(`/capabilities/search?q=${encodeURIComponent(q.trim())}`);
        setRows(data.results || []);
        setNote(data.results && data.results.length ? '' : 'Nothing you can open matches that.');
      } catch { setRows([]); setNote('That search could not be run just now.'); }
    }, 250);
    return () => clearTimeout(run.current);
  }, [q]);

  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);

  const go = (r) => { setOpen(false); setQ(''); navigate(r.where); };

  return (
    <div ref={box} className="relative w-full max-w-sm">
      <label className="relative block">
        <span className="sr-only">Search your classes and work</span>
        <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aa7b4]" />
        <input
          type="search" value={q} onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          placeholder="Search your classes and work"
          className="w-full rounded-xl border border-[#e3e7e7] bg-white py-2 ps-9 pe-3 text-sm text-[#1b2837] placeholder:text-[#9aa7b4] focus:border-[#2a5cac] focus:outline-none"
        />
      </label>

      {open && (q.trim().length >= 2) && (
        <div role="listbox" aria-label="Search results"
          className="absolute z-30 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-[#e3e7e7] bg-white p-1 shadow-lg">
          {!rows.length && <p className="px-3 py-2 text-xs text-[#5b6b7b]">{note || 'Searching…'}</p>}
          {rows.map((r) => {
            const Icon = ICON[r.kind] || BookOpen;
            return (
              <button key={`${r.kind}-${r.id}`} type="button" role="option" aria-selected="false" onClick={() => go(r)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm hover:bg-[#f7f6f2]">
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[#2a5cac]" />
                <span className="min-w-0 flex-1 truncate font-bold text-[#1b2837]">{r.title}</span>
                <span className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-[#5b6b7b]">{WORD[r.kind] || r.kind}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
