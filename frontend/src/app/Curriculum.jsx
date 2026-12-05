// Standards frameworks, the outcome tree, and the audit a head of department actually reads (M03).
//
// The screen leads with the two numbers nobody can get any other way: how many outcomes nothing is
// planned against, and how many are written with a verb that cannot be observed. Both are faults
// in the curriculum rather than in the software, which is why they are stated plainly and the
// outcomes are listed rather than counted.

import React, { useEffect, useState } from 'react';
import { BookMarked, GitBranch, ListTree, Lock, Target } from 'lucide-react';
import { toast } from 'react-hot-toast';
import apiClient from '../utils/apiClient';
import { Card, EmptyState, Pill, TableSkeleton, errMsg } from '../components/ui';

export function FrameworkList() {
  const [list, setList] = useState(null);

  useEffect(() => {
    apiClient.get('/curriculum-map/frameworks')
      .then((r) => setList(r.data || []))
      .catch((e) => { toast.error(errMsg(e, 'The frameworks could not be loaded')); setList([]); });
  }, []);

  if (!list) return <TableSkeleton rows={4} cols={3} />;

  return (
    <div className="mx-auto max-w-[70rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <BookMarked className="h-5 w-5 text-[#2a5cac]" /> Curriculum
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5b6b7b]">
          The outcomes lessons and questions are tagged against. A framework somebody else published
          can be read and mapped to, but not rewritten here.
        </p>
      </div>

      {!list.length ? (
        <EmptyState title="No frameworks yet" hint="An administrator can write the school its own scheme of work, or copy a published one." />
      ) : (
        <ul className="space-y-2">
          {list.map((f) => (
            <li key={f._id}>
              <Card className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-[14rem] flex-1">
                  <p className="font-bold text-[#1b2837]">
                    {f.title} <span className="font-normal text-[#5b6b7b]">· {f.code} v{f.version}</span>
                  </p>
                  <p className="mt-0.5 text-sm text-[#5b6b7b]">
                    {f.origin}{f.publisher ? ` · ${f.publisher}` : ''} · {f.outcomeCount} {f.outcomeCount === 1 ? 'outcome' : 'outcomes'}
                  </p>
                </div>
                <Pill value={f.state}>{f.state}</Pill>
                {!f.mayEdit && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#5b6b7b]">
                    <Lock aria-hidden="true" className="h-3 w-3" />
                    {f.shared ? 'published elsewhere' : 'frozen'}
                  </span>
                )}
                <a href={`/app/curriculum/frameworks/${f._id}`}
                  className="rounded-xl border border-[#e3e7e7] px-3 py-1.5 text-sm font-bold text-[#1b2837]">Open</a>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Branch = ({ node, levelNames }) => (
  <li className="border-l border-[#e3e7e7] pl-3">
    <div className="py-1">
      <span className="font-mono text-[11px] text-[#5b6b7b]">{node.code}</span>{' '}
      <span className={node.measurable === false ? 'font-medium' : 'text-[#1b2837]'}
        style={node.measurable === false ? { color: '#9a3412' } : undefined}>
        {node.statement}
      </span>
      {node.measurable === false && (
        <span className="ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: '#fffbeb', color: '#92400e' }}>
          cannot be assessed as written
        </span>
      )}
      {levelNames?.[node.depth] && (
        <span className="ml-2 text-[10px] uppercase tracking-wide text-[#5b6b7b]">{levelNames[node.depth]}</span>
      )}
    </div>
    {!!(node.children || []).length && (
      <ul>{node.children.map((c) => <Branch key={c._id} node={c} levelNames={levelNames} />)}</ul>
    )}
  </li>
);

export function FrameworkView() {
  const id = (typeof window !== 'undefined' ? window.location.pathname : '').split('/').filter(Boolean).pop();
  const [data, setData] = useState(null);
  const [audit, setAudit] = useState(null);

  useEffect(() => {
    if (!id) return;
    apiClient.get(`/curriculum-map/frameworks/${id}`)
      .then((r) => setData(r.data))
      .catch((e) => { toast.error(errMsg(e, 'That framework could not be loaded')); setData({ tree: [] }); });
    apiClient.get(`/curriculum-map/frameworks/${id}/audit`).then((r) => setAudit(r.data)).catch(() => setAudit(null));
  }, [id]);

  if (!data) return <TableSkeleton rows={6} cols={2} />;
  const fw = data.framework || {};

  return (
    <div className="mx-auto max-w-[70rem] space-y-4 px-4 py-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-black text-[#1b2837]">
          <ListTree className="h-5 w-5 text-[#2a5cac]" /> {fw.title || 'Framework'}
        </h1>
        <p className="mt-1 text-sm text-[#5b6b7b]">
          {fw.code} v{fw.version} · {fw.origin}{fw.publisher ? ` · ${fw.publisher}` : ''}
          {!fw.mayEdit && ' · read only here'}
        </p>
      </div>

      {audit && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="p-3">
            <p className="text-2xl font-black text-[#1b2837]">{audit.outcomes}</p>
            <p className="text-sm text-[#5b6b7b]">outcomes</p>
          </Card>
          <Card className="p-3">
            <p className="text-2xl font-black" style={{ color: audit.notPlanned ? '#9f1239' : '#166534' }}>{audit.notPlanned}</p>
            <p className="text-sm text-[#5b6b7b]">nothing planned against them</p>
          </Card>
          <Card className="p-3">
            <p className="text-2xl font-black" style={{ color: (audit.cannotBeAssessed || []).length ? '#92400e' : '#166534' }}>
              {(audit.cannotBeAssessed || []).length}
            </p>
            <p className="text-sm text-[#5b6b7b]">cannot be assessed as written</p>
          </Card>
        </div>
      )}

      {audit && (audit.cannotBeAssessed || []).length > 0 && (
        <Card className="p-4">
          <h2 className="flex items-center gap-1.5 font-black text-[#1b2837]">
            <Target className="h-4 w-4" aria-hidden="true" /> Written with a verb nobody can observe
          </h2>
          <p className="mt-0.5 text-sm text-[#5b6b7b]">
            An outcome that says &ldquo;understand&rdquo; or &ldquo;be aware of&rdquo; cannot be marked,
            so nothing can report on it. These are saved as written; rewording them is a curriculum job.
          </p>
          <ul className="mt-2">
            {audit.cannotBeAssessed.map((o) => (
              <li key={o.code} className="border-b border-[#e3e7e7] py-1.5 text-sm last:border-0">
                <span className="font-mono text-[11px] text-[#5b6b7b]">{o.code}</span> {o.statement}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {audit && (audit.prerequisiteLoops || []).length > 0 && (
        <Card className="p-4">
          <h2 className="flex items-center gap-1.5 font-black" style={{ color: '#9f1239' }}>
            <GitBranch className="h-4 w-4" aria-hidden="true" /> Prerequisites that form a loop
          </h2>
          <p className="mt-0.5 text-sm text-[#5b6b7b]">No teaching order can satisfy these.</p>
          <ul className="mt-2 text-sm">{audit.prerequisiteLoops.map((c, n) => <li key={n}>{c.join(' → ')}</li>)}</ul>
        </Card>
      )}

      <Card className="p-4">
        <h2 className="font-black text-[#1b2837]">The outcomes</h2>
        {!(data.tree || []).length ? (
          <p className="mt-2 text-sm text-[#5b6b7b]">This framework has no outcomes in it yet.</p>
        ) : (
          <ul className="mt-2">{data.tree.map((n) => <Branch key={n._id} node={n} levelNames={data.levelNames} />)}</ul>
        )}
      </Card>
    </div>
  );
}

export default FrameworkList;
