// The books the platform owner has shared, as a school sees them.
//
// A plain folder walk: click into a folder, read a book on screen, download it if that is allowed. Nothing here
// knows anything about the Drive it is reading — the server fetches every file, so no credential reaches a browser.

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, Eye, Folder, FileText, Search, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import { Card, EmptyState, TableSkeleton, btnGhost, errMsg, fmtDate, inputCls } from '../ui';

const size = (n) => (!n ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function BookShelf() {
  const [data, setData] = useState(null);
  const [trail, setTrail] = useState([]);          // the folders walked into, so Back means something
  const [q, setQ] = useState('');
  const [reading, setReading] = useState(null);
  const [getting, setGetting] = useState('');

  const load = async (folder, search = '') => {
    setData(null);
    try {
      const r = await apiClient.get('/book-library/browse', { params: { folder: folder || undefined, q: search || undefined } });
      setData(r.data);
    } catch (e) {
      setData({ available: true, items: [], error: e?.response?.data?.message || 'The library could not be read just now.' });
    }
  };
  useEffect(() => { load(); }, []);

  const into = (f) => { setTrail([...trail, { id: f.id, name: f.name }]); setQ(''); load(f.id); };
  const back = () => { const t = trail.slice(0, -1); setTrail(t); setQ(''); load(t.length ? t[t.length - 1].id : undefined); };

  // The server fetches the file and hands it on, so the Drive credential never reaches this browser.
  const download = async (f) => {
    setGetting(f.id);
    try {
      const r = await apiClient.get(`/book-library/file/${f.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a'); a.href = url; a.download = f.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) { toast.error(errMsg(e, 'That file could not be downloaded')); }
    finally { setGetting(''); }
  };

  if (!data) return <TableSkeleton rows={6} cols={3} />;

  if (!data.available) {
    return <EmptyState title="No book library yet" text={data.note || 'Nothing has been shared with schools yet.'} />;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-black text-[#1b2837]"><FileText className="h-5 w-5 text-[#2a5cac]" /> {data.label || 'Book library'}</h2>
        {data.note && <p className="mt-1 max-w-3xl text-sm text-[#5b6b7b]">{data.note}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!!trail.length && <button type="button" onClick={back} className={btnGhost}><ArrowLeft className="h-4 w-4" /> Back</button>}
        <nav aria-label="Where you are" className="min-w-0 flex-1 text-xs text-[#5b6b7b]">
          <button type="button" onClick={() => { setTrail([]); setQ(''); load(); }} className="font-bold text-[#2a5cac] hover:underline">All books</button>
          {trail.map((t, i) => (
            <span key={t.id}>
              <span aria-hidden="true"> / </span>
              {i === trail.length - 1 ? <span className="font-bold text-[#1b2837]">{t.name}</span>
                : <button type="button" onClick={() => { const cut = trail.slice(0, i + 1); setTrail(cut); load(t.id); }} className="text-[#2a5cac] hover:underline">{t.name}</button>}
            </span>
          ))}
        </nav>
        <form
          onSubmit={(e) => { e.preventDefault(); load(trail.length ? trail[trail.length - 1].id : undefined, q); }}
          className="flex items-center gap-1"
        >
          <label className="sr-only" htmlFor="book-search">Search in this folder</label>
          <input aria-label="Search in this folder" id="book-search" className={`${inputCls} !w-48`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search here" />
          <button type="submit" className={btnGhost} aria-label="Search"><Search className="h-4 w-4" /></button>
        </form>
      </div>

      {data.error ? (
        <Card className="border-[#e3d4ac] bg-[#fffbeb]"><p className="text-sm text-[#7c5e10]">{data.error}</p></Card>
      ) : !data.items.length ? (
        <EmptyState title="Nothing here" text={q ? 'Nothing in this folder matches that.' : 'This folder is empty.'} />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[34rem] text-sm">
            <caption className="sr-only">Books and folders</caption>
            <thead className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
              <tr>
                <th scope="col" className="px-4 py-3 text-start">Name</th>
                <th scope="col" className="px-4 py-3 text-start">Size</th>
                <th scope="col" className="px-4 py-3 text-start">Changed</th>
                <th scope="col" className="px-4 py-3 text-end">&nbsp;</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((f) => (
                <tr key={f.id} className="border-t border-[#f0eeea]">
                  <td className="px-4 py-3">
                    {f.folder ? (
                      <button type="button" onClick={() => into(f)} className="inline-flex items-center gap-2 text-start font-bold text-[#2a5cac] hover:underline">
                        <Folder aria-hidden="true" className="h-4 w-4" /> {f.name}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-[#1b2837]"><FileText aria-hidden="true" className="h-4 w-4 text-[#5b6b7b]" /> {f.name}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5b6b7b]">{f.folder ? '—' : size(f.size)}</td>
                  <td className="px-4 py-3 text-xs text-[#5b6b7b]">{f.modifiedAt ? fmtDate(f.modifiedAt) : '—'}</td>
                  <td className="px-4 py-3">
                    {!f.folder && (
                      <span className="flex justify-end gap-3">
                        <button type="button" onClick={() => setReading(f)} className="inline-flex items-center gap-1 text-xs font-bold text-[#2a5cac] hover:underline"><Eye className="h-3.5 w-3.5" /> Read</button>
                        {data.allowDownload && (
                          <button type="button" disabled={getting === f.id} onClick={() => download(f)} className="inline-flex items-center gap-1 text-xs font-bold text-[#2a5cac] hover:underline">
                            <Download className="h-3.5 w-3.5" /> {getting === f.id ? 'Getting…' : 'Download'}
                          </button>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {reading && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/70 p-3" role="dialog" aria-label={`Reading ${reading.name}`}>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-bold text-white">{reading.name}</p>
            <button type="button" onClick={() => setReading(null)} className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-black text-[#1b2837]"><X className="h-3.5 w-3.5" /> Close</button>
          </div>
          <iframe title={reading.name} src={reading.previewUrl} className="min-h-0 flex-1 rounded-xl bg-white" allow="autoplay" />
        </div>
      )}
    </div>
  );
}
