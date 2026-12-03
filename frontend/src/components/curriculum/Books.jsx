// The books a class studies from, and their chapters.
//
// This is the thing that makes "I have taught chapters 1 to 3" mean something. Until a book's chapters are recorded,
// a question can only carry a free-text topic and no paper can be held to what was actually taught.

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ClipboardPaste, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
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

  const levels = useMemo(() => [...new Set((meta.classes || []).map((c) => c.standard))], [meta.classes]);

  const load = async () => {
    try {
      const [m, b] = await Promise.all([apiClient.get('/curriculum/meta'), apiClient.get('/curriculum/books')]);
      setMeta(m.data); setBooks(b.data.books || []);
    } catch (e) { toast.error(errMsg(e, 'The books could not be loaded')); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const startNew = () => { setForm(blank); setChapters([{ no: 1, title: '' }]); setReadNote(null); setPaste(null); setOpen('new'); };
  const startEdit = async (id) => {
    try {
      const { data } = await apiClient.get(`/curriculum/books/${id}`);
      const b = data.book;
      setForm({ series: b.series, edition: b.edition, publisher: b.publisher, subjectId: String(b.subjectId || ''), standard: b.standard, language: b.language });
      setChapters((b.chapters || []).map((c) => ({ no: c.no, title: c.title, titleUr: c.titleUr || '', weight: c.weight || 0 })));
      setReadNote(null); setPaste(null); setOpen(id);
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
      setChapters(data.chapters.map((c) => ({ no: c.no, title: c.title, titleUr: '', weight: 0 })));
      setReadNote(data);
      setPaste(null);
      toast.success(`${data.chapters.length} chapter${data.chapters.length === 1 ? '' : 's'} read`);
    } catch (e) { toast.error(errMsg(e, 'That could not be read')); }
    finally { setReading(false); }
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...form, chapters: chapters.map((c) => ({ ...c, no: Number(c.no), weight: Number(c.weight) || 0 })) };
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

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-[#1b2837]">Chapters</h3>
                <span className="flex gap-3">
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
                  <li key={i} className="flex items-start gap-2">
                    <input aria-label={`Chapter number for row ${i + 1}`} type="number" min="1" className={`${inputCls} w-20`} value={c.no} onChange={(e) => setChapter(i, { no: e.target.value })} />
                    <input aria-label={`Chapter title for row ${i + 1}`} placeholder="Chapter title" className={inputCls} value={c.title} onChange={(e) => setChapter(i, { title: e.target.value })} />
                    <input aria-label={`Share of the paper for row ${i + 1}`} type="number" min="0" max="100" placeholder="%" title="Share of the paper. Leave 0 to share evenly." className={`${inputCls} w-20`} value={c.weight || 0} onChange={(e) => setChapter(i, { weight: e.target.value })} />
                    <button type="button" onClick={() => dropChapter(i)} aria-label={`Remove row ${i + 1}`} className="mt-1 rounded-lg p-2 text-[#9f1239] hover:bg-[#fff1f2]"><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-[#5b6b7b]">The share column is optional. Leave it at 0 and the paper spreads questions evenly over the chapters taught.</p>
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
