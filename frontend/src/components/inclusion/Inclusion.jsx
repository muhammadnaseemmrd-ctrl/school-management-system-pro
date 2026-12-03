// Children who need more than the usual: their plans, and what the school itself can offer.
//
// The screen is built around one rule. A need is about the child and is private; an adjustment is about the school
// and goes to whoever teaches them. So a teacher opening this sees a short list of things to do, and an
// administrator sees the whole plan. Neither is a setting anybody can switch — it is what the server sends.

import React, { useEffect, useMemo, useState } from 'react';
import { Accessibility, Building2, Check, ClipboardList, Plus, Send, Target, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import { Card, EmptyState, Field, Pill, TableSkeleton, btnGhost, btnPrimary, errMsg, fmtDate, inputCls } from '../ui';

const STATE_TONE = { Draft: 'Draft', Active: 'Active', Review: 'Draft', Closed: 'Retired' };

export default function Inclusion({ role = 'admin' }) {
  const [tab, setTab] = useState('plans');
  const [meta, setMeta] = useState(null);
  const [plans, setPlans] = useState(null);
  const [open, setOpen] = useState(null);
  const [students, setStudents] = useState([]);

  const load = async () => {
    try {
      const [m, p] = await Promise.all([apiClient.get('/inclusion/meta'), apiClient.get('/inclusion/plans')]);
      setMeta(m.data); setPlans(p.data);
    } catch (e) { toast.error(errMsg(e, 'This could not be loaded')); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (role !== 'admin') return;
    apiClient.get('/students').then((r) => setStudents(r.data.students || [])).catch(() => {});
  }, [role]);

  if (!meta || !plans) return <TableSkeleton rows={6} cols={4} />;
  const canEdit = meta.canSeeNeeds;   // only an administrator is sent the needs, and only they may write a plan

  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-black text-[#1b2837]"><Accessibility className="h-5 w-5 text-[#2a5cac]" /> Children who need more than the usual</h2>
        <p className="mt-1 max-w-3xl text-sm text-[#5b6b7b]">
          {canEdit ? meta.note : plans.note || 'The children you teach who need something done differently.'}
        </p>
      </div>

      {canEdit && (
        <div className="flex gap-2 border-b border-[#e3e7e7]">
          {[['plans', 'Support plans', ClipboardList], ['facilities', 'What this school offers', Building2]].map(([id, label, Icon]) => (
            <button
              key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-bold ${tab === id ? 'border-[#2a5cac] text-[#2a5cac]' : 'border-transparent text-[#5b6b7b] hover:text-[#1b2837]'}`}
            ><Icon className="h-4 w-4" /> {label}</button>
          ))}
        </div>
      )}

      {tab === 'facilities' && canEdit ? <Facilities meta={meta} />
        : open ? <PlanEditor id={open} meta={meta} canEdit={canEdit} onDone={() => { setOpen(null); load(); }} />
          : (
            <>
              {canEdit && (
                <NewPlan students={students} meta={meta} onMade={(id) => { setOpen(id); }} />
              )}
              {!plans.plans.length ? (
                <EmptyState title="Nobody yet" text={canEdit ? 'When a child needs something done differently, write a plan so the people who teach them know what to do.' : 'None of the children you teach has a support plan.'} />
              ) : (
                <Card className="overflow-x-auto p-0">
                  <table className="w-full min-w-[40rem] text-sm">
                    <caption className="sr-only">Support plans</caption>
                    <thead className="bg-[#f7f6f2] text-xs font-black uppercase tracking-wide text-[#5b6b7b]">
                      <tr>
                        <th scope="col" className="px-4 py-3 text-start">Child</th>
                        <th scope="col" className="px-4 py-3 text-start">What to do differently</th>
                        {canEdit && <th scope="col" className="px-4 py-3 text-start">Look at again</th>}
                        <th scope="col" className="px-4 py-3 text-start">State</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plans.plans.map((p) => (
                        <tr key={p.id} className="border-t border-[#f0eeea]">
                          <td className="px-4 py-3">
                            <button type="button" onClick={() => setOpen(p.id)} className="text-start font-bold text-[#2a5cac] hover:underline">{p.studentName}</button>
                          </td>
                          <td className="px-4 py-3">
                            <span className="flex flex-wrap gap-1">
                              {(p.adjustments || []).slice(0, 4).map((a) => <Pill key={a.id} value="Draft">{a.label}</Pill>)}
                              {(p.adjustments || []).length > 4 && <span className="text-xs text-[#5b6b7b]">and {p.adjustments.length - 4} more</span>}
                            </span>
                          </td>
                          {canEdit && <td className="px-4 py-3 text-xs text-[#5b6b7b]">{p.reviewOn ? fmtDate(p.reviewOn) : '—'}</td>}
                          <td className="px-4 py-3"><Pill value={STATE_TONE[p.state]}>{p.state}</Pill></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              )}
              {canEdit && !!plans.counts?.length && (
                <Card>
                  <h3 className="text-sm font-black text-[#1b2837]">Across the school</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {plans.counts.map((c) => <li key={c.id}><Pill value="Draft">{c.label}: {c.count}</Pill></li>)}
                  </ul>
                  {plans.dueForReview > 0 && <p className="mt-2 text-sm text-[#9f1239]">{plans.dueForReview} plan{plans.dueForReview === 1 ? '' : 's'} due to be looked at again.</p>}
                </Card>
              )}
            </>
          )}
    </div>
  );
}

/* ───────────────────────── starting a plan ───────────────────────── */

function NewPlan({ students, meta, onMade }) {
  const [on, setOn] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [needs, setNeeds] = useState([]);
  const [busy, setBusy] = useState(false);

  const make = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.put('/inclusion/plans', { studentId, needs });
      toast.success('Plan started');
      onMade(data.plan.id);
    } catch (e) { toast.error(errMsg(e, 'That could not be started')); }
    finally { setBusy(false); }
  };

  if (!on) return <button type="button" onClick={() => setOn(true)} className={btnPrimary}><Plus className="h-4 w-4" /> Start a plan</button>;

  return (
    <Card className="space-y-3">
      <h3 className="text-sm font-black text-[#1b2837]">Start a plan</h3>
      <Field label="Which child">
        <select className={inputCls} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
          <option value="">Choose a child</option>
          {students.map((s) => <option key={s._id} value={s._id}>{s.name}{s.rollNumber ? ` · ${s.rollNumber}` : ''}</option>)}
        </select>
      </Field>
      <fieldset>
        <legend className="mb-1 text-xs font-bold text-[#3b4a5c]">What makes school harder for them? This stays private.</legend>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {meta.needs.map((n) => (
            <label key={n.id} className="flex items-start gap-2 text-sm text-[#3b4a5c]">
              <input type="checkbox" className="mt-1 h-4 w-4" checked={needs.includes(n.id)} onChange={(e) => setNeeds(e.target.checked ? [...needs, n.id] : needs.filter((x) => x !== n.id))} />
              <span>{n.label}<span className="block text-[11px] text-[#5b6b7b]">{n.note}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-2">
        <button type="button" disabled={!studentId || busy} onClick={make} className={btnPrimary}>{busy ? 'Starting…' : 'Start'}</button>
        <button type="button" onClick={() => setOn(false)} className={btnGhost}>Cancel</button>
      </div>
    </Card>
  );
}

/* ───────────────────────── one plan ───────────────────────── */

function PlanEditor({ id, meta, canEdit, onDone }) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [goal, setGoal] = useState('');

  const load = async () => {
    try { const r = await apiClient.get(`/inclusion/plans/${id}`); setData(r.data); }
    catch (e) { toast.error(errMsg(e, 'That plan could not be opened')); onDone(); }
  };
  useEffect(() => { load(); }, [id]);

  const suggested = useMemo(() => {
    if (!data?.full) return [];
    const want = new Set(data.plan.needs || []);
    return meta.adjustments.filter((a) => a.forNeeds.some((n) => want.has(n))).map((a) => a.id);
  }, [data, meta]);

  if (!data) return <TableSkeleton rows={5} cols={2} />;
  const p = data.plan;

  const save = async (patch) => {
    setBusy('save');
    try {
      await apiClient.put('/inclusion/plans', { studentId: p.studentId, ...patch });
      await load();
    } catch (e) { toast.error(errMsg(e, 'That could not be saved')); }
    finally { setBusy(''); }
  };

  const act = async (what, body) => {
    setBusy(what);
    try { const r = await apiClient.post(`/inclusion/plans/${id}/${what}`, body || {}); toast.success(r.data.note || 'Done'); await load(); }
    catch (e) { toast.error(e?.response?.data?.message || errMsg(e, 'That could not be done')); }
    finally { setBusy(''); }
  };

  // what a teacher sees: a short list, and nothing about why
  if (!data.full) {
    return (
      <Card className="space-y-3">
        <button type="button" onClick={onDone} className={btnGhost}>Back</button>
        <h3 className="text-base font-black text-[#1b2837]">{p.studentName}</h3>
        {p.classroomNote && <p className="rounded-xl bg-[#f7f6f2] p-3 text-sm text-[#1b2837]">{p.classroomNote}</p>}
        <ul className="space-y-1.5">
          {(p.adjustments || []).map((a) => (
            <li key={a.id} className="flex items-start gap-2 text-sm text-[#1b2837]">
              <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#15724b]" />
              <span>{a.label}{a.detail ? <span className="text-[#5b6b7b]"> — {a.detail}</span> : null}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-[#5b6b7b]">{p.note}</p>
      </Card>
    );
  }

  const toggle = (adjId) => {
    const has = (p.adjustments || []).some((a) => a.id === adjId);
    const next = has ? p.adjustments.filter((a) => a.id !== adjId) : [...(p.adjustments || []), { id: adjId, detail: '' }];
    save({ adjustments: next.map((a) => ({ id: a.id, detail: a.detail || '' })) });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onDone} className={btnGhost}>Back</button>
        <span className="flex flex-wrap gap-2">
          {p.state === 'Draft' && <button type="button" disabled={!!busy} onClick={() => act('activate')} className={btnPrimary}>Start this plan</button>}
          {p.state === 'Active' && <button type="button" disabled={!!busy} onClick={() => act('to-exams')} className={btnGhost}><Send className="h-4 w-4" /> Send the exam arrangements</button>}
          {p.state !== 'Closed' && <button type="button" disabled={!!busy} onClick={() => { const r = window.prompt('Why is this plan being closed?'); if (r) act('close', { reason: r }); }} className={btnGhost}>Close it</button>}
        </span>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-base font-black text-[#1b2837]">{p.studentName}</h3>
          <Pill value={STATE_TONE[p.state]}>{p.state}</Pill>
        </div>
        <p className="text-xs text-[#5b6b7b]">Private to the people on this plan: {(p.needLabels || []).join(', ') || 'nothing recorded'}</p>

        <Field label="What the family and the school agreed" hint="Private.">
          <textarea className={inputCls} rows={2} defaultValue={p.summary} onBlur={(e) => e.target.value !== p.summary && save({ summary: e.target.value })} />
        </Field>
        <Field label="Anything a doctor or specialist has said" hint="Private. Never shown to a class teacher.">
          <textarea className={inputCls} rows={2} defaultValue={p.diagnosisNote} onBlur={(e) => e.target.value !== p.diagnosisNote && save({ diagnosisNote: e.target.value })} />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Has the family agreed?" hint="A plan cannot start without this.">
            <label className="flex items-center gap-2 text-sm text-[#3b4a5c]">
              <input type="checkbox" className="h-4 w-4" checked={p.consentGiven} onChange={(e) => save({ consentGiven: e.target.checked, consentNote: p.consentNote })} />
              Yes, and it is recorded
            </label>
          </Field>
          <Field label="When should this be looked at again?">
            <input type="date" className={inputCls} defaultValue={p.reviewOn ? String(p.reviewOn).slice(0, 10) : ''} onBlur={(e) => save({ reviewOn: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card>
        <h3 className="text-sm font-black text-[#1b2837]">What the school does differently</h3>
        <p className="mt-0.5 text-xs text-[#5b6b7b]">This part goes to whoever teaches {p.studentName.split(' ')[0]}. The reasons above do not.</p>
        {meta.categories.map((c) => {
          const inCat = meta.adjustments.filter((a) => a.cat === c.id);
          if (!inCat.length) return null;
          return (
            <fieldset key={c.id} className="mt-3">
              <legend className="text-xs font-black uppercase tracking-wide text-[#5b6b7b]">{c.label}</legend>
              <div className="mt-1 grid gap-1 sm:grid-cols-2">
                {inCat.map((a) => {
                  const on = (p.adjustments || []).some((x) => x.id === a.id);
                  const hinted = suggested.includes(a.id);
                  return (
                    <label key={a.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${hinted && !on ? 'bg-[#eef2f8]' : ''}`}>
                      <input type="checkbox" className="h-4 w-4" checked={on} onChange={() => toggle(a.id)} />
                      <span className="text-[#3b4a5c]">{a.label}{hinted && !on ? <span className="ms-1 text-[10px] font-bold text-[#2a5cac]">suggested</span> : null}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
        <Field label="A line for the class teacher" hint="What would help most, in a sentence they can read in ten seconds.">
          <textarea className={inputCls} rows={2} defaultValue={p.classroomNote} onBlur={(e) => e.target.value !== p.classroomNote && save({ classroomNote: e.target.value })} />
        </Field>
      </Card>

      <Card>
        <h3 className="flex items-center gap-2 text-sm font-black text-[#1b2837]"><Target className="h-4 w-4" /> What they are working towards</h3>
        <ul className="mt-2 space-y-2">
          {(p.goals || []).map((g) => (
            <li key={g._id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0eeea] pb-2">
              <span className="min-w-0 flex-1 text-sm text-[#1b2837]">{g.text}{g.note ? <span className="block text-[11px] text-[#5b6b7b]">{g.note}</span> : null}</span>
              <span className="flex gap-1">
                {['working', 'met', 'dropped'].map((st) => (
                  <button key={st} type="button" onClick={() => act('goal', { goalId: g._id, state: st })} aria-pressed={g.state === st}
                    className={`rounded-lg px-2 py-1 text-[11px] font-bold ${g.state === st ? 'bg-[#2a5cac] text-white' : 'border border-[#e3e7e7] text-[#3b4a5c]'}`}>
                    {st === 'working' ? 'Working on it' : st === 'met' ? 'Managed it' : 'Dropped'}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <input className={inputCls} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Reads a worksheet in 18pt without help by March" />
          <button type="button" disabled={goal.trim().length < 5} onClick={() => { act('goal', { text: goal }); setGoal(''); }} className={btnPrimary}>Add</button>
        </div>
      </Card>
    </div>
  );
}

/* ───────────────────────── what the school itself offers ───────────────────────── */

function Facilities({ meta }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => { try { const r = await apiClient.get('/inclusion/facilities'); setD(r.data); } catch (e) { toast.error(errMsg(e, 'This could not be loaded')); } };
  useEffect(() => { load(); }, []);
  if (!d) return <TableSkeleton rows={6} cols={2} />;

  const save = async (patch) => {
    setBusy(true);
    try {
      await apiClient.put('/inclusion/facilities', {
        has: d.has, notes: d.notes, statement: d.statement,
        contactName: d.contact.name, contactEmail: d.contact.email, contactPhone: d.contact.phone,
        showToFamilies: d.showToFamilies, ...patch,
      });
      await load();
      toast.success('Saved');
    } catch (e) { toast.error(errMsg(e, 'That could not be saved')); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <Card className="border-[#e3d4ac] bg-[#fffbeb]"><p className="text-sm text-[#7c5e10]">{d.note}</p></Card>
      <Card>
        <h3 className="text-sm font-black text-[#1b2837]">What this school has</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {meta.facilities.map((f) => {
            const on = d.has.includes(f.id);
            return (
              <div key={f.id} className="rounded-xl border border-[#e3e7e7] p-2.5">
                <label className="flex items-start gap-2 text-sm text-[#1b2837]">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={on} onChange={(e) => save({ has: e.target.checked ? [...d.has, f.id] : d.has.filter((x) => x !== f.id) })} />
                  <span>{f.label}{f.note ? <span className="block text-[11px] text-[#5b6b7b]">{f.note}</span> : null}</span>
                </label>
                {on && (
                  <input
                    className={`${inputCls} mt-1.5 !text-xs`} defaultValue={d.notes[f.id] || ''} placeholder="Anything a family should know — including where it does not reach"
                    onBlur={(e) => e.target.value !== (d.notes[f.id] || '') && save({ notes: { ...d.notes, [f.id]: e.target.value } })}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Card>
      <Card className="space-y-3">
        <Field label="What you want to say to families" hint="Including what you cannot do. A family deciding where to send their child deserves that.">
          <textarea className={inputCls} rows={3} defaultValue={d.statement} onBlur={(e) => e.target.value !== d.statement && save({ statement: e.target.value })} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Who to ask"><input className={inputCls} defaultValue={d.contact.name} onBlur={(e) => save({ contactName: e.target.value })} /></Field>
          <Field label="Email"><input className={inputCls} defaultValue={d.contact.email} onBlur={(e) => save({ contactEmail: e.target.value })} /></Field>
          <Field label="Phone"><input className={inputCls} defaultValue={d.contact.phone} onBlur={(e) => save({ contactPhone: e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-[#3b4a5c]">
          <input type="checkbox" className="h-4 w-4" checked={d.showToFamilies} disabled={busy} onChange={(e) => save({ showToFamilies: e.target.checked })} />
          Show this to families
        </label>
      </Card>
    </div>
  );
}
