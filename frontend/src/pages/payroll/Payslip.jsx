import { useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Download, Loader2, Printer, Save } from 'lucide-react';
import api from '../../api/axios';
import { usePermission } from '../../hooks/usePermission';
import { downloadPdfFromApi } from '../../utils/downloadZip';

/** Reference payslip royal blue */
const BLUE = '#0000FF';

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
  const location = useLocation();
  const { hasPermission, isAdmin } = usePermission();
  const isMyPayslipRoute = location.pathname.startsWith('/my-payslips/');
  const canReadAll = !isMyPayslipRoute && (isAdmin || hasPermission('payroll', 'read'));
  // Employees viewing their own slip: view + download only (no edit/update/delete).
  const canEdit =
    !isMyPayslipRoute && (isAdmin || hasPermission('payroll', 'update'));

  const [slip, setSlip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState({ income_tax: '', national_insurance: '', employer_ni: '' });
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  async function loadSlip() {
    try {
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
  }, [id, canReadAll]);

  async function saveDeductions() {
    if (!canEdit) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await api.patch(`/payroll/payslips/${id}`, {
        income_tax: form.income_tax,
        national_insurance: form.national_insurance,
        employer_ni: form.employer_ni,
      });
      setSlip(data?.data ?? data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save deductions.');
    } finally {
      setSaving(false);
    }
  }

  async function downloadPdf() {
    setDownloadingPdf(true);
    setError('');
    try {
      const pdfUrl = canReadAll
        ? `/payroll/payslips/${id}/pdf`
        : `/payroll/mine/${id}/pdf`;
      const name = slip?.payslip_no
        ? `${String(slip.payslip_no).replace(/[^\w.\-]+/g, '_')}.pdf`
        : `payslip_${id}.pdf`;
      await downloadPdfFromApi(pdfUrl, name);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to download PDF.');
    } finally {
      setDownloadingPdf(false);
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
  const addressLines = String(emp.address || slip.address || '')
    .split(/,|\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const hours = Number(slip.total_hours) || 0;
  const hourlyPay = Number(slip.total_hourly_pay || slip.gross_pay) || 0;
  const rate =
    Number(slip.hourly_rate) ||
    (hours > 0 ? Math.round((hourlyPay / hours) * 100) / 100 : 0);
  // Fold Total Additions into Travel Cost (no separate Total Additions row).
  const travelCost =
    Math.round(
      ((Number(slip.travel_cost) || 0) + (Number(slip.total_additions) || 0)) * 100
    ) / 100;
  const totalDeductions =
    Number(slip.income_tax || 0) + Number(slip.national_insurance || 0);

  // Section borders + header bars only — no row grid lines (matches reference pic).
  const sectionBorder = `2px solid ${BLUE}`;
  const th = {
    background: BLUE,
    color: '#fff',
    padding: '6px 8px',
    fontWeight: 700,
    fontSize: 12,
    textAlign: 'center',
    borderRight: `1px solid ${BLUE}`,
  };
  const thLast = { ...th, borderRight: 'none' };
  const td = {
    border: 'none',
    padding: '4px 8px',
    fontSize: 12,
    color: '#000',
    verticalAlign: 'top',
  };
  const idTd = {
    ...td,
    textAlign: 'center',
    fontWeight: 700,
    padding: '8px',
    borderRight: `1px solid ${BLUE}`,
  };

  return (
    <div className="min-h-screen bg-slate-100 py-8 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[920px] flex-wrap items-center justify-between gap-3 px-4 print:hidden">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" /> Print
          </button>
          <button
            onClick={downloadPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {downloadingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {downloadingPdf ? 'Preparing PDF…' : 'Download PDF'}
          </button>
        </div>
      </div>

      {canEdit && (
        <div className="mx-auto mb-4 max-w-[920px] rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-card print:hidden">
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
                  className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:w-36"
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

      {/* ---- Reference payslip: section borders only, no row grid lines ---- */}
      <div
        className="payslip-print-root mx-auto max-w-[920px] bg-white font-sans text-black shadow-card print:max-w-none print:shadow-none"
        style={{
          border: sectionBorder,
          fontFamily: 'Arial, Helvetica, sans-serif',
        }}
      >
        {/* 1. Identity header */}
        <table className="w-full border-collapse" style={{ tableLayout: 'fixed' }}>
          <thead>
            <tr>
              <th style={th}>Employee No.</th>
              <th style={th}>Employee</th>
              <th style={th}>Date.</th>
              <th style={thLast}>National Insurance No.</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: sectionBorder }}>
              <td style={idTd}>{emp.employee_no || slip.employee_no || '—'}</td>
              <td style={idTd}>{fullName}</td>
              <td style={idTd}>{fmtDate(slip.pay_date || slip.period_end)}</td>
              <td style={{ ...idTd, borderRight: 'none' }}>
                {emp.ni_number || slip.ni_number || '—'}
              </td>
            </tr>
          </tbody>
        </table>

        {/* 2. Payments | Deductions — open body, no inner row lines */}
        <div
          className="flex flex-col md:flex-row"
          style={{ borderBottom: sectionBorder, minHeight: 280 }}
        >
          <div
            className="w-full md:w-[58%]"
            style={{ borderRight: sectionBorder }}
          >
            <table className="w-full border-collapse" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: '40%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '24%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: 'left' }}>Payments</th>
                  <th style={th}>Units</th>
                  <th style={th}>Rate</th>
                  <th style={thLast}>Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={td}>Rate 1</td>
                  <td style={{ ...td, textAlign: 'right' }}>{hours ? num(hours) : ''}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{rate ? num(rate) : ''}</td>
                  <td style={{ ...td, textAlign: 'right' }}>{num(hourlyPay)}</td>
                </tr>
                {Number(slip.basic_pay) > 0 && (
                  <tr>
                    <td style={td}>Basic Pay</td>
                    <td style={td} />
                    <td style={td} />
                    <td style={{ ...td, textAlign: 'right' }}>{num(slip.basic_pay)}</td>
                  </tr>
                )}
                <tr>
                  <td style={{ ...td, fontWeight: 700 }}>Total Hourly Pay</td>
                  <td style={td} />
                  <td style={td} />
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{num(hourlyPay)}</td>
                </tr>
                <tr>
                  <td style={{ ...td, fontWeight: 700 }}>Travel Cost</td>
                  <td style={td} />
                  <td style={td} />
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{num(travelCost)}</td>
                </tr>
                <tr>
                  <td style={{ ...td, fontWeight: 700 }}>Total Payments</td>
                  <td style={td} />
                  <td style={td} />
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>
                    {num(slip.total_payments)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="w-full md:w-[42%]">
            <table className="w-full border-collapse" style={{ tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: '60%' }} />
                <col style={{ width: '40%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: 'left' }}>Deductions</th>
                  <th style={thLast}>Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={td}>Income Tax</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>
                    {num(slip.income_tax)}
                  </td>
                </tr>
                <tr>
                  <td style={td}>National Insurance</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>
                    {num(slip.national_insurance)}
                  </td>
                </tr>
                <tr>
                  <td style={{ ...td, fontWeight: 700 }}>Total Deductions</td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>
                    {num(totalDeductions)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 3. Address | Totals This Period | Totals YTD */}
        <div
          className="grid grid-cols-1 md:grid-cols-3"
          style={{ borderBottom: sectionBorder }}
        >
          <div
            style={{
              padding: '10px 12px',
              minHeight: 100,
              borderRight: sectionBorder,
              background: '#fafafa',
            }}
          >
            <p style={{ margin: 0, fontWeight: 700, fontSize: 12 }}>{fullName}</p>
            {addressLines.length ? (
              addressLines.map((line, i) => (
                <p key={i} style={{ margin: '2px 0 0', fontSize: 12 }}>
                  {line}
                </p>
              ))
            ) : (
              <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>No address on file</p>
            )}
          </div>

          <div style={{ borderRight: sectionBorder }}>
            <div style={{ ...th, borderRight: 'none', textAlign: 'center' }}>
              Totals This Period
            </div>
            <div style={{ padding: '6px 10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 12 }}>
                <span>Total Payments</span>
                <span style={{ fontWeight: 700 }}>{num(slip.total_payments)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 12 }}>
                <span>Total Deductions</span>
                <span style={{ fontWeight: 700 }}>{num(totalDeductions)}</span>
              </div>
            </div>
          </div>

          <div>
            <div style={{ ...th, borderRight: 'none', textAlign: 'center' }}>
              Totals Year To Date
            </div>
            <div style={{ padding: '6px 10px' }}>
              {[
                ['Taxable Gross Pay', ytd.taxable_gross],
                ['Income Tax', ytd.income_tax],
                ['Employee NIC', ytd.employee_ni],
                ['Employer NIC', ytd.employer_ni ?? slip.employer_ni],
              ].map(([label, val]) => (
                <div
                  key={label}
                  style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 12 }}
                >
                  <span>{label}</span>
                  <span style={{ fontWeight: 700 }}>{num(val)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Company + Net Pay */}
        <div className="flex flex-col gap-0 md:flex-row md:items-stretch">
          <div className="flex-1" style={{ padding: '12px 14px' }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
              {company.company_name || 'Lets Care All Ltd.'}
            </p>
            <p style={{ margin: '6px 0 0', fontSize: 11, lineHeight: 1.5 }}>
              Tax Code: {emp.tax_code || slip.tax_code || '—'}
              &nbsp;&nbsp; NI table: {emp.ni_table || slip.ni_table || '—'}
              &nbsp;&nbsp; Tax Period:{' '}
              {period.period_no ? `Pd ${period.period_no}` : '—'}
              &nbsp;&nbsp; Payment Method: {emp.payment_method || 'Bank Transfer'}
            </p>
          </div>
          <div
            style={{
              margin: '10px 12px',
              minWidth: 220,
              border: sectionBorder,
              borderRadius: 6,
              padding: '12px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 18,
              fontWeight: 700,
              color: '#000',
              background: '#fff',
              alignSelf: 'center',
            }}
          >
            <span>NET PAY £</span>
            <span>{num(slip.net_pay)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
