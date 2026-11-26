import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, Loader2, Printer } from 'lucide-react';
import Button from '../../components/ui/Button';
import api from '../../api/axios';
import { downloadPdfFromApi } from '../../utils/downloadZip';
import logoUrl from '../../assets/invoice-logo.png';

const TITLE_GREEN = '#00B050';
const HEADER_BLUE = '#4472C4';
const ROW_BG = '#D9E1F2';
const CARE_GREEN = '#00B050';
const LETS_ALL_BLUE = '#0070C0';

function money(n) {
  return `£${Number(n || 0).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function hoursFmt(n) {
  return Number(n || 0).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export default function UtrView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [advice, setAdvice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/utr/${id}`);
        setAdvice(data?.data ?? data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load Remittance Advice.');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    if (advice && searchParams.get('print') === '1') {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [advice, searchParams]);

  async function downloadPdf() {
    setDownloading(true);
    try {
      const name = `${String(advice?.advice_no || `utr_${id}`).replace(/[^\w.\-]+/g, '_')}.pdf`;
      await downloadPdfFromApi(`/utr/${id}/pdf`, name);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to download PDF.');
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }
  if (error && !advice) {
    return <div className="p-10 text-center text-red-600">{error}</div>;
  }
  if (!advice) return null;

  const lines = advice.lines || [];
  const travelLabel = `Travel Cost @ ${Number(advice.travel_rate || 0).toFixed(2)}/Hour`;
  const periodText =
    advice.period_label ||
    (advice.period_start && advice.period_end
      ? `${fmtDate(advice.period_start)} TO ${fmtDate(advice.period_end)}`
      : '');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={() => navigate('/utr')}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" /> Back to UTR
        </button>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
          <Button onClick={downloadPdf} loading={downloading}>
            <Download className="h-4 w-4" /> Download PDF
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700 print:hidden">
          {error}
        </div>
      )}

      <div className="mx-auto max-w-[820px] bg-white p-6 shadow-card print:max-w-none print:p-0 print:shadow-none">
        <div className="flex items-start justify-between gap-4">
          <img src={logoUrl} alt="Lets Care All" className="h-20 w-20 object-contain" />
          <div className="text-right text-xs leading-snug text-black">
            <div className="text-sm font-bold">
              <span style={{ color: LETS_ALL_BLUE }}>Lets</span>{' '}
              <span style={{ color: CARE_GREEN }}>Care</span>{' '}
              <span style={{ color: LETS_ALL_BLUE }}>All</span>
            </div>
            Fairlawn First Floor Office
            <br />
            High Street Southall
            <br />
            UB1 3HB United Kingdom
            <br />
            info@letscareall.org.uk
            <br />
            www.letscareall.org.uk
          </div>
        </div>

        <h1
          className="mt-5 text-center text-3xl font-extrabold"
          style={{ color: TITLE_GREEN }}
        >
          Remittance Advice
        </h1>
        {periodText && (
          <p className="mt-1 text-center text-sm font-bold" style={{ color: TITLE_GREEN }}>
            {periodText}
          </p>
        )}
        <p className="mt-1 text-right text-sm">Date: {fmtDate(advice.advice_date)}</p>

        <div className="mt-4 flex border-2 border-black">
          <div
            className="flex min-w-[52px] items-center justify-center px-3 py-2 text-sm font-bold text-white"
            style={{ background: HEADER_BLUE }}
          >
            To
          </div>
          <div className="flex flex-1 items-center px-3 py-2 text-sm font-bold">
            {advice.employee_name}
          </div>
          <div
            className="flex min-w-[52px] items-center justify-center border-l-2 border-black px-3 py-2 text-sm font-bold text-white"
            style={{ background: HEADER_BLUE }}
          >
            UTR
          </div>
          <div className="flex min-w-[8rem] items-center px-3 py-2 text-sm font-bold">
            {advice.utr_number || '—'}
          </div>
        </div>

        <table className="mt-4 w-full border-collapse text-sm">
          <thead>
            <tr style={{ background: HEADER_BLUE, color: '#fff' }}>
              <th className="border px-2 py-2 text-center" style={{ borderColor: HEADER_BLUE }}>
                S. No
              </th>
              <th className="border px-2 py-2 text-left" style={{ borderColor: HEADER_BLUE }}>
                Client Number
              </th>
              <th className="border px-2 py-2 text-left" style={{ borderColor: HEADER_BLUE }}>
                Address (Post Code)
              </th>
              <th className="border px-2 py-2 text-right" style={{ borderColor: HEADER_BLUE }}>
                No of Hours Worked
              </th>
              <th className="border px-2 py-2 text-right" style={{ borderColor: HEADER_BLUE }}>
                Our Rate
              </th>
              <th className="border px-2 py-2 text-right" style={{ borderColor: HEADER_BLUE }}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.id || i} style={{ background: ROW_BG }}>
                <td className="border border-slate-400 px-2 py-1.5 text-center">{i + 1}</td>
                <td className="border border-slate-400 px-2 py-1.5">{l.client_number}</td>
                <td className="border border-slate-400 px-2 py-1.5">{l.address_postcode}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right">
                  {hoursFmt(l.hours)}
                </td>
                <td className="border border-slate-400 px-2 py-1.5 text-right">{money(l.rate)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right">
                  {money(l.amount)}
                </td>
              </tr>
            ))}
            <tr style={{ background: ROW_BG }}>
              <td className="border border-slate-400 px-2 py-1.5 font-bold" colSpan={3}>
                {travelLabel}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-right">
                {hoursFmt(advice.travel_hours)}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-right">
                {money(advice.travel_rate)}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-right">
                {money(advice.travel_amount)}
              </td>
            </tr>
            <tr style={{ background: HEADER_BLUE, color: '#fff' }}>
              <td
                className="border px-2 py-2 text-center font-bold"
                colSpan={5}
                style={{ borderColor: HEADER_BLUE }}
              >
                Total
              </td>
              <td
                className="border px-2 py-2 text-right font-bold"
                style={{ borderColor: HEADER_BLUE }}
              >
                {money(advice.total_amount)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mt-6 text-sm font-bold">Note:</div>
        <div className="mt-1 min-h-[2.5rem] whitespace-pre-wrap text-sm text-slate-700">
          {advice.note || ''}
        </div>

        <p className="mt-4 text-xs text-slate-400 print:hidden">
          Saved as <Link to={`/utr/${advice.id}`} className="text-primary">{advice.advice_no}</Link>
        </p>
      </div>
    </div>
  );
}
