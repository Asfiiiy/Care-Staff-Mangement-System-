import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Eye, Loader2, Wallet } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import api from '../../api/axios';
import { downloadPdfFromApi } from '../../utils/downloadZip';
import { useAuthStore } from '../../store/authStore';

const money = (n) =>
  `£${Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

const SLIP_VARIANT = { draft: 'default', approved: 'info', paid: 'success' };

export default function MyPayslips() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [rows, setRows] = useState([]);
  const [linked, setLinked] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/payroll/mine');
        const payload = data?.data ?? data ?? {};
        setRows(payload.rows ?? []);
        setLinked(payload.linked !== false);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load your payslips.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function downloadSlip(id, payslipNo) {
    setDownloadingId(id);
    setError('');
    try {
      const name = payslipNo
        ? `${String(payslipNo).replace(/[^\w.\-]+/g, '_')}.pdf`
        : `payslip_${id}.pdf`;
      await downloadPdfFromApi(`/payroll/mine/${id}/pdf`, name);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to download PDF.');
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Payroll</h1>
        <p className="text-sm text-slate-500">
          {user?.name ? `${user.name} · ` : ''}
          Your payslips prepared by admin. View or download only — you cannot edit or delete them.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      {!linked ? (
        <div className="card p-10 text-center text-sm text-slate-400">
          Your login isn&apos;t linked to a carer record yet, so there are no payslips to show.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50">
              <tr className="text-left font-semibold text-slate-600">
                <th className="px-4 py-3">Payslip</th>
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3 text-right">Hours</th>
                <th className="px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Net Pay</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    <Wallet className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                    No payslips yet. They will appear here after admin generates payroll.
                  </td>
                </tr>
              ) : (
                rows.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-500">{s.payslip_no}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {s.period_name || `${fmtDate(s.period_start)} – ${fmtDate(s.period_end)}`}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {Number(s.total_hours).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">{money(s.gross_pay)}</td>
                    <td className="px-4 py-3 text-right font-medium text-slate-700">
                      {money(s.net_pay)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={SLIP_VARIANT[s.status] || 'default'}>{s.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/my-payslips/${s.id}`)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={downloadingId === s.id}
                          onClick={() => downloadSlip(s.id, s.payslip_no)}
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
