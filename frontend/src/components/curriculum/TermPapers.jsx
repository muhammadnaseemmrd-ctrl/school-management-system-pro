// Tick off the chapters you have taught, then let Aulensia draft the paper from exactly those.
//
// The draft is a proposal. Every question is shown, any of them can be swapped or removed, and the paper is nothing
// until the teacher approves it. Where the bank cannot fill a section the screen says so in words, rather than
// handing back a quietly shorter paper.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FileText, Printer, RefreshCw, Shuffle, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import { Card, EmptyState, Field, Pill, Stat, TableSkeleton, btnGhost, btnPrimary, errMsg, fmtDate, inputCls } from '../ui';
import './print.css';

const STATUS_LABEL = { taught: 'Taught', partly: 'Partly taught', planned: 'Not yet taught' };
const SECTION_HINT = {
  mcq: 'one mark each — choose the right answer',
  short: 'short questions',
  long: 'long questions',
};

export default function TermPapers() {
  const [meta, setMeta] = useState({ subjects: [], classes: [], sections: [], defaultMix: {} });
  const [books, setBooks] = useState([]);
  const [pick, setPick] = useState({ classId: '', subjectId: '', textbookId: '' });
  const [cov, setCov] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState({ totalMarks: 50, durationMin: 90, term: 'First term', mcq: 20, short: 40, long: 40 });
  const [paper, setPaper] = useState(null);
  const [note, setNote] = useState('');
  const [papers, setPapers] = useState([]);
  const [printing, setPrinting] = useState(null);
  const liveRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const [m, b, p] = await Promise.all([apiClient.get('/curriculum/meta'), apiClient.get('/curriculum/books?state=Active'), apiClient.get('/curriculum/papers')]);
        setMeta(m.data); setBooks(b.data.books || []); setPapers(p.data.papers || []);
        if (m.data.defaultMix) setAsk((a) => ({ ...a, ...m.data.defaultMix }));
      } catch (e) { toast.error(errMsg(e, 'This screen could not be loaded')); }
      finally { setLoading(false); }
    })();
  }, []);

  // only the books that fit the chosen class level and subject
  const classOf = (id) => (meta.classes || []).find((c) => String(c._id) === String(id));
  const fitting = useMemo(() => {
    const cls = classOf(pick.classId);
    return (books || []).filter((b) => (!pick.subjectId || String(b.subjectId) === String(pick.subjectId)) && (!cls || String(b.standard) === String(cls.standard)));
  }, [books, pick.classId, pick.subjectId, meta.classes]);

  const loadCoverage = async (next) => {
    const p = { ...pick, ...next };
    if (!p.classId || !p.subjectId || !p.textbookId) { setCov(null); return; }
    try {
      const { data } = await apiClient.get(`/curriculum/coverage?classId=${p.classId}&subjectId=${p.subjectId}&textbookId=${p.textbookId}`);
      setCov(data);
    } catch (e) { setCov(null); toast.error(errMsg(e, 'The chapters could not be loaded')); }
  };
  const choose = async (patch) => {
    const next = { ...pick, ...patch };
    if (patch.classId || patch.subjectId) next.textbookId = '';
    setPick(next); setPaper(null); setNote('');
    await loadCoverage(next);
  };

  const mark = async (chapterNo, status) => {
    try {
      await apiClient.put('/curriculum/coverage', { ...pick, chapterNo, status });
      await loadCoverage();
    } catch (e) { toast.error(errMsg(e, 'That could not be saved')); }
  };

  const taught = (cov?.chapters || []).filter((c) => c.status === 'taught' || c.status === 'partly');
  const bankForTaught = taught.reduce((n, c) => n + (c.questionsInBank || 0), 0);

  const draft = async () => {
    setBusy(true); setNote('');
    try {
      const { data } = await apiClient.post('/curriculum/papers/draft', {
        ...pick, chapters: taught.map((c) => c.no), totalMarks: Number(ask.totalMarks), durationMin: Number(ask.durationMin),
        term: ask.term, mix: { mcq: Number(ask.mcq), short: Number(ask.short), long: Number(ask.long) },
      });
      setPaper(data.paper); setNote(data.note || '');
      if (liveRef.current) liveRef.current.textContent = `A draft paper of ${data.paper.items.length} questions is ready for you to review.`;
      const list = await apiClient.get('/curriculum/papers'); setPapers(list.data.papers || []);
    } catch (e) { toast.error(errMsg(e, 'The paper could not be drafted')); }
    finally { setBusy(false); }
  };

  const act = async (what, body) => {
    setBusy(true);
    try {
      const { data } = await apiClient.post(`/curriculum/papers/${paper._id}/${what}`, body || {});
      setPaper(data.paper); setNote(data.note || '');
      if (what === 'approve') {
        toast.success('Paper approved');
        const list = await apiClient.get('/curriculum/papers'); setPapers(list.data.papers || []);
      }
    } catch (e) { toast.error(errMsg(e, 'That could not be done')); }
    finally { setBusy(false); }
  };

  const openPaper = async (id) => {
    try { const { data } = await apiClient.get(`/curriculum/papers/${id}`); setPaper(data.paper); setNote(''); }
    catch (e) { toast.error(errMsg(e, 'That paper could not be opened')); }
  };

  const print = async (id) => {
    try {
      const { data } = await apiClient.get(`/curriculum/papers/${id}/print`);
      setPrinting(data);
      setTimeout(() => window.print(), 120);
    } catch (e) { toast.error(errMsg(e, 'That paper could not be printed')); }
  };

  const bySection = useMemo(() => {
    const groups = {};
    for (const i of paper?.items || []) { (groups[i.section] = groups[i.section] || []).push(i); }
    return groups;
  }, [paper]);

  if (loading) return <TableSkeleton rows={6} cols={4} />;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-black text-[#1b2837]"><Sparkles className="h-5 w-5 text-[#2a5cac]" /> Term paper from the chapters you taught</h2>
        <p className="mt-1 max-w-3xl text-sm text-[#5b6b7b]">
          Tick the chapters your class has covered, say how many marks the paper is worth, and a draft is built from those
          chapters only. Nothing you have not taught can appear on it. You review every question before it is final.
        </p>
      </div>
      <p ref={liveRef} aria-live="polite" className="sr-only" />

      {!books.length ? (
        <EmptyState title="No books are in use yet" text="An administrator records the book series and its chapters first, under Books and chapters. Then this screen can tell which chapters your class has covered." />
      ) : (
        <>
          <Card>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Class">
                <select className={inputCls} value={pick.classId} onChange={(e) => choose({ classId: e.target.value })}>
                  <option value="">Choose a class</option>
                  {(meta.classes || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Subject">
                <select className={inputCls} value={pick.subjectId} onChange={(e) => choose({ subjectId: e.target.value })}>
                  <option value="">Choose a subject</option>
                  {(meta.subjects || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Book" hint={pick.classId && pick.subjectId && !fitting.length ? 'No book is in use for this class level and subject yet.' : ''}>
                <select className={inputCls} value={pick.textbookId} onChange={(e) => choose({ textbookId: e.target.value })} disabled={!pick.classId || !pick.subjectId}>
                  <option value="">Choose a book</option>
                  {fitting.map((b) => <option key={b._id} value={b._id}>{b.label}</option>)}
                </select>
              </Field>
            </div>
          </Card>

          {cov && (
            <Card>
              <h3 className="text-sm font-black text-[#1b2837]">What has this class covered?</h3>
              <p className="mt-1 text-xs text-[#5b6b7b]">Your own record of where the class has reached. A paper is built from this and nothing else.</p>
              <ul className="mt-3 divide-y divide-[#f0eeea]">
                {(cov.chapters || []).map((c) => (
                  <li key={c.no} className="flex flex-wrap items-center gap-3 py-2.5">
                    <span className="w-8 shrink-0 text-sm font-black text-[#5b6b7b]">{c.no}</span>
                    <span className="min-w-0 flex-1 text-sm text-[#1b2837]">
                      {c.title}
                      <span className="block text-[11px] text-[#5b6b7b]">
                        {c.questionsInBank} question{c.questionsInBank === 1 ? '' : 's'} in the bank
                        {c.byName ? ` · last changed by ${c.byName}` : ''}
                      </span>
                    </span>
                    <span className="flex shrink-0 gap-1">
                      {['taught', 'partly', 'planned'].map((s) => (
                        <button
                          key={s} type="button" onClick={() => mark(c.no, s)} aria-pressed={c.status === s}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${c.status === s ? 'bg-[#2a5cac] text-white' : 'border border-[#e3e7e7] bg-white text-[#3b4a5c] hover:bg-[#f7f6f2]'}`}
                        >{STATUS_LABEL[s]}</button>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {cov && (
            <Card>
              <h3 className="text-sm font-black text-[#1b2837]">Draft the paper</h3>
              {!taught.length ? (
                <p className="mt-2 text-sm text-[#9f1239]">Mark at least one chapter as taught before drafting a paper.</p>
              ) : (
                <>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Marks in total"><input type="number" min="5" max="500" className={inputCls} value={ask.totalMarks} onChange={(e) => setAsk({ ...ask, totalMarks: e.target.value })} /></Field>
                    <Field label="Minutes allowed"><input type="number" min="10" max="360" className={inputCls} value={ask.durationMin} onChange={(e) => setAsk({ ...ask, durationMin: e.target.value })} /></Field>
                    <Field label="Which term"><input className={inputCls} value={ask.term} onChange={(e) => setAsk({ ...ask, term: e.target.value })} /></Field>
                    <Field label="Chapters on this paper"><p className="rounded-lg bg-[#f7f6f2] px-3 py-2.5 text-sm font-bold text-[#1b2837]">{taught.map((c) => c.no).join(', ')}</p></Field>
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {(meta.sections || []).map((s) => (
                      <Field key={s.id} label={`${s.label.replace(/^Section [A-C] — /, '')} (% of marks)`} hint={SECTION_HINT[s.id]}>
                        <input type="number" min="0" max="100" className={inputCls} value={ask[s.id]} onChange={(e) => setAsk({ ...ask, [s.id]: e.target.value })} />
                      </Field>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button type="button" onClick={draft} disabled={busy} className={btnPrimary}><Sparkles className="h-4 w-4" /> {busy ? 'Drafting…' : 'Draft the paper'}</button>
                    <span className="text-xs text-[#5b6b7b]">{bankForTaught} question{bankForTaught === 1 ? '' : 's'} available across the chapters you taught.</span>
                  </div>
                </>
              )}
            </Card>
          )}
        </>
      )}

      {paper && (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-[#1b2837]">{paper.title}</h3>
              <p className="mt-0.5 text-xs text-[#5b6b7b]">
                Chapters {(paper.chapters || []).join(', ')} · {paper.state === 'Approved' ? `approved by ${paper.approvedByName} on ${fmtDate(paper.approvedAt)}` : 'a draft, nothing is final yet'}
              </p>
            </div>
            <Pill value={paper.state === 'Approved' ? 'Active' : paper.state === 'Withdrawn' ? 'Retired' : 'Draft'}>{paper.state}</Pill>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Stat label="Marks on the paper" value={paper.totalMarks} sub={paper.totalMarks !== paper.askedMarks ? `you asked for ${paper.askedMarks}` : 'exactly what you asked for'} tone={paper.totalMarks !== paper.askedMarks ? 'text-[#9f1239]' : 'text-[#1b2837]'} />
            <Stat label="Questions" value={paper.questionCount ?? (paper.items || []).length} />
            <Stat label="Minutes" value={paper.durationMin} />
          </div>

          {note && <p className="mt-3 rounded-xl border border-[#e3d4ac] bg-[#fffbeb] p-3 text-sm text-[#7c5e10]">{note}</p>}

          {paper.state === 'Draft' && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => act('redraw')} disabled={busy} className={btnGhost}><RefreshCw className="h-4 w-4" /> Draw it again</button>
              <button type="button" onClick={() => act('approve')} disabled={busy} className={btnPrimary}><Check className="h-4 w-4" /> Approve this paper</button>
            </div>
          )}
          {paper.state === 'Approved' && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => print(paper._id)} className={btnPrimary}><Printer className="h-4 w-4" /> Print</button>
              <button type="button" onClick={() => act('withdraw', { reason: 'Withdrawn by the teacher from the review screen' })} disabled={busy} className={btnGhost}><Undo2 className="h-4 w-4" /> Withdraw</button>
            </div>
          )}

          <div className="mt-5 space-y-4">
            {(meta.sections || []).filter((s) => (bySection[s.id] || []).length).map((s) => (
              <div key={s.id}>
                <h4 className="text-sm font-black text-[#1b2837]">{s.label}</h4>
                <ol className="mt-2 space-y-2">
                  {(bySection[s.id] || []).map((i, n) => (
                    <li key={String(i.ref)} className="rounded-xl border border-[#e3e7e7] p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="min-w-0 flex-1 text-sm text-[#1b2837]"><span className="font-black">{n + 1}.</span> {i.stem}</p>
                        <span className="shrink-0 text-xs font-bold text-[#5b6b7b]">{i.marks} mark{i.marks === 1 ? '' : 's'} · chapter {i.chapterNo}</span>
                      </div>
                      {paper.state === 'Draft' && (
                        <div className="mt-2 flex gap-3">
                          <button type="button" onClick={() => act('swap', { ref: i.ref })} disabled={busy} className="inline-flex items-center gap-1 text-xs font-bold text-[#2a5cac] hover:underline"><Shuffle className="h-3.5 w-3.5" /> Swap this one</button>
                          <button type="button" onClick={() => act('swap', { ref: i.ref, drop: true })} disabled={busy} className="inline-flex items-center gap-1 text-xs font-bold text-[#9f1239] hover:underline"><Trash2 className="h-3.5 w-3.5" /> Remove</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </Card>
      )}

      {!!papers.length && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-sm">
            <caption className="px-4 pt-4 text-start text-sm font-black text-[#1b2837]">Papers drafted before</caption>
            <thead className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
              <tr>
                <th scope="col" className="px-4 py-3 text-start">Paper</th>
                <th scope="col" className="px-4 py-3 text-start">Chapters</th>
                <th scope="col" className="px-4 py-3 text-start">Marks</th>
                <th scope="col" className="px-4 py-3 text-start">State</th>
                <th scope="col" className="px-4 py-3 text-end">&nbsp;</th>
              </tr>
            </thead>
            <tbody>
              {papers.map((p) => (
                <tr key={p._id} className="border-t border-[#f0eeea]">
                  <td className="px-4 py-3">
                    <button type="button" onClick={() => openPaper(p._id)} className="text-start font-bold text-[#2a5cac] hover:underline">{p.title}</button>
                    <span className="block text-[11px] text-[#5b6b7b]">by {p.byName} · {fmtDate(p.createdAt)}</span>
                  </td>
                  <td className="px-4 py-3">{(p.chapters || []).join(', ')}</td>
                  <td className="px-4 py-3">{p.totalMarks}</td>
                  <td className="px-4 py-3"><Pill value={p.state === 'Approved' ? 'Active' : p.state === 'Withdrawn' ? 'Retired' : 'Draft'}>{p.state}</Pill></td>
                  <td className="px-4 py-3 text-end">
                    {p.state === 'Approved' && <button type="button" onClick={() => print(p._id)} className="inline-flex items-center gap-1 text-xs font-bold text-[#2a5cac] hover:underline"><Printer className="h-3.5 w-3.5" /> Print</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* The printed sheet. On screen it is hidden; the browser's print dialog shows this and nothing else. */}
      {printing && (
        <div className="print-sheet" aria-hidden="true">
          <header>
            <h1>{printing.header.schoolName}</h1>
            {printing.header.schoolNameUr && <p dir="rtl">{printing.header.schoolNameUr}</p>}
            <h2>{printing.header.title}</h2>
            <p>
              Class {printing.header.className} · {printing.header.subjectName} · {printing.header.bookLabel}
              {' · '}Chapters {(printing.header.chapters || []).join(', ')}
            </p>
            <p><strong>Total marks: {printing.header.totalMarks}</strong> · Time allowed: {printing.header.durationMin} minutes</p>
            <p className="line">Name: ____________________________  Roll no: ____________  Section: ________</p>
          </header>
          {printing.sections.map((s) => (
            <section key={s.id}>
              <h3>{s.label} <span>({s.marks} marks)</span></h3>
              <ol>
                {s.questions.map((q) => (
                  <li key={`${s.id}-${q.n}`}>
                    <p>{q.stem} <em>({q.marks})</em></p>
                    {!!(q.options || []).length && (
                      <ul>{q.options.map((o, oi) => <li key={oi}>{String.fromCharCode(97 + oi)}) {o.text}</li>)}</ul>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <footer><FileText aria-hidden="true" /> Approved by {printing.header.approvedByName} · {fmtDate(printing.header.approvedAt)}</footer>
        </div>
      )}
    </div>
  );
}
