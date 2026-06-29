import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Printer, Loader2, Save } from 'lucide-react';
import api from '../../api/axios';
import { usePermission } from '../../hooks/usePermission';

const BLUE = '#1f2fce';

// Plain number with thousands separators and 2 decimals (no currency symbol).
const num = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleDateString('en-GB', { month: 'short' });
  return `${day}-${mon}-${d.getFullYear()}`;
}

export default function Payslip() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasPermission, isAdmin } = usePermission();
  const canEdit = isAdmin || hasPermission('payroll', 'update');
  const canReadAll = isAdmin || hasPermission('payroll', 'read');

  const [slip, setSlip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState({ income_tax: '', national_insurance: '', employer_ni: '' });
  const [saving, setSaving] = useState(false);

  async function loadSlip() {
    try {
      // Admins read any payslip; carers read only their own.
      const url = canReadAll ? `/payroll/payslips/${id}` : `/payroll/mine/${id}`;
      const { data } = await api.get(url);
      const s = data?.data ?? data;
      setSlip(s);
      setForm({
        income_tax: Number(s.income_tax) || 0,
        national_insurance: Number(s.national_insurance) || 0,
        employer_ni: Number(s.employer_ni) || 0,
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load payslip.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSlip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function saveDeductions() {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.patch(`/payroll/payslips/${id}`, {
        income_tax: form.income_tax,
        national_insurance: form.national_insurance,
        employer_ni: form.employer_ni,
      });
      const s = data?.data ?? data;
      setSlip(s);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save deductions.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  if (error && !slip) {
    return <div className="p-10 text-center text-red-600">{error}</div>;
  }
  if (!slip) {
    return <div className="p-10 text-center text-slate-500">Payslip not found.</div>;
  }

  const emp = slip.employee || {};
  const company = slip.company || {};
  const period = slip.period || {};
  const ytd = slip.ytd || {};
  const fullName =
    slip.employee_name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim();
  const addressLines = (emp.address || '')
    .split(/,|\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const cell = 'border px-2 py-1';
  const head = 'border px-2 py-1 font-semibold text-white text-center';
  const border = { borderColor: BLUE };
  const band = { backgroundColor: BLUE, borderColor: BLUE };

  return (
    <div className="min-h-screen bg-slate-100 py-8 print:bg-white print:py-0">
      {/* Toolbar (hidden when printing) */}
      <div className="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 print:hidden">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover"
        >
          <Printer className="h-4 w-4" /> Download PDF
        </button>
      </div>

      {/* Admin deductions editor (hidden when printing) */}
      {canEdit && (
        <div className="mx-auto mb-4 max-w-4xl rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card print:hidden">
          <p className="mb-2 text-sm font-semibold text-slate-700">
            Deductions — net pay updates automatically
          </p>
          <div className="flex flex-wrap items-end gap-3">
            {[
              ['income_tax', 'Income Tax'],
              ['national_insurance', 'National Insurance'],
              ['employer_ni', 'Employer NIC (YTD only)'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="mb-1 block text-xs font-medium text-slate-500">{label}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                  className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            ))}
            <button
              onClick={saveDeductions}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save
            </button>
          </div>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </div>
      )}

      {/* ---- The payslip template ---- */}
      <div
        className="mx-auto max-w-4xl border bg-white p-4 text-[12px] text-slate-800 shadow-card print:max-w-none print:shadow-none"
        style={border}
      >
        {/* Identity header */}
        <table className="w-full border-collapse" style={border}>
          <thead>
            <tr style={band}>
              <th className={head} style={border}>Employee No.</th>
              <th className={head} style={border}>Employee</th>
              <th className={head} style={border}>Date.</th>
              <th className={head} style={border}>National Insurance No.</th>
            </tr>
          </thead>
          <tbody>
            <tr className="text-center font-semibold">
              <td className={cell} style={border}>{emp.employee_no || '—'}</td>
              <td className={cell} style={border}>{fullName}</td>
              <td className={cell} style={border}>{fmtDate(slip.period_end)}</td>
              <td className={cell} style={border}>{emp.ni_number || '—'}</td>
            </tr>
          </tbody>
        </table>

        {/* Payments + Deductions */}
        <div className="mt-2 grid grid-cols-2 gap-3">
          {/* Payments */}
          <table className="w-full border-collapse self-start" style={border}>
            <thead>
              <tr style={band}>
                <th className={`${head} text-left`} style={border}>Payments</th>
                <th className={head} style={border}>Units</th>
                <th className={head} style={border}>Rate</th>
                <th className={head} style={border}>Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={cell} style={border}>Rate 1</td>
                <td className={`${cell} text-right`} style={border}>{num(slip.total_hours)}</td>
                <td className={`${cell} text-right`} style={border}>{num(slip.hourly_rate)}</td>
                <td className={`${cell} text-right`} style={border}>{num(slip.gross_pay)}</td>
              </tr>
              <tr className="font-semibold">
                <td className={cell} style={border}>Total Hourly Pay</td>
                <td className={cell} style={border}></td>
                <td className={cell} style={border}></td>
                <td className={`${cell} text-right`} style={border}>{num(slip.gross_pay)}</td>
              </tr>
              <tr>
                <td className={cell} style={border}>Travel Cost</td>
                <td className={cell} style={border}></td>
                <td className={cell} style={border}></td>
                <td className={`${cell} text-right`} style={border}>{num(slip.travel_cost)}</td>
              </tr>
              <tr className="font-bold">
                <td className={cell} style={border}>Total Payments</td>
                <td className={cell} style={border}></td>
                <td className={cell} style={border}></td>
                <td className={`${cell} text-right`} style={border}>{num(slip.total_payments)}</td>
              </tr>
            </tbody>
          </table>

          {/* Deductions */}
          <table className="w-full border-collapse self-start" style={border}>
            <thead>
              <tr style={band}>
                <th className={`${head} text-left`} style={border}>Deductions</th>
                <th className={head} style={border}>Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={cell} style={border}>Income Tax</td>
                <td className={`${cell} text-right`} style={border}>{num(slip.income_tax)}</td>
              </tr>
              <tr>
                <td className={cell} style={border}>National Insurance</td>
                <td className={`${cell} text-right`} style={border}>{num(slip.national_insurance)}</td>
              </tr>
              <tr className="font-bold">
                <td className={cell} style={border}>Total Deductions</td>
                <td className={`${cell} text-right`} style={border}>{num(slip.total_deductions)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Address + period totals + YTD */}
        <div className="mt-3 grid grid-cols-3 gap-3">
          {/* Address */}
          <div className="border p-2" style={border}>
            <p className="font-semibold">{fullName}</p>
            {addressLines.length ? (
              addressLines.map((line, i) => <p key={i} className="text-slate-600">{line}</p>)
            ) : (
              <p className="text-slate-400">No address on file</p>
            )}
          </div>

          {/* Totals This Period */}
          <table className="h-fit w-full border-collapse" style={border}>
            <thead>
              <tr style={band}>
                <th className={`${head} text-center`} colSpan={2} style={border}>
                  Totals This Period
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={cell} style={border}>Total Payments</td>
                <td className={`${cell} text-right`} style={border}>{num(slip.total_payments)}</td>
              </tr>
              <tr>
                <td className={cell} style={border}>Total Deductions</td>
                <td className={`${cell} text-right`} style={border}>{num(slip.total_deductions)}</td>
              </tr>
            </tbody>
          </table>

          {/* Totals Year To Date */}
          <table className="h-fit w-full border-collapse" style={border}>
            <thead>
              <tr style={band}>
                <th className={`${head} text-center`} colSpan={2} style={border}>
                  Totals Year To Date
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={cell} style={border}>Taxable Gross Pay</td>
                <td className={`${cell} text-right`} style={border}>{num(ytd.taxable_gross)}</td>
              </tr>
              <tr>
                <td className={cell} style={border}>Income Tax</td>
                <td className={`${cell} text-right`} style={border}>{num(ytd.income_tax)}</td>
              </tr>
              <tr>
                <td className={cell} style={border}>Employee NIC</td>
                <td className={`${cell} text-right`} style={border}>{num(ytd.employee_ni)}</td>
              </tr>
              <tr>
                <td className={cell} style={border}>Employer NIC</td>
                <td className={`${cell} text-right`} style={border}>{num(ytd.employer_ni)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Footer: company + net pay */}
        <div className="mt-3 grid grid-cols-3 gap-3">
          <div className="col-span-2 border p-2" style={border}>
            <p className="text-sm font-bold">{company.company_name || 'Lets Care All Ltd.'}</p>
            <p className="mt-1 text-[11px] text-slate-600">
              Tax Code: {emp.tax_code || '—'} &nbsp; NI table: {emp.ni_table || '—'} &nbsp; Tax
              Period: {period.period_no ? `Pd ${period.period_no}` : '—'} &nbsp; Payment Method:{' '}
              {emp.payment_method || 'Bank Transfer'}
            </p>
          </div>
          <div
            className="flex items-center justify-between border px-3 py-2 text-lg font-bold"
            style={border}
          >
            <span>NET PAY &nbsp;£</span>
            <span>{num(slip.net_pay)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
