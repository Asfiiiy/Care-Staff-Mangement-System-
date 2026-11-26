import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Plus, Trash2, FileText, Calendar, Download } from 'lucide-react';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import PermissionGate from '../../components/PermissionGate';
import api from '../../api/axios';
import { downloadZipFromApi } from '../../utils/downloadZip';
import { sortByName } from '../../utils/sortByName';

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

const STATUS_VARIANT = { open: 'warning', processed: 'info', paid: 'success' };
const SLIP_VARIANT = { draft: 'default', approved: 'info', paid: 'success' };

export default function PayrollList() {
  const navigate = useNavigate();
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState(null);
  const [payslips, setPayslips] = useState([]);
  const [slipsLoading, setSlipsLoading] = useState(false);
  const [selectedSlipIds, setSelectedSlipIds] = useState(new Set());
  const [downloadingZip, setDownloadingZip] = useState(false);

  // Generate form — from Payroll Period import only
  const [genOpen, setGenOpen] = useState(false);
  const [form, setForm] = useState({
    import_id: '',
    employee_id: '',
    name: '',
    start_date: '',
    end_date: '',
  });
  const [generating, setGenerating] = useState(false);
  const [carers, setCarers] = useState([]);
  const [payrollImports, setPayrollImports] = useState([]);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  /** { type: 'slips', ids: number[], label: string } | null */
  const [deleteSlipsTarget, setDeleteSlipsTarget] = useState(null);

  async function loadPeriods() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/payroll/periods');
      setPeriods(data?.data ?? data ?? []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load pay periods.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPeriods();
    api
      .get('/employees')
      .then(({ data }) => {
        const emp = data?.data ?? data ?? [];
        setCarers(sortByName(Array.isArray(emp) ? emp : emp.rows ?? []));
      })
      .catch(() => {});
    api
      .get('/payroll-period/imports')
      .then(({ data }) => {
        setPayrollImports(data?.data ?? data ?? []);
      })
      .catch(() => {});
  }, []);

  async function openPeriod(period) {
    setSelected(period);
    setSelectedSlipIds(new Set());
    setSlipsLoading(true);
    try {
      const { data } = await api.get('/payroll/payslips', {
        params: { periodId: period.id },
      });
      setPayslips(data?.data ?? data ?? []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load payslips.');
    } finally {
      setSlipsLoading(false);
    }
  }

  function toggleSlip(id) {
    setSelectedSlipIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllSlips() {
    if (payslips.length && payslips.every((s) => selectedSlipIds.has(s.id))) {
      setSelectedSlipIds(new Set());
    } else {
      setSelectedSlipIds(new Set(payslips.map((s) => s.id)));
    }
  }

  async function downloadSelectedSlips() {
    if (!selectedSlipIds.size) {
      setError('Select at least one payslip to download.');
      return;
    }
    setDownloadingZip(true);
    setError('');
    try {
      await downloadZipFromApi(
        '/payroll/payslips/download-zip',
        { ids: [...selectedSlipIds] },
        `payslips_pdf_${new Date().toISOString().slice(0, 10)}.zip`
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download payslips ZIP.');
    } finally {
      setDownloadingZip(false);
    }
  }

  async function handleGenerate(e) {
    e.preventDefault();
    if (!form.import_id) {
      setError('Select a Payroll Period import.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const payload = {
        import_id: Number(form.import_id),
        employee_id: form.employee_id || undefined,
        name: form.name || undefined,
        start_date: form.start_date || undefined,
        end_date: form.end_date || undefined,
      };
      const { data } = await api.post('/payroll/generate', payload);
      setGenOpen(false);
      setForm({ import_id: '', employee_id: '', name: '', start_date: '', end_date: '' });
      await loadPeriods();
      const period = data?.data?.period;
      if (period) openPeriod(period);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate payroll.');
    } finally {
      setGenerating(false);
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      await api.delete(`/payroll/periods/${deleteTarget.id}`);
      setDeleteTarget(null);
      if (selected?.id === deleteTarget.id) {
        setSelected(null);
        setPayslips([]);
        setSelectedSlipIds(new Set());
      }
      loadPeriods();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete pay period.');
    } finally {
      setDeleting(false);
    }
  }

  async function confirmDeleteSlips() {
    if (!deleteSlipsTarget?.ids?.length) return;
    setDeleting(true);
    setError('');
    try {
      const ids = deleteSlipsTarget.ids;
      if (ids.length === 1) {
        await api.delete(`/payroll/payslips/${ids[0]}`);
      } else {
        await api.post('/payroll/payslips/bulk-delete', { ids });
      }
      setDeleteSlipsTarget(null);
      setSelectedSlipIds(new Set());
      if (selected) await openPeriod(selected);
      await loadPeriods();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete payslip(s).');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Payroll</h1>
          <p className="text-sm text-slate-500">
            Generate payslips from imported <strong>Payroll Period</strong> sheet data.
          </p>
        </div>
        <PermissionGate module="payroll" action="create">
          <Button onClick={() => setGenOpen(true)}>
            <Plus className="h-4 w-4" />
            Generate payroll
          </Button>
        </PermissionGate>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}

      {/* Pay periods */}
      <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white shadow-card">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50">
            <tr className="text-left font-semibold text-slate-600">
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3">Dates</th>
              <th className="px-4 py-3 text-right">Payslips</th>
              <th className="px-4 py-3 text-right">Hours</th>
              <th className="px-4 py-3 text-right">Total Net</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : periods.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  No pay periods yet. Generate payroll to create one.
                </td>
              </tr>
            ) : (
              periods.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => openPeriod(p)}
                  className={`cursor-pointer hover:bg-slate-50 ${
                    selected?.id === p.id ? 'bg-primary/5' : ''
                  }`}
                >
                  <td className="px-4 py-3 font-medium text-slate-700">{p.name}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {fmtDate(p.start_date)} – {fmtDate(p.end_date)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">{p.payslip_count}</td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {Number(p.total_hours).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-700">
                    {money(p.total_net)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[p.status] || 'default'}>{p.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <PermissionGate module="payroll" action="delete">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(p);
                        }}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete period"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </PermissionGate>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Payslips for selected period */}
      {selected && (
        <div className="rounded-xl border border-slate-100 bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              <h2 className="font-semibold text-slate-700">Payslips · {selected.name}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PermissionGate module="payroll" action="delete">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!selectedSlipIds.size || deleting}
                  onClick={() =>
                    setDeleteSlipsTarget({
                      ids: [...selectedSlipIds],
                      label: `${selectedSlipIds.size} selected payslip${
                        selectedSlipIds.size === 1 ? '' : 's'
                      }`,
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                  Delete selected ({selectedSlipIds.size})
                </Button>
              </PermissionGate>
              <Button
                variant="secondary"
                size="sm"
                disabled={!selectedSlipIds.size || downloadingZip}
                loading={downloadingZip}
                onClick={downloadSelectedSlips}
              >
                <Download className="h-4 w-4" />
                Download PDFs ({selectedSlipIds.size})
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left font-semibold text-slate-600">
                  <th className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={
                        payslips.length > 0 &&
                        payslips.every((s) => selectedSlipIds.has(s.id))
                      }
                      onChange={toggleAllSlips}
                      aria-label="Select all payslips"
                    />
                  </th>
                  <th className="px-4 py-3">Payslip</th>
                  <th className="px-4 py-3">Carer</th>
                  <th className="px-4 py-3 text-right">Hours</th>
                  <th className="px-4 py-3 text-right">Gross</th>
                  <th className="px-4 py-3 text-right">Travel</th>
                  <th className="px-4 py-3 text-right">Net</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {slipsLoading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </td>
                  </tr>
                ) : payslips.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      No payslips for this period.
                    </td>
                  </tr>
                ) : (
                  payslips.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedSlipIds.has(s.id)}
                          onChange={() => toggleSlip(s.id)}
                          aria-label={`Select ${s.payslip_no}`}
                        />
                      </td>
                      <td className="px-4 py-3 text-slate-500">{s.payslip_no}</td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {s.employee_name}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {Number(s.total_hours).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {money(s.gross_pay)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {money(s.travel_cost)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        {money(s.net_pay)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={SLIP_VARIANT[s.status] || 'default'}>
                          {s.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/payslips/${s.id}`)}
                            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-primary hover:bg-primary/5"
                          >
                            <FileText className="h-4 w-4" /> View
                          </button>
                          <PermissionGate module="payroll" action="delete">
                            <button
                              type="button"
                              title="Delete payslip"
                              onClick={() =>
                                setDeleteSlipsTarget({
                                  ids: [s.id],
                                  label: s.payslip_no || `payslip #${s.id}`,
                                })
                              }
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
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
        </div>
      )}

      {/* Generate modal */}
      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title="Generate payroll"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenOpen(false)}>
              Cancel
            </Button>
            <Button loading={generating} onClick={handleGenerate}>
              Generate
            </Button>
          </>
        }
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Payroll Period import <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={form.import_id}
              onChange={(e) => {
                const id = e.target.value;
                const imp = payrollImports.find((x) => String(x.id) === String(id));
                setForm((f) => ({
                  ...f,
                  import_id: id,
                  start_date: imp?.period_start
                    ? String(imp.period_start).slice(0, 10)
                    : f.start_date,
                  end_date: imp?.period_end ? String(imp.period_end).slice(0, 10) : f.end_date,
                }));
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">Select import…</option>
              {payrollImports.map((imp) => (
                <option key={imp.id} value={imp.id}>
                  #{imp.id} · {imp.original_filename} · {imp.row_count} rows
                  {imp.total_hours != null
                    ? ` · ${Number(imp.total_hours).toFixed(2)} hrs`
                    : ''}
                </option>
              ))}
            </select>
            {!payrollImports.length && (
              <p className="mt-1 text-xs text-amber-700">
                No Payroll Period imports yet. Upload via Import Sheets → Payroll Period.
              </p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Employee (optional)
            </label>
            <select
              value={form.employee_id}
              onChange={(e) => setForm((f) => ({ ...f, employee_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="">All employees in import</option>
              {carers.map((c) => (
                <option key={c.employee_id} value={c.employee_id}>
                  {`${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()} ({c.employee_id})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Period start
              </label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Period end</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Period name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Optional — defaults from file name"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <p className="text-xs text-slate-500">
            Uses figures from the <strong>Payroll Period</strong> tab only (Total Hours, pay,
            tax, NIC, pensions, Net Pay). Does not use Care Staff Rota.
          </p>
        </form>
      </Modal>

      {/* Delete confirm */}
      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete pay period"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Delete{' '}
          <span className="font-medium text-slate-800">{deleteTarget?.name}</span> and its
          payslips? This cannot be undone.
        </p>
      </Modal>

      {/* Delete payslip(s) confirm */}
      <Modal
        open={!!deleteSlipsTarget}
        onClose={() => !deleting && setDeleteSlipsTarget(null)}
        title={
          deleteSlipsTarget?.ids?.length === 1 ? 'Delete payslip' : 'Delete payslips'
        }
        footer={
          <>
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => setDeleteSlipsTarget(null)}
            >
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDeleteSlips}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Delete{' '}
          <span className="font-medium text-slate-800">{deleteSlipsTarget?.label}</span>?
          This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
