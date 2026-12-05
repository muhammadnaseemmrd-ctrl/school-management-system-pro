// The daily review queue, and what a learner has actually shown (M10).
//
// The queue says why each card is due, because a learner who is told "the gap grew from 3 to 6
// days because you got it right three times" keeps going, and one shown an opaque schedule stops.
//
// The mastery view leads with the thing a percentage hides: how much evidence there is. "100% on
// one attempt" and "90% over six attempts across three weeks" are not the same claim, and showing
// both as a green tick is what makes a progress screen untrustworthy.

import React, { useCallback, useEffect, useState } from 'react';
import { Brain, CheckCircle2, Clock, Target, XCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../utils/apiClient';
import { Card, EmptyState, TableSkeleton, errMsg } from '../components/ui';

const LOOK = {
  mastered: { label: 'Shown', bg: '#f0fdf4', fg: '#166534' },
  promising: { label: 'Promising', bg: '#f0f9ff', fg: '#075985' },
  working: { label: 'Working on it', bg: '#fffbeb', fg: '#92400e' },
  struggling: { label: 'Struggling', bg: '#fef2f2', fg: '#9f1239' },
  stale: { label: 'Needs showing again', bg: '#f8fafc', fg: '#475569' },
  'no-evidence': { label: 'Nothing yet', bg: '#f1f5f9', fg: '#334155' },
};
const CONFIDENCE = { thin: 'on thin evidence', fair: 'on fair evidence', good: 'on good evidence', none: '' };

export function ReviewQueue() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState('');

  const load = useCallback(() => apiClient.get('/mastery/review/due')
    .then((r) => setData(r.data))
    .catch((e) => { toast.error(errMsg(e, 'Your review could not be loaded')); setData({ cards: [] }); }), []);

  useEffect(() => { load(); }, [load]);

  const answer = async (id, right) => {
    setBusy(true);
    try {
      const r = await apiClient.post(`/mastery/review/${id}/answer`, { right });
      setWhy(r.data.why || '');
      await load();
    } catch (e) { toast.error(errMsg(e, 'That could not be recorded')); }
    setBusy(false);
  };

  if (!data) return <TableSkeleton rows={3} cols={2} />;
  const cards = data.cards || [];
  const card = cards[0];

  return (
    <div className="mx-auto max-w-[44rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <Brain className="h-5 w-5 text-[#2a5cac]" /> Review
        </h1>
        <p className="mt-1 text-sm text-[#5b6b7b]">
          Things to go over again, spaced out so they stick.
          {data.waiting ? ` ${data.waiting} waiting.` : ''}
        </p>
        {data.note && <p className="mt-1 text-sm text-[#5b6b7b]">{data.note}</p>}
      </div>

      {why && (
        <p className="rounded-xl px-3 py-2 text-sm" style={{ background: '#f0f9ff', color: '#075985' }} role="status">{why}</p>
      )}

      {!card ? (
        <EmptyState title="Nothing due" hint="Come back when something is ready to go over again." />
      ) : (
        <Card className="p-5">
          <p className="text-[11px] uppercase tracking-wide text-[#5b6b7b]">
            Due {card.dueOn}{card.seen ? ` · seen ${card.seen} ${card.seen === 1 ? 'time' : 'times'}` : ''}
          </p>
          <p className="mt-2 text-lg font-bold text-[#1b2837]">{card.prompt || 'Go over this again'}</p>
          {card.lastReason && <p className="mt-2 text-sm text-[#5b6b7b]">{card.lastReason}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => answer(card._id, true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-bold text-white"
              style={{ background: '#2c776c' }}>
              <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> I knew it
            </button>
            <button type="button" disabled={busy} onClick={() => answer(card._id, false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e3e7e7] px-4 py-2 font-bold text-[#1b2837]">
              <XCircle aria-hidden="true" className="h-4 w-4" /> Not yet
            </button>
          </div>
        </Card>
      )}

      {cards.length > 1 && (
        <p className="text-sm text-[#5b6b7b]">
          {cards.length - 1} more after this one, longest overdue first.
        </p>
      )}
    </div>
  );
}

export function MasteryView({ role }) {
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  const studentId = path.split('/').filter(Boolean)[2] || '';
  const [data, setData] = useState(null);

  useEffect(() => {
    const url = studentId ? `/mastery/students/${studentId}` : '';
    if (!url) { setData({ outcomes: [] }); return; }
    apiClient.get(url)
      .then((r) => setData(r.data))
      .catch((e) => { toast.error(errMsg(e, 'That could not be loaded')); setData({ outcomes: [] }); });
  }, [studentId]);

  if (!data) return <TableSkeleton rows={5} cols={3} />;
  const rows = data.outcomes || [];

  return (
    <div className="mx-auto max-w-[62rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <Target className="h-5 w-5 text-[#2a5cac]" /> What has been shown
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">{data.note}</p>
      </div>

      {data.setting && (
        <p className="text-sm text-[#5b6b7b]">
          This school counts something as shown at {data.setting.thresholdPercent}%, over at least{' '}
          {data.setting.minAttempts} attempts on {data.setting.minDays} separate days.
        </p>
      )}

      {!rows.length ? (
        <EmptyState title="Nothing recorded yet" hint="Marks and practice tagged to an outcome will show here." />
      ) : (
        <ul className="space-y-2">
          {rows.map((o) => {
            const look = LOOK[o.state] || LOOK['no-evidence'];
            return (
              <li key={o.outcomeId}>
                <Card className="p-3">
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-[14rem] flex-1">
                      <p className="font-medium text-[#1b2837]">
                        {o.code && <span className="mr-1.5 font-mono text-[11px] text-[#5b6b7b]">{o.code}</span>}
                        {o.statement || 'Outcome'}
                      </p>
                      <p className="mt-1 text-sm text-[#5b6b7b]">{o.why}</p>
                    </div>
                    <div className="text-right">
                      <span className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ background: look.bg, color: look.fg }}>{look.label}</span>
                      {o.percent !== null && o.percent !== undefined && (
                        <p className="mt-1 text-sm font-bold text-[#1b2837]">{o.percent}%</p>
                      )}
                      {CONFIDENCE[o.confidence] && (
                        <p className="text-[11px] text-[#5b6b7b]">{CONFIDENCE[o.confidence]}</p>
                      )}
                      {o.stale && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px]" style={{ color: '#475569' }}>
                          <Clock aria-hidden="true" className="h-3 w-3" /> last {o.lastOn}
                        </p>
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default ReviewQueue;
