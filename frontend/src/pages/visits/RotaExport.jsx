import { useEffect, useMemo, useState } from 'react';
import { Download, Loader2, Search } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import api from '../../api/axios';
import { downloadPdfPostFromApi } from '../../utils/downloadZip';

function fmtPeriodDate(d) {
  if (!d) return '';
  const s = String(d).slice(0, 10);
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return s;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function RotaExport() {
  const [periods, setPeriods] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [periodId, setPeriodId] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [empSearch, setEmpSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const [pRes, eRes] = await Promise.all([
          api.get('/visits/periods'),
          api.get('/employees'),
        ]);
        if (cancelled) return;
        const plist = pRes.data?.data ?? pRes.data ?? [];
        const elist = eRes.data?.data ?? eRes.data ?? [];
        setPeriods(Array.isArray(plist) ? plist : []);
        setEmployees(Array.isArray(elist) ? elist : []);
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Failed to load periods / employees.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    const list = !q
      ? employees
      : employees.filter((e) => {
          const name = `${e.first_name || ''} ${e.last_name || ''}`.toLowerCase();
          const id = String(e.employee_id || '').toLowerCase();
          const no = String(e.employee_no || '').toLowerCase();
          return name.includes(q) || id.includes(q) || no.includes(q);
        });
    return [...list].sort((a, b) => {
      const an = `${a.first_name || ''} ${a.last_name || ''}`.trim().toLowerCase();
      const bn = `${b.first_name || ''} ${b.last_name || ''}`.trim().toLowerCase();
      return an.localeCompare(bn, undefined, { sensitivity: 'base' });
    });
  }, [employees, empSearch]);

  const allFilteredSelected =
    filteredEmployees.length > 0 &&
    filteredEmployees.every((e) => selected.has(e.employee_id));

  function toggleAllFiltered() {
    const next = new Set(selected);
    if (allFilteredSelected) {
      filteredEmployees.forEach((e) => next.delete(e.employee_id));
    } else {
      filteredEmployees.forEach((e) => next.add(e.employee_id));
    }
    setSelected(next);
  }

  function toggleOne(id) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  // Light preview count when period / selection changes
  useEffect(() => {
    if (!periodId) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const params = {
          rotaPeriodId: periodId,
          pageSize: 1,
          page: 1,
          activeOnly: true,
        };
        // If employees selected, sum counts per employee (API is single employeeId)
        if (selected.size === 0) {
          const { data } = await api.get('/visits', { params });
          const payload = data?.data ?? data;
          if (!cancelled) {
            setPreview({
              visits: payload?.total ?? 0,
              hours: payload?.totalHours ?? 0,
              scope: 'all employees',
            });
          }
        } else if (selected.size === 1) {
          const employeeId = [...selected][0];
          const { data } = await api.get('/visits', {
            params: { ...params, employeeId },
          });
          const payload = data?.data ?? data;
          if (!cancelled) {
            setPreview({
              visits: payload?.total ?? 0,
              hours: payload?.totalHours ?? 0,
              scope: '1 employee',
            });
          }
        } else {
          // Multi: fetch stats without employee filter then we can't filter multi —
          // use visits list with pageSize=all is heavy. Call export isn't needed;
          // show selection count only.
          if (!cancelled) {
            setPreview({
              visits: null,
              hours: null,
              scope: `${selected.size} employees selected`,
            });
          }
        }
      } catch {
        if (!cancelled) setPreview(null);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [periodId, selected]);

  async function downloadPdf() {
    if (!periodId) {
      setError('Select a rota period first.');
      return;
    }
    setDownloading(true);
    setError('');
    try {
      const body = {
        rotaPeriodId: Number(periodId),
        employeeIds: selected.size ? [...selected] : undefined,
      };
      const period = periods.find((p) => String(p.id) === String(periodId));
      const fallback = `rota_${(period?.name || periodId).replace(/\s+/g, '_')}.pdf`;
      await downloadPdfPostFromApi('/visits/export/pdf', body, fallback);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to download PDF.');
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Rota PDF</h1>
        <p className="text-sm text-slate-500">
          Download Care Staff Rota for a selected period. One employee → one PDF. Multiple or all
          staff → a ZIP with a separate PDF for each employee. Columns: First/Last Name (client),
          Address, Postal Code, Date, Weeks, Start, End, Hours. Staff line shows the carer.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-4 rounded-xl border border-slate-100 bg-white p-5 shadow-card">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              Rota period <span className="text-red-500">*</span>
            </label>
            <select
              value={periodId}
              onChange={(e) => setPeriodId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">Select period…</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({fmtPeriodDate(p.start_date)} – {fmtPeriodDate(p.end_date)})
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
            {previewLoading ? (
              <span className="inline-flex items-center gap-2 text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking…
              </span>
            ) : !periodId ? (
              <span>Choose a period to enable download.</span>
            ) : preview?.visits != null ? (
              <span>
                About <strong>{preview.visits}</strong> visit
                {preview.visits === 1 ? '' : 's'}
                {preview.hours != null
                  ? ` · ${Number(preview.hours).toFixed(2)} hours`
                  : ''}{' '}
                ({preview.scope}). Leave employees unchecked to include everyone in the period.
              </span>
            ) : (
              <span>
                {preview?.scope || 'Ready'}. Leave employees unchecked to include everyone in the
                period.
              </span>
            )}
          </div>

          <Button
            onClick={downloadPdf}
            loading={downloading}
            disabled={!periodId || downloading}
            className="w-full sm:w-auto"
          >
            <Download className="h-4 w-4" />
            {selected.size === 1 ? 'Download PDF' : 'Download ZIP (individual PDFs)'}
          </Button>
        </div>

        <div className="rounded-xl border border-slate-100 bg-white p-5 shadow-card">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-700">Employees</p>
              <p className="text-xs text-slate-500">
                Select one or more, or none for all staff in the period.
                {selected.size > 0 ? ` · ${selected.size} selected` : ''}
              </p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={toggleAllFiltered}>
                {allFilteredSelected ? 'Clear filtered' : 'Select filtered'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelected(new Set())}
                disabled={!selected.size}
              >
                Clear all
              </Button>
            </div>
          </div>

          <div className="mb-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Search employee name or ID…"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="max-h-[28rem] overflow-y-auto rounded-lg border border-slate-100">
            {filteredEmployees.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-400">No employees found.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredEmployees.map((e) => {
                  const id = e.employee_id;
                  const checked = selected.has(id);
                  const name =
                    `${e.first_name || ''} ${e.last_name || ''}`.trim() || e.employee_id;
                  return (
                    <li key={id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOne(id)}
                          className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary/30"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-800">
                            {name}
                          </span>
                          <span className="block truncate text-xs text-slate-500">
                            {e.employee_id}
                            {e.employee_no ? ` · ${e.employee_no}` : ''}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
