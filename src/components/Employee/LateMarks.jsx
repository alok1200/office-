import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { useDataRefresh } from '../../hooks/useDataRefresh';
import { api } from '../../services/api';

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });

export function LateMarks({ employeeId }) {
  const [result, setResult] = useState({ rows: null, error: '' });
  const request = useRef(null);
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await api.getLateMarks(employeeId, controller.signal);
      if (!response.success) throw new Error(response.error || 'Could not load late marks.');
      if (!controller.signal.aborted) setResult({ rows: response.data, error: '' });
    } catch (error) {
      if (!controller.signal.aborted) setResult(current => ({ ...current, error: error.message }));
    }
  }, [employeeId]);

  useEffect(() => {
    load();
    return () => request.current?.abort();
  }, [load]);
  useDataRefresh(load, ['attendance', 'requests'], { intervalMs: 0 });

  return (
    <section aria-label="Late marks" className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
      <h3 className="text-sm font-bold text-black flex items-center gap-2">
        <Clock className="w-4 h-4 text-blue-600" aria-hidden="true" />
        Late marks{result.rows && ` (${result.rows.length})`}
      </h3>
      <p className="text-xs text-slate-600">Check-ins from 11:16 AM IST are marked late.</p>
      {result.error && <p role="alert" className="text-xs text-rose-700">{result.error} <button type="button" className="underline font-semibold" onClick={load}>Retry</button></p>}
      {!result.rows && !result.error && <p role="status" className="text-xs text-slate-600">Loading late marks…</p>}
      {result.rows?.length === 0 && <p className="text-xs text-slate-600">No late marks recorded.</p>}
      {!!result.rows?.length && (
        <ul className="divide-y divide-slate-100">
          {result.rows.map(row => (
            <li key={row.work_date} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
              <time dateTime={row.work_date} className="font-semibold text-black">{date.format(new Date(row.work_date))}</time>
              <time dateTime={row.check_in} className="font-semibold text-amber-800">{time.format(new Date(row.check_in))} IST</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
