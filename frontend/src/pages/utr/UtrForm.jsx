import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Plus, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import api from '../../api/axios';

const emptyLine = () => ({
  client_number: '',
  address_postcode: '',
  hours: '',
  rate: '',
});

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function calc(lines, travelRate) {
  const normalized = lines.map((l) => {
    const hours = round2(l.hours);
    const rate = round2(l.rate);
    return { ...l, hours, rate, amount: round2(hours * rate) };
  });
  const travelHours = round2(normalized.reduce((s, l) => s + (Number(l.hours) || 0), 0));
  const tRate = round2(travelRate);
  const travelAmount = round2(travelHours * tRate);
  const linesSubtotal = round2(normalized.reduce((s, l) => s + l.amount, 0));
  return {
    lines: normalized,
    travelHours,
    travelAmount,
    linesSubtotal,
    total: round2(linesSubtotal + travelAmount),
  };
}

function isoDate(value) {
  if (!value) return '';
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function fmtUk(value) {
  const s = isoDate(value);
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

export default function UtrForm() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loadingEmp, setLoadingEmp] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');

  const [employeeId, setEmployeeId] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [rotaPeriodId, setRotaPeriodId] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [adviceDate, setAdviceDate] = useState('');
  const [travelRate, setTravelRate] = useState('0.20');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState([emptyLine()]);

  useEffect(() => {
    (async () => {
      try {
        const [empRes, perRes] = await Promise.all([
          api.get('/utr/employees'),
          api.get('/utr/periods'),
        ]);
        setEmployees(empRes.data?.data ?? empRes.data ?? []);
        setPeriods(perRes.data?.data ?? perRes.data ?? []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load UTR employees.');
      } finally {
        setLoadingEmp(false);
      }
    })();
  }, []);

  function onPickEmployee(id) {
    setEmployeeId(id);
    const emp = employees.find((e) => e.employee_id === id);
    if (!emp) return;
    setEmployeeName(`${emp.first_name || ''} ${emp.last_name || ''}`.trim());
    setUtrNumber(emp.utr || '');
    setTravelRate(
      emp.travel_rate != null && emp.travel_rate !== ''
        ? String(emp.travel_rate)
        : '0.20'
    );
    // Prefill rate on empty lines
    setLines((prev) =>
      prev.map((l) =>
        l.rate === '' || l.rate == null
          ? { ...l, rate: emp.hourly_rate != null ? String(emp.hourly_rate) : l.rate }
          : l
      )
    );
  }

  const totals = useMemo(() => calc(lines, travelRate), [lines, travelRate]);

  function applyRotaPeriod(id) {
    setRotaPeriodId(id);
    const p = periods.find((x) => String(x.id) === String(id));
    if (!p) {
      setPeriodStart('');
      setPeriodEnd('');
      setPeriodLabel('');
      setAdviceDate('');
      return;
    }
    const start = isoDate(p.start_date);
    const end = isoDate(p.end_date);
    setPeriodStart(start);
    setPeriodEnd(end);
    setPeriodLabel(p.period_label || `Period ${p.period_no} - ${fmtUk(start)} TO ${fmtUk(end)}`);
    setAdviceDate(end);
  }

  function updateLine(idx, key, value) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [key]: value } : l)));
  }

  function addLine() {
    const emp = employees.find((e) => e.employee_id === employeeId);
    setLines((prev) => [
      ...prev,
      {
        ...emptyLine(),
        rate: emp?.hourly_rate != null ? String(emp.hourly_rate) : '',
      },
    ]);
  }

  function removeLine(idx) {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  async function loadFromVisits(empId = employeeId, periodId = rotaPeriodId) {
    if (!empId || !periodId) return;
    setPreviewing(true);
    setError('');
    try {
      const { data } = await api.post('/utr/preview', {
        employeeId: empId,
        rotaPeriodId: Number(periodId),
      });
      const p = data?.data ?? data;
      setEmployeeName(p.employee_name || employeeName);
      setUtrNumber(p.utr_number || utrNumber);
      setTravelRate(String(p.travel_rate ?? travelRate));
      if (p.period_label) setPeriodLabel(p.period_label);
      if (p.advice_date) setAdviceDate(isoDate(p.advice_date));
      if (p.period_start) setPeriodStart(isoDate(p.period_start));
      if (p.period_end) setPeriodEnd(isoDate(p.period_end));
      const nextLines =
        (p.lines || []).map((l) => ({
          client_number: l.client_number || '',
          address_postcode: l.address_postcode || '',
          hours: l.hours != null ? String(l.hours) : '',
          rate: l.rate != null ? String(l.rate) : '',
        })) || [];
      setLines(nextLines.length ? nextLines : [emptyLine()]);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load visits.');
    } finally {
      setPreviewing(false);
    }
  }

  async function save() {
    if (!employeeId) {
      setError('Select a UTR employee.');
      return;
    }
    if (!rotaPeriodId) {
      setError('Select a rota period.');
      return;
    }
    if (!totals.lines.some((l) => l.hours > 0)) {
      setError('Add at least one line with hours.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        employee_id: employeeId,
        employee_name: employeeName,
        utr_number: utrNumber,
        rota_period_id: Number(rotaPeriodId),
        period_start: periodStart || null,
        period_end: periodEnd || null,
        period_label: periodLabel || null,
        advice_date: adviceDate,
        travel_rate: Number(travelRate) || 0.2,
        note: note || null,
        lines: totals.lines.map((l) => ({
          client_number: l.client_number,
          address_postcode: l.address_postcode,
          hours: l.hours,
          rate: l.rate,
        })),
      };
      const { data } = await api.post('/utr', payload);
      const saved = data?.data ?? data;
      navigate(`/utr/${saved.id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save Remittance Advice.');
    } finally {
      setSaving(false);
    }
  }

  if (loadingEmp) {
    return (
      <div className="flex justify-center py-16 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() => navigate('/utr')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" /> Back to UTR
      </button>

      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">
          New Remittance Advice
        </h1>
        <p className="text-sm text-slate-500">
          Choose a UTR employee and a rota period. Period dates and the advice date come from that
          rota period. Amount = Hours × Rate; Travel = total hours × travel rate.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      {!employees.length ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No UTR employees selected. Go to Employees and click <strong>Add</strong> under the UTR
          column for the staff who should receive Remittance Advice.
        </div>
      ) : (
        <div className="card space-y-5 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Employee *
              </label>
              <select
                value={employeeId}
                onChange={(e) => {
                  onPickEmployee(e.target.value);
                  if (e.target.value && rotaPeriodId) {
                    loadFromVisits(e.target.value, rotaPeriodId);
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="">Select UTR employee…</option>
                {employees.map((e) => (
                  <option key={e.employee_id} value={e.employee_id}>
                    {e.first_name} {e.last_name} ({e.employee_id})
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Employee name"
              value={employeeName}
              onChange={(e) => setEmployeeName(e.target.value)}
            />
            <Input
              label="UTR number"
              value={utrNumber}
              onChange={(e) => setUtrNumber(e.target.value)}
            />
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Rota period *
              </label>
              <select
                value={rotaPeriodId}
                onChange={(e) => {
                  applyRotaPeriod(e.target.value);
                  if (employeeId && e.target.value) {
                    loadFromVisits(employeeId, e.target.value);
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="">Select a rota period…</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.period_label ||
                      `Period ${p.period_no} · ${fmtUk(p.start_date)} TO ${fmtUk(p.end_date)}`}
                    {p.name ? ` · ${p.name}` : ''}
                  </option>
                ))}
              </select>
              {!periods.length && (
                <p className="mt-1 text-xs text-amber-700">
                  No rota periods found. Add them in Rota Periods first.
                </p>
              )}
            </div>
            <Input label="Period start" value={fmtUk(periodStart) || '—'} disabled readOnly />
            <Input label="Period end" value={fmtUk(periodEnd) || '—'} disabled readOnly />
            <Input label="Period label" value={periodLabel || '—'} disabled readOnly />
            <Input label="Date" value={fmtUk(adviceDate) || '—'} disabled readOnly />
            <Input
              label="Travel rate (£/hour)"
              type="number"
              step="0.01"
              value={travelRate}
              onChange={(e) => setTravelRate(e.target.value)}
            />
            <div className="flex items-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => loadFromVisits()}
                loading={previewing}
                disabled={!employeeId || !rotaPeriodId}
              >
                Load from visits
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2">Client Number</th>
                  <th className="px-3 py-2">Address (Post Code)</th>
                  <th className="px-3 py-2 text-right">Hours</th>
                  <th className="px-3 py-2 text-right">Our Rate</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {totals.lines.map((l, idx) => (
                  <tr key={idx}>
                    <td className="px-2 py-1.5">
                      <input
                        className="w-full rounded border border-slate-300 px-2 py-1"
                        value={lines[idx].client_number}
                        onChange={(e) => updateLine(idx, 'client_number', e.target.value)}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        className="w-full rounded border border-slate-300 px-2 py-1"
                        value={lines[idx].address_postcode}
                        onChange={(e) => updateLine(idx, 'address_postcode', e.target.value)}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="0.01"
                        className="w-24 rounded border border-slate-300 px-2 py-1 text-right"
                        value={lines[idx].hours}
                        onChange={(e) => updateLine(idx, 'hours', e.target.value)}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="0.01"
                        className="w-24 rounded border border-slate-300 px-2 py-1 text-right"
                        value={lines[idx].rate}
                        onChange={(e) => updateLine(idx, 'rate', e.target.value)}
                      />
                    </td>
                    <td className="px-3 py-1.5 text-right font-medium text-slate-800">
                      £{l.amount.toFixed(2)}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => removeLine(idx)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Remove line"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-medium">
                  <td className="px-3 py-2" colSpan={2}>
                    Travel Cost @ {Number(travelRate || 0).toFixed(2)}/Hour
                  </td>
                  <td className="px-3 py-2 text-right">{totals.travelHours.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right">
                    £{Number(travelRate || 0).toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right">£{totals.travelAmount.toFixed(2)}</td>
                  <td />
                </tr>
                <tr className="bg-primary font-bold text-white">
                  <td className="px-3 py-2.5 text-center" colSpan={4}>
                    Total
                  </td>
                  <td className="px-3 py-2.5 text-right">£{totals.total.toFixed(2)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="secondary" onClick={addLine}>
              <Plus className="h-4 w-4" /> Add line
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => navigate('/utr')}>
                Cancel
              </Button>
              <Button type="button" onClick={save} loading={saving}>
                Save Remittance Advice
              </Button>
            </div>
          </div>

          <Input
            label="Note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note on the advice"
          />
        </div>
      )}
    </div>
  );
}
