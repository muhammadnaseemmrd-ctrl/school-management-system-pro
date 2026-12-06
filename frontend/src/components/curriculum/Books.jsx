// The books a class studies from, and their chapters.
//
// This is the thing that makes "I have taught chapters 1 to 3" mean something. Until a book's chapters are recorded,
// a question can only carry a free-text topic and no paper can be held to what was actually taught.

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ClipboardPaste, FileText, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import { readPdfFront, scanUnitHeadings } from '../../utils/pdfContents';
import { Card, EmptyState, Field, Modal, Pill, TableSkeleton, btnGhost, btnPrimary, errMsg, inputCls } from '../ui';

const blank = { series: '', edition: '', publisher: '', subjectId: '', standard: '', language: 'en' };

export default function Books() {
  const [meta, setMeta] = useState({ subjects: [], classes: [] });
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);           // the book being edited, or 'new'
  const [form, setForm] = useState(blank);
  const [chapters, setChapters] = useState([]);
  const [saving, setSaving] = useState(false);
  const [paste, setPaste] = useState(null);      // the contents page a person pasted, before it is read
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState(null);
  const [pdf, setPdf] = useState(null);          // the book's own file, once it has been uploaded
  const [uploading, setUploading] = useState(0); // 0 none, 1 uploading, 2 reading the contents out of it

  const levels = useMemo(() => [...new Set((meta.classes || []).map((c) => c.standard))], [meta.classes]);

  const load = async () => {
    try {
      const [m, b] = await Promise.all([apiClient.get('/curriculum/meta'), apiClient.get('/curriculum/books')]);
      setMeta(m.data); setBooks(b.data.books || []);
    } catch (e) { toast.error(errMsg(e, 'The books could not be loaded')); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const startNew = () => { setForm(blank); setChapters([{ no: 1, title: '' }]); setReadNote(null); setPaste(null); setPdf(null); setOpen('new'); };
  const startEdit = async (id) => {
    try {
      const { data } = await apiClient.get(`/curriculum/books/${id}`);
      const b = data.book;
      setForm({ series: b.series, edition: b.edition, publisher: b.publisher, subjectId: String(b.subjectId || ''), standard: b.standard, language: b.language });
      setChapters((b.chapters || []).map((c) => ({ no: c.no, title: c.title, titleUr: c.titleUr || '', weight: c.weight || 0, topics: (c.topics || []).join(', ') })));
      setReadNote(null); setPaste(null); setPdf(b.pdf || null); setOpen(id);
    } catch (e) { toast.error(errMsg(e, 'That book could not be opened')); }
  };

  const setChapter = (i, patch) => setChapters((rows) => rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const addChapter = () => setChapters((rows) => [...rows, { no: (rows[rows.length - 1]?.no || 0) + 1, title: '' }]);
  const dropChapter = (i) => setChapters((rows) => rows.filter((_, n) => n !== i));

  // Read a pasted contents page into the chapter rows. Nothing is saved until the person presses Save, so a
  // misread line costs them a glance rather than a wrong paper.
  const readContents = async () => {
    setReading(true);
    try {
      const { data } = await apiClient.post('/curriculum/books/read-contents', { text: paste });
      if (!data.chapters.length) { toast.error('No numbered chapters were found in that'); setReadNote(data); return; }
      setChapters(data.chapters.map((c) => ({ no: c.no, title: c.title, titleUr: '', weight: 0, topics: '' })));
      setReadNote(data);
      setPaste(null);
      toast.success(`${data.chapters.length} chapter${data.chapters.length === 1 ? '' : 's'} read`);
    } catch (e) { toast.error(errMsg(e, 'That could not be read')); }
    finally { setReading(false); }
  };

  // Upload the book's PDF, then offer to read its contents page. Two separate steps on purpose: a
  // school may want the file attached for teachers to open without touching a chapter list it has
  // already got right, and reading the contents replaces every row.
  const attachPdf = async (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf') { toast.error('That is not a PDF.'); return; }
    if (file.size > 4 * 1024 * 1024) {
      toast.error('That PDF is larger than 4 MB, which is the most that can be stored. Upload a smaller copy, or read its contents page below without attaching it.');
      return;
    }
    setUploading(1);
    try {
      const body = new FormData();
      body.append('file', file);
      const { data } = await apiClient.post('/upload?purpose=books', body, { headers: { 'Content-Type': 'multipart/form-data' } });
      let pages = 0;
      try { pages = (await readPdfFront(file, { maxPages: 1 })).pages; } catch { /* the file is attached either way */ }
      setPdf({ url: data.url, name: file.name, size: file.size, pages });
      toast.success('The book is attached. Press Save to keep it.');
    } catch (e) { toast.error(errMsg(e, 'That PDF could not be uploaded')); }
    finally { setUploading(0); }
  };

  // Read the contents page out of a PDF without it having to be uploaded at all: the reading happens
  // here in the browser, so a book far too large to store can still fill in its own chapter list.
  const readFromPdf = async (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf') { toast.error('That is not a PDF.'); return; }
    setUploading(2);
    try {
      const { text, pages, read } = await readPdfFront(file);
      const { data } = await apiClient.post('/curriculum/books/read-contents', { text: text.slice(0, 40000) });

      // Was that a contents page, or just the first few unit headings caught in passing? A contents
      // page lists where each chapter starts, so its entries carry page numbers; headings read off
      // the openings of the first few units carry none. Without this test a 150 page book whose
      // first twelve pages happen to hold units 1 to 6 comes back as a six chapter book.
      const found = data.chapters || [];
      const withPages = found.filter((c) => Number(c.page) > 0).length;
      if (found.length >= 2 && withPages >= Math.ceil(found.length / 2)) {
        setChapters(found.map((c) => ({ no: c.no, title: c.title, titleUr: '', weight: 0, topics: '' })));
        setReadNote({ ...data, note: `Read from the contents page, in the first ${read} page${read === 1 ? '' : 's'} of ${pages}. ${data.note || ''}`.trim() });
        toast.success(`${found.length} chapter${found.length === 1 ? '' : 's'} read from the PDF`);
        return;
      }

      // No contents page worth the name. The units still announce themselves where they begin, so
      // walk the book for those headings instead of giving up — this is the only thing that works
      // for a key book or a book of solved exercises, which open straight onto Unit 1.
      setUploading(3);
      const { units, read: scanned } = await scanUnitHeadings(file);
      if (units.length >= found.length && units.length >= 2) {
        setChapters(units.map((u) => ({ no: u.no, title: u.title, titleUr: '', weight: 0, topics: '' })));
        setReadNote({
          reminder: data.reminder,
          note: `This PDF has no contents page listing page numbers, so its ${units.length} unit headings were read from the book itself, across ${scanned} page${scanned === 1 ? '' : 's'}. Check the numbers and names against the book before saving.`,
        });
        toast.success(`${units.length} units read from the book`);
        return;
      }

      if (found.length >= 2) {
        setChapters(found.map((c) => ({ no: c.no, title: c.title, titleUr: '', weight: 0, topics: '' })));
        setReadNote({ ...data, note: `No contents page was found, so these came from headings in the first ${read} page${read === 1 ? '' : 's'} of ${pages}. The book may have more chapters further in — check against it before saving.` });
        toast.success(`${found.length} chapters read from the PDF`);
        return;
      }
      setReadNote({ ...data, note: `The first ${read} page${read === 1 ? '' : 's'} of ${pages} hold no contents page, and no unit headings were found in the book either. Type the chapters in, or paste the contents page.` });
      toast.error('No chapters were found in that PDF');
    } catch (e) { toast.error(e?.message || errMsg(e, 'That PDF could not be read')); }
    finally { setUploading(0); }
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = {
        ...form,
        pdf: pdf ? { url: pdf.url, name: pdf.name, size: pdf.size, pages: pdf.pages } : null,
        chapters: chapters.map((c) => ({
          ...c,
          no: Number(c.no),
          weight: Number(c.weight) || 0,
          // typed as "fractions, decimals", stored as a list — these are what match a question to a chapter
          topics: String(c.topics || '').split(',').map((t) => t.trim()).filter(Boolean),
        })),
      };
      if (open === 'new') await apiClient.post('/curriculum/books', body);
      else await apiClient.put(`/curriculum/books/${open}`, body);
      toast.success(open === 'new' ? 'Book recorded' : 'Book updated');
      setOpen(null); await load();
    } catch (e) { toast.error(errMsg(e, 'That could not be saved')); }
    finally { setSaving(false); }
  };

  const setState = async (id, action) => {
    try { await apiClient.post(`/curriculum/books/${id}/${action}`); toast.success(action === 'activate' ? 'Now in use' : 'Retired'); await load(); }
    catch (e) { toast.error(errMsg(e, 'That could not be changed')); }
  };
  const remove = async (id) => {
    try { await apiClient.delete(`/curriculum/books/${id}`); toast.success('Book deleted'); await load(); }
    catch (e) { toast.error(errMsg(e, 'That could not be deleted')); }
  };

  const subjectName = (id) => (meta.subjects || []).find((s) => String(s._id) === String(id))?.name || '—';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-black text-[#1b2837]"><BookOpen className="h-5 w-5 text-[#2a5cac]" /> Books and chapters</h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">
            Record each book series a class studies from, with its chapters. Teachers then tick off what they have taught, and a
            term paper can be drafted from those chapters only.
          </p>
        </div>
        <button type="button" onClick={startNew} className={btnPrimary}><Plus className="h-4 w-4" /> Record a book</button>
      </div>

      {loading ? <TableSkeleton rows={4} cols={5} /> : !books.length ? (
        <EmptyState title="No books yet" text="Record the series a class studies from — for example Star Edition, 12th edition — and list its chapters." action={<button type="button" onClick={startNew} className={btnPrimary}><Plus className="h-4 w-4" /> Record a book</button>} />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[46rem] text-sm">
            <caption className="sr-only">Books recorded for this school</caption>
            <thead className="bg-[#f7f6f2] text-start text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
              <tr>
                <th scope="col" className="px-4 py-3 text-start">Series</th>
                <th scope="col" className="px-4 py-3 text-start">Subject</th>
                <th scope="col" className="px-4 py-3 text-start">Class level</th>
                <th scope="col" className="px-4 py-3 text-start">Chapters</th>
                <th scope="col" className="px-4 py-3 text-start">In use</th>
                <th scope="col" className="px-4 py-3 text-end">&nbsp;</th>
              </tr>
            </thead>
            <tbody>
              {books.map((b) => (
                <tr key={b._id} className="border-t border-[#f0eeea]">
                  <td className="px-4 py-3">
                    <button type="button" onClick={() => startEdit(b._id)} className="text-start font-bold text-[#2a5cac] hover:underline">{b.label}</button>
                    {b.publisher && <span className="block text-xs text-[#5b6b7b]">{b.publisher}</span>}
                  </td>
                  <td className="px-4 py-3">{subjectName(b.subjectId)}</td>
                  <td className="px-4 py-3">{b.standard}</td>
                  <td className="px-4 py-3">{b.chapterCount}</td>
                  <td className="px-4 py-3"><Pill value={b.state === 'Active' ? 'Active' : b.state === 'Retired' ? 'Retired' : 'Draft'}>{b.state}</Pill></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {b.state !== 'Active' && <button type="button" onClick={() => setState(b._id, 'activate')} className="text-xs font-bold text-[#2a5cac] hover:underline">Put in use</button>}
                      {b.state === 'Active' && <button type="button" onClick={() => setState(b._id, 'retire')} className="text-xs font-bold text-[#5b6b7b] hover:underline">Retire</button>}
                      {b.chapterCount === 0 && <button type="button" onClick={() => remove(b._id)} className="text-xs font-bold text-[#9f1239] hover:underline">Delete</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {open && (
        <Modal wide title={open === 'new' ? 'Record a book' : 'Change this book'} onClose={() => setOpen(null)}>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Series" hint="As it is known in school, for example Star Edition">
                <input className={inputCls} value={form.series} onChange={(e) => setForm({ ...form, series: e.target.value })} />
              </Field>
              <Field label="Edition" hint="For example 12th. Leave empty if there is only one.">
                <input className={inputCls} value={form.edition} onChange={(e) => setForm({ ...form, edition: e.target.value })} />
              </Field>
              <Field label="Publisher">
                <input className={inputCls} value={form.publisher} onChange={(e) => setForm({ ...form, publisher: e.target.value })} />
              </Field>
              <Field label="Subject">
                <select className={inputCls} value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
                  <option value="">Choose a subject</option>
                  {(meta.subjects || []).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Class level" hint="The level the book is written for">
                <select className={inputCls} value={form.standard} onChange={(e) => setForm({ ...form, standard: e.target.value })}>
                  <option value="">Choose a level</option>
                  {levels.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </Field>
              <Field label="Language">
                <select className={inputCls} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                  <option value="en">English</option>
                  <option value="ur">Urdu</option>
                  <option value="both">Both</option>
                </select>
              </Field>
            </div>

            <div className="rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] p-3">
              <h3 className="text-sm font-black text-[#1b2837]">The book itself</h3>
              <p className="mt-0.5 text-[11px] text-[#5b6b7b]">
                Keep the publisher's PDF here and a teacher can open the actual pages while planning a lesson or a paper.
              </p>

              {pdf ? (
                <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-[#e3e7e7] bg-white px-3 py-2">
                  <FileText className="h-4 w-4 shrink-0 text-[#2a5cac]" />
                  <a href={pdf.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm font-bold text-[#2a5cac] hover:underline">
                    {pdf.name || 'The book'}
                  </a>
                  <span className="text-[11px] text-[#5b6b7b]">
                    {pdf.size ? (pdf.size >= 1024 * 1024 ? `${(pdf.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(pdf.size / 1024))} KB`) : ''}
                    {pdf.pages ? ` · ${pdf.pages} page${pdf.pages === 1 ? '' : 's'}` : ''}
                  </span>
                  <button type="button" onClick={() => setPdf(null)} className="text-xs font-bold text-[#9f1239] hover:underline">Take it off</button>
                </div>
              ) : (
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#2a5cac]/50 bg-white px-3 py-2 text-xs font-bold text-[#2a5cac] hover:bg-[#2a5cac]/5">
                  {uploading === 1 ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {uploading === 1 ? 'Uploading…' : 'Upload the book as a PDF'}
                  <input type="file" accept="application/pdf" className="sr-only" disabled={!!uploading}
                    onChange={(e) => { attachPdf(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
              )}

              <p className="mt-2 text-[11px] text-[#5b6b7b]">
                Up to 4 MB to attach. A larger book can still fill in its own chapter list below without being stored —
                the reading happens on this computer, not on the server.
              </p>
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-[#1b2837]">Chapters</h3>
                <span className="flex flex-wrap items-center gap-3">
                  <label className={`inline-flex items-center gap-1 text-xs font-bold text-[#2a5cac] hover:underline ${uploading ? 'opacity-60' : 'cursor-pointer'}`}>
                    {uploading >= 2 ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                    {uploading === 2 ? 'Reading the PDF…' : uploading === 3 ? 'No contents page — looking for the units…' : 'Read them from a PDF'}
                    <input type="file" accept="application/pdf" className="sr-only" disabled={!!uploading}
                      onChange={(e) => { readFromPdf(e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                  <button type="button" onClick={() => setPaste(paste === null ? '' : null)} className="inline-flex items-center gap-1 text-xs font-bold text-[#2a5cac] hover:underline">
                    <ClipboardPaste className="h-3.5 w-3.5" /> Paste the contents page
                  </button>
                  <button type="button" onClick={addChapter} className="text-xs font-bold text-[#2a5cac] hover:underline">Add a chapter</button>
                </span>
              </div>

              {paste !== null && (
                <div className="mb-3 rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] p-3">
                  <Field
                    label="The book's contents page"
                    hint="Copy it from the publisher's PDF, or type it from the back of the book. One chapter a line, with its number — for example “1 Factors and Multiples 1”."
                  >
                    <textarea
                      className={inputCls}
                      rows={7}
                      value={paste}
                      onChange={(e) => setPaste(e.target.value)}
                      placeholder={'1   Factors and Multiples   1\n2   Integers   20\n3   Ratio, Rate and Percentages   51'}
                    />
                  </Field>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={readContents} disabled={reading || !String(paste).trim()} className={btnPrimary}>
                      {reading ? 'Reading…' : 'Read the chapters'}
                    </button>
                    <button type="button" onClick={() => setPaste(null)} className={btnGhost}>Cancel</button>
                    <span className="text-[11px] text-[#5b6b7b]">This replaces the chapters below. Nothing is saved until you press Save.</span>
                  </div>
                </div>
              )}

              {readNote && (
                <div className="mb-3 rounded-xl border border-[#e3d4ac] bg-[#fffbeb] p-3">
                  <p className="text-sm text-[#7c5e10]">{readNote.reminder}</p>
                  {readNote.note && <p className="mt-1 text-sm text-[#7c5e10]">{readNote.note}</p>}
                  {!!(readNote.unread || []).length && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs font-bold text-[#7c5e10]">Lines that were left out</summary>
                      <ul className="mt-1 space-y-0.5">{readNote.unread.map((u, i) => <li key={i} className="font-mono text-[11px] text-[#7c5e10]">{u}</li>)}</ul>
                    </details>
                  )}
                </div>
              )}
              <ul className="space-y-2">
                {chapters.map((c, i) => (
                  <li key={i} className="rounded-xl border border-[#f0eeea] p-2">
                    <div className="flex items-start gap-2">
                      <input aria-label={`Chapter number for row ${i + 1}`} type="number" min="1" className={`${inputCls} w-20`} value={c.no} onChange={(e) => setChapter(i, { no: e.target.value })} />
                      <input aria-label={`Chapter title for row ${i + 1}`} placeholder="Chapter title" className={inputCls} value={c.title} onChange={(e) => setChapter(i, { title: e.target.value })} />
                      <input aria-label={`Share of the paper for row ${i + 1}`} type="number" min="0" max="100" placeholder="%" title="Share of the paper. Leave 0 to share evenly." className={`${inputCls} w-20`} value={c.weight || 0} onChange={(e) => setChapter(i, { weight: e.target.value })} />
                      <button type="button" onClick={() => dropChapter(i)} aria-label={`Remove row ${i + 1}`} className="mt-1 rounded-lg p-2 text-[#9f1239] hover:bg-[#fff1f2]"><Trash2 className="h-4 w-4" /></button>
                    </div>
                    {/* The headings inside the chapter. A question carries a topic, and this is what decides
                        which chapter that question belongs to — without it a paper can only go by chapter number. */}
                    <input
                      aria-label={`Topics in chapter ${c.no || i + 1}`}
                      placeholder="Topics inside this chapter, separated by commas — optional"
                      title="The headings inside the chapter. These are what match a question to this chapter."
                      className={`${inputCls} mt-2`}
                      value={c.topics || ''}
                      onChange={(e) => setChapter(i, { topics: e.target.value })}
                    />
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-[#5b6b7b]">
                The share column is optional. Leave it at 0 and the paper spreads questions evenly over the chapters taught.
                Topics are optional too, but they are what lets a question written against a heading find its way to the right chapter.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(null)} className={btnGhost}><X className="h-4 w-4" /> Cancel</button>
              <button type="button" onClick={save} disabled={saving} className={btnPrimary}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
