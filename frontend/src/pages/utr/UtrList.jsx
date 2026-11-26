import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Download,
  Eye,
  Loader2,
  Plus,
  Printer,
  Trash2,
  FileText,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import PermissionGate from '../../components/PermissionGate';
import api from '../../api/axios';
import { downloadPdfFromApi } from '../../utils/downloadZip';

const money = (n) =>
  `£${Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function UtrList() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const pageSize = 50;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/utr', {
        params: { search: search || undefined, page, pageSize },
      });
      const payload = data?.data ?? data;
      setRows(payload?.rows ?? []);
      setTotal(payload?.total ?? 0);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load UTR advices.');
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  async function downloadPdf(id, adviceNo) {
    setBusyId(id);
    try {
      const name = `${String(adviceNo || `utr_${id}`).replace(/[^\w.\-]+/g, '_')}.pdf`;
      await downloadPdfFromApi(`/utr/${id}/pdf`, name);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to download PDF.');
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id) {
    if (!window.confirm('Delete this Remittance Advice?')) return;
    try {
      await api.delete(`/utr/${id}`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete.');
    }
  }

  const totalPages = useMemo(
    () => Math.max(Math.ceil(total / pageSize), 1),
    [total]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">UTR</h1>
          <p className="text-sm text-slate-500">
            Remittance Advice for selected UTR employees. Amounts auto-calculate (hours × rate +
            travel). Print, download PDF, or save.
          </p>
        </div>
        <PermissionGate module="payroll" action="create">
          <Button onClick={() => navigate('/utr/new')}>
            <Plus className="h-4 w-4" />
            New Remittance Advice
          </Button>
        </PermissionGate>
      </div>

      <div className="max-w-sm">
        <Input
          label="Search"
          placeholder="Advice no, employee, UTR…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50">
            <tr className="text-left font-semibold text-slate-600">
              <th className="px-3 py-3">Advice No</th>
              <th className="px-3 py-3">Employee</th>
              <th className="px-3 py-3">UTR</th>
              <th className="px-3 py-3">Period</th>
              <th className="px-3 py-3">Date</th>
              <th className="px-3 py-3 text-right">Total</th>
              <th className="px-3 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                  No Remittance Advice yet. Enable UTR on Employees, then create one.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-medium text-slate-800">{r.advice_no}</td>
                  <td className="px-3 py-2.5 text-slate-700">{r.employee_name}</td>
                  <td className="px-3 py-2.5 text-slate-600">{r.utr_number || '—'}</td>
                  <td className="px-3 py-2.5 text-slate-600">{r.period_label || '—'}</td>
                  <td className="px-3 py-2.5 text-slate-600">{fmtDate(r.advice_date)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                    {money(r.total_amount)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-0.5">
                      <Link
                        to={`/utr/${r.id}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                        title="View / Print"
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => window.open(`/utr/${r.id}?print=1`, '_blank')}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Print"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadPdf(r.id, r.advice_no)}
                        disabled={busyId === r.id}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                        title="Download PDF"
                      >
                        {busyId === r.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                      </button>
                      <PermissionGate module="payroll" action="delete">
                        <button
                          type="button"
                          onClick={() => remove(r.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </PermissionGate>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-slate-500">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(p - 1, 1))}
          >
            Prev
          </Button>
          <span>
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <FileText className="mr-2 inline h-4 w-4 text-slate-400" />
        Tip: On <strong>Employees</strong>, use the <strong>UTR</strong> column to select who can
        receive Remittance Advice, and set their UTR number / travel rate on Edit.
      </div>
    </div>
  );
}
