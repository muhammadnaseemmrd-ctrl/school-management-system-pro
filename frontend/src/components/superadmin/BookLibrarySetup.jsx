// Connecting one Google Drive so every school can read the books in it.
//
// There is deliberately no box for an email and a password. Google stopped letting programs sign in that way, and
// a shared password in a database is one leak away from being everybody's problem. A service account is a robot
// with an address of its own: share the folder with it, paste its key once, and withdraw the sharing from Google
// whenever you like.

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Link2, Power, RefreshCw, Unplug, XCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import { Card, Field, Pill, TableSkeleton, btnDanger, btnGhost, btnPrimary, errMsg, fmtDate, inputCls } from '../ui';

export default function BookLibrarySetup() {
  const [data, setData] = useState(null);
  const [keyFile, setKeyFile] = useState('');
  const [folder, setFolder] = useState('');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');

  const load = async () => {
    try {
      const r = await apiClient.get('/book-library/settings');
      setData(r.data);
      setFolder(r.data.library.rootFolderId || '');
      setLabel(r.data.library.label || '');
      setNote(r.data.library.note || '');
    } catch (e) { toast.error(errMsg(e, 'This could not be loaded')); }
  };
  useEffect(() => { load(); }, []);

  const act = async (what, body, ok) => {
    setBusy(what);
    try {
      const r = await apiClient.post(`/book-library/${what}`, body || {});
      toast.success(ok || r.data.message || 'Done');
      setKeyFile('');
      await load();
      return r.data;
    } catch (e) {
      toast.error(e?.response?.data?.message || errMsg(e, 'That did not work'));
      await load();
      return null;
    } finally { setBusy(''); }
  };

  if (!data) return <TableSkeleton rows={5} cols={2} />;
  const l = data.library;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-black text-[#1b2837]"><Link2 className="h-5 w-5 text-[#2a5cac]" /> Book library</h2>
        <p className="mt-1 max-w-3xl text-sm text-[#5b6b7b]">
          One Google Drive, connected once here, that every school can read. Schools browse and download; they never
          see the connection and cannot change anything in your Drive — the link is read-only.
        </p>
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-[#1b2837]">{l.connected ? l.rootName || 'Connected' : 'Nothing connected yet'}</h3>
            {l.connected && <p className="mt-0.5 text-xs text-[#5b6b7b]">Shared with <span className="font-mono">{l.serviceAccount}</span></p>}
            {l.lastCheckedAt && (
              <p className={`mt-1 text-xs ${l.lastCheckOk ? 'text-[#15724b]' : 'text-[#9f1239]'}`}>
                {l.lastCheckOk ? <CheckCircle2 aria-hidden="true" className="me-1 inline h-3.5 w-3.5" /> : <XCircle aria-hidden="true" className="me-1 inline h-3.5 w-3.5" />}
                {l.lastCheckMessage} · checked {fmtDate(l.lastCheckedAt)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill value={l.enabled ? 'Active' : 'Draft'}>{l.enabled ? 'Schools can see it' : 'Not shown to schools'}</Pill>
            {l.connected && (
              <>
                <button type="button" disabled={!!busy} onClick={() => act('check', {}, 'The connection works')} className={btnGhost}><RefreshCw className="h-4 w-4" /> Check it</button>
                <button type="button" disabled={!!busy} onClick={() => act('enabled', { enabled: !l.enabled })} className={l.enabled ? btnGhost : btnPrimary}><Power className="h-4 w-4" /> {l.enabled ? 'Hide from schools' : 'Show to schools'}</button>
                <button type="button" disabled={!!busy} onClick={() => act('disconnect', {})} className={btnDanger}><Unplug className="h-4 w-4" /> Disconnect</button>
              </>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-black text-[#1b2837]">How to set it up</h3>
        <ol className="mt-2 space-y-1.5">
          {data.howTo.map((h, i) => <li key={i} className="text-sm text-[#3b4a5c]"><span className="font-black text-[#2a5cac]">{i + 1}.</span> {h}</li>)}
        </ol>
        <p className="mt-3 rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] p-3 text-xs text-[#5b6b7b]">{data.why}</p>
      </Card>

      <Card className="space-y-3">
        <h3 className="text-sm font-black text-[#1b2837]">{l.connected ? 'Change the connection' : 'Connect a Drive'}</h3>
        <Field label="The service account's JSON key file" hint={l.connected ? 'Leave this empty to keep the key you already pasted.' : 'Paste the whole file Google downloaded, braces and all.'}>
          <textarea className={`${inputCls} font-mono text-[11px]`} rows={6} value={keyFile} onChange={(e) => setKeyFile(e.target.value)} placeholder='{ "type": "service_account", "client_email": "books@…iam.gserviceaccount.com", "private_key": "-----BEGIN PRIVATE KEY-----…" }' dir="ltr" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="The folder" hint="Its link or its id. Share it with the service account first.">
            <input className={inputCls} value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="https://drive.google.com/drive/folders/…" dir="ltr" />
          </Field>
          <Field label="What schools should call it"><input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Book library" /></Field>
        </div>
        <Field label="A line for schools (optional)" hint="Shown above the list. Say whose books these are and what they may do with them.">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-sm text-[#3b4a5c]">
          <input type="checkbox" checked={l.allowDownload} onChange={(e) => act('connect', { folder: folder || l.rootFolderId, label, note, allowDownload: e.target.checked })} className="h-4 w-4" />
          Let schools download, not just read on screen
        </label>
        <button type="button" disabled={busy === 'connect'} onClick={() => act('connect', { keyFile: keyFile || undefined, folder, label, note }, 'Connected')} className={btnPrimary}>
          {busy === 'connect' ? 'Checking with Google…' : l.connected ? 'Save and check again' : 'Connect and check'}
        </button>
        <p className="text-[11px] text-[#5b6b7b]">The key is sealed before it is stored and is never shown again, to you or to anybody else.</p>
      </Card>
    </div>
  );
}
