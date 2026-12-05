// The content library, and the two lists somebody has to work through (M03).
//
// The screen is built around the licence rather than the file, because that is the question a
// school actually has to answer: an item nobody has recorded the terms of is shown here as a
// problem to fix, not as a file to open. The count of hidden items is shown too — a teacher who
// cannot see something should know it exists rather than wondering whether the search is broken.

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Accessibility, Clock, Download, FileText, Film, FolderOpen, Image, Link2, Music, Search, ShieldAlert } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../utils/apiClient';
import { Card, EmptyState, Pill, TableSkeleton, errMsg } from '../components/ui';

const iconFor = (mime, source) => {
  const m = String(mime || '');
  if (m.startsWith('image/')) return Image;
  if (m.startsWith('video/')) return Film;
  if (m.startsWith('audio/')) return Music;
  if (source === 'link') return Link2;
  return FileText;
};

// The licence in a word, with the two that need a second look marked. Colours are inline because
// the build rewrites hex in classes into themeable variables, and these are meant to be fixed.
const LICENCE_LOOK = {
  unknown: { label: 'Terms not recorded', bg: '#fef2f2', fg: '#9f1239' },
  'fair-use': { label: 'Fair use (our judgement)', bg: '#fffbeb', fg: '#92400e' },
  permission: { label: 'By permission', bg: '#f0f9ff', fg: '#075985' },
  licensed: { label: 'Licensed', bg: '#f0f9ff', fg: '#075985' },
  owned: { label: 'Ours', bg: '#f0fdf4', fg: '#166534' },
  'public-domain': { label: 'Public domain', bg: '#f0fdf4', fg: '#166534' },
};
const licenceLook = (l) => LICENCE_LOOK[l] || { label: String(l || '').toUpperCase(), bg: '#f1f5f9', fg: '#334155' };

export function ContentLibrary({ role }) {
  const [data, setData] = useState(null);
  const [term, setTerm] = useState('');
  const [folder, setFolder] = useState('');
  const [folders, setFolders] = useState([]);
  const staff = role === 'admin' || role === 'teacher';

  const load = useCallback(() => {
    const q = new URLSearchParams();
    if (term) q.set('q', term);
    if (folder) q.set('folder', folder);
    apiClient.get(`/content?${q.toString()}`)
      .then((r) => setData(r.data))
      .catch((e) => { toast.error(errMsg(e, 'The library could not be loaded')); setData({ items: [] }); });
  }, [term, folder]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    apiClient.get('/content/folders').then((r) => setFolders(r.data.folders || [])).catch(() => setFolders([]));
  }, []);

  const open = async (item) => {
    try {
      const r = await apiClient.get(`/content/${item._id}/download`, { responseType: item.source === 'file' ? 'blob' : 'json' });
      if (item.source !== 'file') {
        const to = r.data?.open?.url || (r.data?.open?.drive ? `https://drive.google.com/file/d/${r.data.open.drive}/view` : '');
        if (to) window.open(to, '_blank', 'noopener');
        return;
      }
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url; a.download = item.title; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast.error(errMsg(e, 'That item could not be opened')); }
  };

  if (!data) return <TableSkeleton rows={5} cols={3} />;
  const items = data.items || [];

  return (
    <div className="mx-auto max-w-[72rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <FolderOpen className="h-5 w-5 text-[#2a5cac]" /> Library
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">
          Teaching material, and what each piece may be used for. An item whose terms nobody has
          recorded is not shown to anyone until somebody records them.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex-1 min-w-[14rem]">
          <span className="sr-only">Search the library</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5b6b7b]" />
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search titles, topics, transcripts"
            className="w-full rounded-xl border border-[#e3e7e7] py-2 pl-9 pr-3 text-sm"
          />
        </label>
        <label>
          <span className="sr-only">Folder</span>
          <select value={folder} onChange={(e) => setFolder(e.target.value)} className="rounded-xl border border-[#e3e7e7] px-3 py-2 text-sm">
            <option value="">Every folder</option>
            {folders.map((f) => <option key={f.path} value={f.path}>{f.path} ({f.items})</option>)}
          </select>
        </label>
      </div>

      {data.hidden > 0 && (
        <p className="rounded-xl px-3 py-2 text-sm" style={{ background: '#f8fafc', color: '#475569' }}>
          {data.hidden} {data.hidden === 1 ? 'item is' : 'items are'} not shown to you — either published
          to somebody else, or waiting for its terms to be recorded.
        </p>
      )}

      {!items.length ? (
        <EmptyState title="Nothing here yet" hint={term ? 'No item matches that search.' : 'Material added to the library will appear here.'} />
      ) : (
        <ul className="space-y-2">
          {items.map((i) => {
            const Icon = iconFor(i.mimeType, i.source);
            const look = licenceLook(i.licence);
            const needs = [];
            if (i.mimeType?.startsWith('image/') && !i.altText) needs.push('alt text');
            if (!i.hasCaptions && i.mimeType?.startsWith('video/')) needs.push('captions');
            return (
              <li key={i._id}>
                <Card className="flex flex-wrap items-start gap-3 p-3">
                  <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#2a5cac]" />
                  <div className="min-w-[12rem] flex-1">
                    <p className="font-bold text-[#1b2837]">{i.title}</p>
                    {i.description && <p className="mt-0.5 text-sm text-[#5b6b7b]">{i.description}</p>}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: look.bg, color: look.fg }}>
                        {look.label}
                      </span>
                      {i.credit && <span className="text-[11px] text-[#5b6b7b]">{i.credit}</span>}
                      {i.expiresOn && (
                        <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: '#92400e' }}>
                          <Clock aria-hidden="true" className="h-3 w-3" /> until {i.expiresOn}
                        </span>
                      )}
                      {i.state !== 'Published' && <Pill value={i.state}>{i.state}</Pill>}
                      {staff && needs.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: '#9a3412' }}>
                          <Accessibility aria-hidden="true" className="h-3 w-3" /> needs {needs.join(' and ')}
                        </span>
                      )}
                    </div>
                  </div>
                  {i.mayDownload ? (
                    <button type="button" onClick={() => open(i)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#e3e7e7] px-3 py-1.5 text-sm font-bold text-[#1b2837]">
                      <Download aria-hidden="true" className="h-4 w-4" /> Open
                    </button>
                  ) : (
                    <span className="self-center text-[11px] text-[#5b6b7b]">Read here, not downloadable</span>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// The queue of material that is unreadable to somebody, and the licences about to end. Two lists
// rather than one screen of warnings, because they are worked through by different people.
export function ContentReview() {
  const [queue, setQueue] = useState(null);
  const [licences, setLicences] = useState(null);

  useEffect(() => {
    apiClient.get('/content/accessibility-queue').then((r) => setQueue(r.data)).catch(() => setQueue({ items: [] }));
    apiClient.get('/content/licence-review').then((r) => setLicences(r.data)).catch(() => setLicences({ soon: [], gone: [], unknown: [] }));
  }, []);

  if (!queue || !licences) return <TableSkeleton rows={4} cols={2} />;

  const Row = ({ title, detail, tone }) => (
    <li className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e3e7e7] py-2 last:border-0">
      <span className="font-medium text-[#1b2837]">{title}</span>
      <span className="text-sm" style={{ color: tone || '#5b6b7b' }}>{detail}</span>
    </li>
  );

  return (
    <div className="mx-auto max-w-[70rem] space-y-5 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <ShieldAlert className="h-5 w-5 text-[#2a5cac]" /> Library review
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">
          What is unreadable to somebody, and what the school is about to lose the right to use.
        </p>
      </div>

      <Card className="p-4">
        <h2 className="font-black text-[#1b2837]">Cannot be read by everyone ({queue.total || 0})</h2>
        <p className="mt-0.5 text-sm text-[#5b6b7b]">
          Published and most-used material first: those are the items already failing somebody today.
        </p>
        {!(queue.items || []).length ? (
          <p className="mt-3 text-sm text-[#5b6b7b]">Nothing is waiting.</p>
        ) : (
          <ul className="mt-2">
            {queue.items.map((i) => (
              <Row key={i._id} title={i.title} detail={`needs ${i.missing.join(' and ')}`} tone="#9a3412" />
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="font-black text-[#1b2837]">Licences</h2>
        {(licences.gone || []).length > 0 && (
          <>
            <h3 className="mt-2 flex items-center gap-1.5 text-sm font-bold" style={{ color: '#9f1239' }}>
              <AlertTriangle aria-hidden="true" className="h-4 w-4" /> Already ended
            </h3>
            <ul>{licences.gone.map((i) => <Row key={i._id} title={i.title} detail={`ended ${i.expiresOn}`} tone="#9f1239" />)}</ul>
          </>
        )}
        {(licences.soon || []).length > 0 && (
          <>
            <h3 className="mt-3 text-sm font-bold" style={{ color: '#92400e' }}>Ending soon</h3>
            <ul>{licences.soon.map((i) => <Row key={i._id} title={i.title} detail={`ends ${i.expiresOn}`} tone="#92400e" />)}</ul>
          </>
        )}
        {(licences.unknown || []).length > 0 && (
          <>
            <h3 className="mt-3 text-sm font-bold text-[#1b2837]">Terms never recorded</h3>
            <p className="text-sm text-[#5b6b7b]">Not shown to anyone, including staff, until somebody records what they may be used for.</p>
            <ul>{licences.unknown.map((i) => <Row key={i._id} title={i.title} detail={i.folder} />)}</ul>
          </>
        )}
        {!(licences.gone || []).length && !(licences.soon || []).length && !(licences.unknown || []).length && (
          <p className="mt-2 text-sm text-[#5b6b7b]">Every item has its terms recorded, and none is about to end.</p>
        )}
      </Card>
    </div>
  );
}

export default ContentLibrary;
