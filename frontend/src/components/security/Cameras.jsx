// The cameras a school already owns, watched by a program on the school's own machine.
//
// The thing this screen has to make unmistakable is where the watching happens. Aulensia cannot see the cameras and
// never receives a picture: a small bridge runs inside the school, decides there, and sends up a sentence. So the
// screen leads with that, offers the settings file for the school's own machine, and never pretends to show a stream.

import React, { useState } from 'react';
import { Camera, Download, KeyRound, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import { btnGhost, btnPrimary, inputCls, Field } from '../ui';
import { useGet, Loading, Note, Table, Td, Tag, AskForm, ShowOnce, Empty, dt } from '../advancement/advKit';

const call = async (method, path, body, ok) => {
  const r = await apiClient[method](`/security${path}`, body);
  if (ok) toast.success(ok);
  return r.data;
};

const WATCH_LABEL = { fall: 'Possible fall', crowd: 'Unusual crowd', tamper: 'Moved or covered' };

/* ───────────────────────── the cameras ───────────────────────── */

export function Cameras({ ver, bump, me }) {
  const g = useGet('/security/cameras', { v: ver });
  const brands = useGet('/security/cameras/brands');
  const pilots = useGet('/security/pilots', { v: ver });
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState(null);
  const [cfg, setCfg] = useState(null);

  const watchable = (pilots.data?.pilots || []).filter((p) => p.kind === 'ai_incident_camera' && p.status === 'Active');
  const cams = g.data?.cameras || [];
  const cat = brands.data;

  const getConfig = async () => {
    try {
      const d = await call('get', '/cameras/config');
      setCfg(d);
    } catch (e) { toast.error(e?.response?.data?.message || 'The settings could not be prepared'); }
  };

  const download = () => {
    const blob = new Blob([JSON.stringify({ config: cfg.config }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'bridge.config.json';
    a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <Note tone="info">
        Aulensia cannot reach your cameras, and never receives a picture. A small program — the bridge — runs on a
        machine inside the school, watches the cameras there, and sends up only what it concluded: what it thinks it
        saw, how sure it is, and the name of the clip it kept on that same machine. Every report waits for a person.
      </Note>

      {!watchable.length && (
        <Note tone="warn">
          A camera can only watch under an approved, active plan. Write one under Pilots, choose
          “A camera watched for a possible fall or an unusual crowd”, and have two different people approve it.
        </Note>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={!watchable.length} onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> Add a camera
        </button>
        <button type="button" className={btnGhost} disabled={!cams.some((c) => c.status === 'Active')} onClick={getConfig}>
          <Download className="h-4 w-4" /> Get the bridge settings
        </button>
      </div>

      <Loading g={g}>
        {!cams.length ? <Empty>No camera has been added yet.</Empty> : (
          <Table label="Cameras" min={760} head={['Camera', 'Make and address', 'Watching for', 'State', 'Last report', '']}>
            {cams.map((c) => (
              <tr key={c.id}>
                <Td>
                  <span className="font-semibold text-[#1b2837]">{c.name}</span>
                  <span className="block text-xs text-[#5b6b7b]">{c.location || '—'}{c.className ? ` · ${c.className}` : ''}{c.analog ? ' · old camera, through a recorder' : ''}</span>
                </Td>
                <Td>
                  <span className="text-xs text-[#3b4a5c]">{c.brandLabel}</span>
                  <span className="block break-all font-mono text-[10px] text-[#5b6b7b]" dir="ltr">{c.address || 'the bridge asks the camera'}</span>
                </Td>
                <Td><span className="flex flex-wrap gap-1">{(c.watch || []).map((w) => <Tag key={w} tone="info">{WATCH_LABEL[w] || w}</Tag>)}</span></Td>
                <Td><Tag tone={c.status === 'Active' ? 'good' : c.status === 'Paused' ? 'warn' : 'none'}>{c.status}</Tag></Td>
                <Td><span className="text-xs text-[#5b6b7b]">{c.lastEventAt ? dt(c.lastEventAt) : 'nothing yet'}</span></Td>
                <Td>
                  <span className="flex flex-wrap gap-2">
                    {c.status === 'Active' && <button type="button" className="text-xs font-bold text-[#5b6b7b] hover:underline" onClick={async () => { await call('post', `/cameras/${c.id}/pause`, {}, 'Paused'); bump(); }}><Pause className="inline h-3 w-3" /> Pause</button>}
                    {c.status === 'Paused' && <button type="button" className="text-xs font-bold text-[#2a5cac] hover:underline" onClick={async () => { await call('post', `/cameras/${c.id}/resume`, {}, 'Watching again'); bump(); }}><Play className="inline h-3 w-3" /> Resume</button>}
                    {c.status !== 'Retired' && (
                      <>
                        <button type="button" className="text-xs font-bold text-[#2a5cac] hover:underline" onClick={async () => { const d = await call('post', `/cameras/${c.id}/rotate-key`, {}, 'New key made'); setShown({ secret: d.key.secret, text: d.note }); bump(); }}><KeyRound className="inline h-3 w-3" /> New key</button>
                        <button type="button" className="text-xs font-bold text-[#9f1239] hover:underline" onClick={async () => { await call('post', `/cameras/${c.id}/retire`, {}, 'Retired'); bump(); }}><Trash2 className="inline h-3 w-3" /> Retire</button>
                      </>
                    )}
                  </span>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Loading>

      {cat && (
        <details className="rounded-xl border border-[#e3e7e7] bg-white p-4">
          <summary className="cursor-pointer text-sm font-bold text-[#1b2837]">Which cameras work, and which cannot</summary>
          <p className="mt-3 text-sm text-[#3b4a5c]">
            Anything that speaks RTSP, which is nearly everything — including old analog cameras, as long as they go
            through a recorder. An old camera is added as the <strong>recorder&rsquo;s</strong> address with the
            <strong> channel number</strong> of the socket it is plugged into.
          </p>
          <ul className="mt-3 grid gap-1 sm:grid-cols-2">
            {(cat.brands || []).map((b) => <li key={b.id} className="text-xs text-[#3b4a5c]">• {b.label}</li>)}
          </ul>
          <p className="mt-3 text-sm font-bold text-[#1b2837]">What cannot work</p>
          <ul className="mt-1 space-y-1">
            {(cat.cannot || []).map((x, i) => <li key={i} className="text-xs text-[#5b6b7b]">• {x}</li>)}
          </ul>
        </details>
      )}

      {adding && cat && (
        <AskForm
          wide
          title="Add a camera"
          intro="Aulensia stores the address, the make and the channel. The camera’s password is never sent to us — you type it into the bridge file on your own machine."
          confirm="Add the camera"
          onClose={() => setAdding(false)}
          fields={[
            { k: 'pilotId', label: 'Under which plan', type: 'select', required: true, options: watchable.map((p) => [p.id, `${p.no} — ${p.title}`]) },
            { k: 'name', label: 'Name it', hint: 'An alert says this, so make it somewhere a person can walk to', required: true },
            { k: 'location', label: 'Where it is' },
            { k: 'brand', label: 'Make', type: 'select', required: true, options: (cat.brands || []).map((b) => [b.id, b.label]) },
            { k: 'host', label: 'Address on the school network', hint: 'The camera’s own address, or the recorder’s if it is an old camera', ph: '192.168.1.64' },
            { k: 'port', label: 'Port', type: 'number', def: 554 },
            { k: 'channel', label: 'Channel', type: 'number', def: 1, hint: 'On a recorder, the socket the old camera is plugged into' },
            { k: 'customUrl', label: 'Or paste the whole address', hint: 'Only when the make is not listed', ph: 'rtsp://…', full: true },
            { k: 'stream', label: 'Which stream', type: 'select', def: 'sub', options: (cat.streams || []).map((s) => [s.id, s.label]) },
            { k: 'transport', label: 'How to connect', type: 'select', def: 'tcp', options: (cat.transports || []).map((s) => [s.id, s.label]) },
            { k: 'analog', label: 'An old camera, through a recorder', type: 'check', text: 'Yes' },
            { k: 'sensitivity', label: 'Sensitivity', type: 'number', def: 0.6, step: 0.05, min: 0.1, max: 0.95, hint: 'Lower reports more, and cries wolf more' },
            { k: 'watchFall', label: 'Watch for a possible fall', type: 'check', text: 'Yes', def: true },
            { k: 'watchCrowd', label: 'Watch for an unusual crowd', type: 'check', text: 'Yes' },
            { k: 'watchTamper', label: 'Watch for the camera being moved or covered', type: 'check', text: 'Yes', def: true },
          ]}
          onDone={async (v) => {
            const watch = [v.watchFall && 'fall', v.watchCrowd && 'crowd', v.watchTamper && 'tamper'].filter(Boolean);
            const d = await call('post', '/cameras', {
              pilotId: v.pilotId, name: v.name, location: v.location, brand: v.brand, host: v.host,
              port: Number(v.port) || 554, channel: Number(v.channel) || 1, customUrl: v.customUrl,
              stream: v.stream, transport: v.transport, analog: !!v.analog,
              sensitivity: Number(v.sensitivity) || 0.6, watch,
            }, 'Camera added');
            setAdding(false);
            setShown({ secret: d.key.secret, text: d.note });
            bump();
          }}
        />
      )}

      {shown && <ShowOnce title="This camera’s key" text={shown.text} secret={shown.secret} onClose={() => setShown(null)} />}

      {cfg && (
        <div className="rounded-xl border border-[#e3e7e7] bg-white p-4">
          <h3 className="text-sm font-black text-[#1b2837]">Settings for the school’s own machine</h3>
          <Note tone="warn">
            There is no key and no password in this file — we never had them. Fill those in on the machine that will
            run the bridge, and nowhere else.
          </Note>
          <ol className="mt-3 space-y-1">
            {(cfg.howTo || []).map((h, i) => <li key={i} className="text-sm text-[#3b4a5c]">{i + 1}. {h}</li>)}
          </ol>
          <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-[#f7f6f2] p-3 text-[10px] text-[#1b2837]" dir="ltr">{JSON.stringify({ config: cfg.config }, null, 2)}</pre>
          <div className="mt-3 flex gap-2">
            <button type="button" className={btnPrimary} onClick={download}><Download className="h-4 w-4" /> Save the file</button>
            <button type="button" className={btnGhost} onClick={() => setCfg(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── what the cameras reported ───────────────────────── */

export function CameraAlerts({ ver, bump }) {
  const g = useGet('/security/camera-alerts', { v: ver });
  const [deciding, setDeciding] = useState(null);
  const rows = g.data?.alerts || [];
  const waiting = rows.filter((a) => a.state === 'held');

  const KIND = { fall: 'Somebody may have fallen', crowd: 'An unusual crowd', tamper: 'The camera was moved or covered' };

  return (
    <div className="space-y-4">
      <Note tone="info">
        {g.data?.note || 'The clip stays on the school’s own machine. What is shown here is the name it was saved under there.'}
        {' '}Nothing here is a verdict: the program is often wrong in both directions, so please look before you decide.
      </Note>

      <Loading g={g}>
        {!rows.length ? <Empty>No camera has reported anything.</Empty> : (
          <Table label="What the cameras reported" min={760} head={['What', 'Where', 'When', 'How sure', 'Clip on your machine', 'State', '']}>
            {rows.map((a) => (
              <tr key={a.id}>
                <Td>
                  <span className="font-semibold text-[#1b2837]">{KIND[a.kind] || a.kind}</span>
                  {a.note && <span className="block text-xs text-[#5b6b7b]">{a.note}</span>}
                </Td>
                <Td><span className="text-xs text-[#3b4a5c]">{a.cameraName}{a.location ? ` · ${a.location}` : ''}</span></Td>
                <Td><span className="text-xs text-[#5b6b7b]">{dt(a.at)}</span></Td>
                <Td>
                  <span className="text-xs tabular-nums text-[#3b4a5c]" dir="ltr">{a.confidence === null || a.confidence === undefined ? '—' : `${Math.round(a.confidence * 100)}%`}</span>
                  {(a.flags || []).includes('low-confidence') && <Tag tone="warn">not sure</Tag>}
                </Td>
                <Td><span className="break-all font-mono text-[10px] text-[#5b6b7b]" dir="ltr">{a.localRef || '—'}</span></Td>
                <Td>
                  <Tag tone={a.state === 'held' ? 'warn' : a.state === 'used' ? 'bad' : 'none'}>
                    {a.state === 'held' ? 'waiting for a person' : a.state === 'used' ? 'really happened' : 'nothing'}
                  </Tag>
                  {a.decidedByName && <span className="block text-[10px] text-[#5b6b7b]">{a.decidedByName}</span>}
                </Td>
                <Td>{a.state === 'held' && <button type="button" className="text-xs font-bold text-[#2a5cac] hover:underline" onClick={() => setDeciding(a)}>I have looked</button>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Loading>

      {!!waiting.length && <p className="text-xs text-[#5b6b7b]">{waiting.length} alert{waiting.length === 1 ? '' : 's'} still waiting for somebody to look.</p>}

      {deciding && (
        <AskForm
          title="What did you find?"
          intro={`${KIND[deciding.kind] || deciding.kind} at ${deciding.cameraName}${deciding.localRef ? `. The clip is on the school’s machine as ${deciding.localRef}.` : '.'}`}
          confirm="Close the alert"
          onClose={() => setDeciding(null)}
          fields={[
            { k: 'decision', label: 'Was it something?', type: 'select', required: true, options: [['real', 'Yes, something really happened'], ['nothing', 'No, it was nothing']] },
            { k: 'note', label: 'What you found', type: 'textarea', required: true, rows: 3, full: true, hint: 'A sentence is enough. It is kept with the alert.' },
          ]}
          onDone={async (v) => {
            await call('post', `/camera-alerts/${deciding.id}/decide`, { decision: v.decision, note: v.note }, 'Alert closed');
            setDeciding(null); bump();
          }}
        />
      )}
    </div>
  );
}
