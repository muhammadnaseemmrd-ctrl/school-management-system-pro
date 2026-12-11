// Money in, month by month.
//
// The overview answered "how much have we collected this year" and not "are we collecting". A
// school needs the second: a quiet month only shows up against the months either side of it.
// Built from the payments themselves — real amounts on real dates — so it is the money actually
// received, not the quarterly paid/unpaid flags, which carry no date and cannot be put on a month.
import React, { useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import apiClient from '../../utils/apiClient';

const money = (n) => `Rs ${Math.round(n).toLocaleString('en-PK')}`;

export default function MonthlyCollection() {
  const [d, setD] = useState(null);
  useEffect(() => {
    let alive = true;
    apiClient.get('/finance/collection/monthly', { params: { months: 12 } })
      .then((r) => { if (alive) setD(r.data); })
      .catch(() => { if (alive) setD({ months: [], total: 0, everTook: false }); });
    return () => { alive = false; };
  }, []);

  if (!d) return null;
  const months = d.months || [];
  const peak = Math.max(1, ...months.map((m) => m.total));
  const took = months.filter((m) => m.count > 0);
  // An average over the months that had any money in them, not over twelve — a school four months
  // into the year is not collecting a third of what it thinks.
  const average = took.length ? d.total / took.length : 0;

  return (
    <div className="rounded-2xl border border-[#e3e7e7] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-[#1b2837]">Collection month by month</h2>
          <p className="text-sm text-[#5b6b7b]">Money received over the last 12 months, less anything refunded.</p>
        </div>
        {d.total > 0 && (
          <p className="text-sm font-bold text-[#2c776c]">{money(d.total)} <span className="font-normal text-[#5b6b7b]">in total</span></p>
        )}
      </div>

      {!d.everTook ? (
        <p className="mt-4 rounded-xl border border-dashed border-[#e3e7e7] bg-[#f7f6f2] p-4 text-center text-xs text-[#5b6b7b]">
          No payment has been taken through Fees &amp; Finance yet, so there is nothing to show month by month.
          Record a payment there and it will appear here.
        </p>
      ) : (
        <>
          <ul className="mt-5 flex items-end gap-1.5" aria-label="Fee collected each month">
            {months.map((m) => (
              <li key={m.month} className="group relative flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[9px] font-bold text-[#5b6b7b] opacity-0 transition group-hover:opacity-100">
                  {m.total ? money(m.total) : '—'}
                </span>
                <div
                  className={`w-full rounded-t-md transition ${m.total ? 'bg-[#2c776c]' : 'bg-[#e3e7e7]'}`}
                  style={{ height: `${Math.max(m.total ? 6 : 3, Math.round((m.total / peak) * 96))}px` }}
                  title={`${m.label}: ${money(m.total)} from ${m.count} payment${m.count === 1 ? '' : 's'}`}
                />
                <span className="text-[9px] font-bold text-[#5b6b7b]">{m.label}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#f7f6f2] p-3">
              <p className="text-[10px] font-bold uppercase text-[#5b6b7b]">Best month</p>
              <p className="text-sm font-bold text-[#1b2837]">{d.best && d.best.total ? `${months.find((m) => m.month === d.best.month)?.label} · ${money(d.best.total)}` : '—'}</p>
            </div>
            <div className="rounded-xl bg-[#f7f6f2] p-3">
              <p className="text-[10px] font-bold uppercase text-[#5b6b7b]">Average of the months with money in</p>
              <p className="text-sm font-bold text-[#1b2837]">{average ? money(average) : '—'}</p>
            </div>
            <div className="rounded-xl bg-[#f7f6f2] p-3">
              <p className="text-[10px] font-bold uppercase text-[#5b6b7b]">This month so far</p>
              <p className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1b2837]">
                <TrendingUp className="h-3.5 w-3.5 text-[#2c776c]" />
                {money(months.length ? months[months.length - 1].total : 0)}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
