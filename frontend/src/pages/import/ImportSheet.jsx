import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  Loader2,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
  X,
  RotateCcw,
} from 'lucide-react';
import clsx from 'clsx';
import Button from '../../components/ui/Button';
import api from '../../api/axios';

const STEPS = ['Upload', 'Select Sheet', 'Map Columns', 'Process'];

const MODULES = [
  { key: 'visits', label: 'Care Visits (Rota)' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'payroll', label: 'Payroll' },
  { key: 'employees', label: 'Employees' },
  { key: 'custom', label: 'Custom' },
];

const SYSTEM_FIELDS = {
  visits: [
    { value: 'employee_name', label: 'Carer Name' },
    { value: 'client_name', label: 'Client Name' },
    { value: 'date', label: 'Visit Date' },
    { value: 'week', label: 'Week' },
    { value: 'start_time', label: 'Start Time' },
    { value: 'end_time', label: 'End Time' },
    { value: 'minutes', label: 'Minutes' },
    { value: 'hours', label: 'Hours' },
  ],
  attendance: [
    { value: 'date', label: 'Date' },
    { value: 'day_of_week', label: 'Day of Week' },
    { value: 'employee_name', label: 'Employee Name' },
    { value: 'status', label: 'Status (P/A/H/SL)' },
  ],
  employees: [
    { value: 'first_name', label: 'First Name' },
    { value: 'last_name', label: 'Last Name' },
    { value: 'email', label: 'Email' },
    { value: 'phone', label: 'Phone' },
    { value: 'ni_number', label: 'NI Number' },
    { value: 'role', label: 'Job Role' },
    { value: 'department', label: 'Department' },
    { value: 'start_date', label: 'Start Date' },
    { value: 'hourly_rate', label: 'Hourly Rate' },
    { value: 'password', label: 'Login Password' },
  ],
  payroll: [
    { value: 'employee_name', label: 'Employee Name' },
    { value: 'total_hours', label: 'Total Hours' },
    { value: 'hourly_rate', label: 'Hourly Rate' },
    { value: 'gross_pay', label: 'Gross Pay' },
    { value: 'net_pay', label: 'Net Pay' },
    { value: 'period_start', label: 'Period Start' },
  ],
  custom: [],
};

const ACCEPT = '.xlsx,.xls,.csv,.docx,.pdf';

// Sentinel values for the mapping dropdown (kept out of the system-field space).
const OPT_ORIGINAL = '__original__';
const OPT_CUSTOM = '__custom__';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

function Stepper({ current, onStepClick }) {
  return (
    <div className="mb-8 flex items-center">
      {STEPS.map((label, idx) => {
        const step = idx + 1;
        const done = step < current;
        const active = step === current;
        const clickable = done && typeof onStepClick === 'function';
        return (
          <div key={label} className="flex flex-1 items-center last:flex-none">
            <button
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onStepClick(step)}
              className={clsx(
                'flex items-center gap-2',
                clickable && 'cursor-pointer hover:opacity-80',
                !clickable && 'cursor-default'
              )}
              title={clickable ? `Go back to ${label}` : undefined}
            >
              <div
                className={clsx(
                  'flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold',
                  done && 'bg-primary text-white',
                  active && 'bg-primary text-white ring-4 ring-primary/20',
                  !done && !active && 'bg-slate-200 text-slate-500'
                )}
              >
                {done ? <CheckCircle2 className="h-5 w-5" /> : step}
              </div>
              <span
                className={clsx(
                  'text-sm font-medium',
                  active ? 'text-slate-800' : 'text-slate-400'
                )}
              >
                {label}
              </span>
            </button>
            {step < STEPS.length && (
              <div
                className={clsx(
                  'mx-3 h-0.5 flex-1',
                  done ? 'bg-primary' : 'bg-slate-200'
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function ImportSheet() {
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');

  // upload
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // import record
  const [importId, setImportId] = useState(null);
  const [importCode, setImportCode] = useState('');

  // sheets / preview
  const [sheets, setSheets] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState(null);
  const [headers, setHeaders] = useState([]);
  const [previewRows, setPreviewRows] = useState([]);
  const [sheetLoading, setSheetLoading] = useState(false);

  // mapping
  const [module, setModule] = useState('visits');
  const [savingMapping, setSavingMapping] = useState(false);
  const { register, handleSubmit, reset, watch, setValue } = useForm();

  // rota assignment: pin every visit row to one carer
  const [carers, setCarers] = useState([]);
  const [assignEmployeeId, setAssignEmployeeId] = useState('');

  // process
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [failedRows, setFailedRows] = useState([]);
  const [showFailed, setShowFailed] = useState(false);

  function apiErr(err, fallback) {
    setError(err.response?.data?.message || fallback);
  }

  // Load carers once we reach the mapping step (for the Rota assignment select).
  useEffect(() => {
    if (step !== 3 || carers.length > 0) return;
    api
      .get('/employees')
      .then(({ data }) => {
        const emp = data?.data ?? data ?? [];
        setCarers(Array.isArray(emp) ? emp : emp.rows ?? []);
      })
      .catch(() => {});
  }, [step, carers.length]);

  // ---------------- STEP 1: upload ----------------
  function pickFile(f) {
    if (!f) return;
    setError('');
    setFile(f);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    pickFile(f);
  }

  async function handleUpload() {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await api.post('/import/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const rec = data?.data ?? data;
      setImportId(rec.id);
      setImportCode(rec.import_id);
      setSheets(rec.sheets || []);

      if ((rec.sheets || []).length === 1) {
        await loadSheet(rec.id, rec.sheets[0]);
        setStep(2);
      } else if ((rec.sheets || []).length === 0) {
        // docx/pdf: derive headers from upload preview if any
        const preview = rec.preview || [];
        setPreviewRows(preview);
        setHeaders(preview.length ? Object.keys(preview[0]) : []);
        setSelectedSheet(null);
        setStep(2);
      } else {
        setStep(2);
      }
    } catch (err) {
      apiErr(err, 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  // ---------------- STEP 2: select sheet ----------------
  async function loadSheet(id, sheetName) {
    setSheetLoading(true);
    setError('');
    try {
      const { data } = await api.post(`/import/${id}/sheet`, {
        sheet_name: sheetName,
      });
      const res = data?.data ?? data;
      setSelectedSheet(sheetName);
      setHeaders(res.headers || []);
      setPreviewRows(res.preview || []);
    } catch (err) {
      apiErr(err, 'Failed to load sheet');
    } finally {
      setSheetLoading(false);
    }
  }

  // ---------------- STEP 3: map columns ----------------
  function changeModule(key) {
    setModule(key);
    reset(); // clear previous selections (fields differ per module)
  }

  function mapAllOriginal() {
    headers.forEach((_, i) => setValue(`col_${i}`, OPT_ORIGINAL));
  }

  function clearAllMapping() {
    headers.forEach((_, i) => setValue(`col_${i}`, ''));
  }

  const onSaveMapping = handleSubmit(async (values) => {
    setSavingMapping(true);
    setError('');
    try {
      const mapping = {};
      headers.forEach((h, i) => {
        const choice = values[`col_${i}`];
        if (!choice) return; // ignore
        let field;
        if (choice === OPT_ORIGINAL) {
          field = h; // map to the sheet's own column name
        } else if (choice === OPT_CUSTOM) {
          field = (values[`custom_${i}`] || '').trim();
        } else {
          field = choice;
        }
        if (field) mapping[h] = field;
      });
      await api.post('/import/map', {
        import_id: importId,
        module,
        mapping,
        // Only meaningful for rota imports; '' clears any prior assignment.
        assign_employee_id: module === 'visits' ? assignEmployeeId : '',
      });
      setStep(4);
    } catch (err) {
      apiErr(err, 'Failed to save mapping');
    } finally {
      setSavingMapping(false);
    }
  });

  // ---------------- STEP 4: process ----------------
  async function startImport() {
    setProcessing(true);
    setError('');
    setResult(null);
    setFailedRows([]);
    try {
      const { data } = await api.post(`/import/process/${importId}`);
      const rec = data?.data ?? data;
      setResult(rec);
      if (rec.failed_rows > 0) {
        const { data: rd } = await api.get(`/import/${importId}/rows`, {
          params: { status: 'failed' },
        });
        setFailedRows((rd?.data ?? rd).rows || []);
      }
    } catch (err) {
      apiErr(err, 'Failed to process import');
    } finally {
      setProcessing(false);
    }
  }

  function resetWizard() {
    setStep(1);
    setError('');
    setFile(null);
    setUploading(false);
    setImportId(null);
    setImportCode('');
    setSheets([]);
    setSelectedSheet(null);
    setHeaders([]);
    setPreviewRows([]);
    setModule('visits');
    setAssignEmployeeId('');
    reset();
    setProcessing(false);
    setResult(null);
    setFailedRows([]);
    setShowFailed(false);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-800">Import Sheets</h1>
        <p className="text-sm text-slate-500">
          Upload a spreadsheet, map its columns, and import the data.
          {importCode ? ` (${importCode})` : ''}
        </p>
      </div>

      <div className="card p-6">
        <Stepper
          current={step}
          onStepClick={processing || result ? undefined : (s) => setStep(s)}
        />

        {error && (
          <div
            className="mb-5 flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm"
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
            }}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => setError('')} aria-label="Dismiss">
              <X size={16} />
            </button>
          </div>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={clsx(
                'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors',
                dragging
                  ? 'border-primary bg-primary/5'
                  : 'border-slate-300 hover:border-primary/60 hover:bg-slate-50'
              )}
            >
              {dragging ? (
                <FileSpreadsheet className="mb-3 h-10 w-10 text-primary" />
              ) : (
                <UploadCloud className="mb-3 h-10 w-10 text-slate-400" />
              )}
              <p className="text-sm font-medium text-slate-700">
                Drag &amp; drop a file here, or{' '}
                <span className="text-primary">click to browse</span>
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Supported: .xlsx, .xls, .csv, .docx, .pdf
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
            </div>

            {file && (
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="h-8 w-8 text-primary" />
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {file.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="text-slate-400 hover:text-red-600"
                  aria-label="Remove file"
                >
                  <X size={18} />
                </button>
              </div>
            )}

            <div className="flex justify-end">
              <Button onClick={handleUpload} disabled={!file} loading={uploading}>
                {uploading ? 'Uploading...' : 'Upload'}
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-5">
            {sheets.length > 1 && (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">
                  Select a sheet
                </p>
                <div className="flex flex-wrap gap-2">
                  {sheets.map((s) => (
                    <button
                      key={s}
                      onClick={() => loadSheet(importId, s)}
                      className={clsx(
                        'rounded-full border px-4 py-1.5 text-sm transition-colors',
                        selectedSheet === s
                          ? 'border-primary bg-primary text-white'
                          : 'border-slate-300 text-slate-600 hover:border-primary/60'
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sheetLoading ? (
              <div className="py-10 text-center text-slate-400">
                <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" />
                Loading preview…
              </div>
            ) : headers.length > 0 ? (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">
                  Preview (first {previewRows.length} rows)
                </p>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className="bg-slate-50">
                      <tr>
                        {headers.map((h, i) => (
                          <th
                            key={i}
                            className="whitespace-nowrap px-3 py-2 text-left font-semibold text-slate-600"
                          >
                            {h || `Column ${i + 1}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.map((row, ri) => (
                        <tr key={ri}>
                          {headers.map((h, ci) => (
                            <td
                              key={ci}
                              className="whitespace-nowrap px-3 py-2 text-slate-600"
                            >
                              {String(row[h] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-slate-400">
                No tabular preview available for this file type.
              </p>
            )}

            <div className="flex justify-between">
              <Button variant="secondary" onClick={() => setStep(1)}>
                <ChevronLeft className="h-4 w-4" />
                Back
              </Button>
              <Button
                onClick={() => setStep(3)}
                disabled={headers.length === 0}
              >
                Use this sheet
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <form onSubmit={onSaveMapping} className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">
                Target module
              </p>
              <div className="flex flex-wrap gap-2">
                {MODULES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => changeModule(m.key)}
                    className={clsx(
                      'rounded-lg border px-4 py-1.5 text-sm transition-colors',
                      module === m.key
                        ? 'border-primary bg-primary text-white'
                        : 'border-slate-300 text-slate-600 hover:border-primary/60'
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {module === 'visits' && (
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Assign this rota to a carer (optional)
                </label>
                <select
                  value={assignEmployeeId}
                  onChange={(e) => setAssignEmployeeId(e.target.value)}
                  className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">Use the carer column in the sheet</option>
                  {carers.map((c) => (
                    <option key={c.employee_id} value={c.employee_id}>
                      {`${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()} ({c.employee_id})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-slate-500">
                  When a carer is selected, every row in this sheet is linked to
                  them and appears on their <strong>My Visits</strong> dashboard —
                  the carer column in the file is ignored.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-400">
                Map each column to a system field, the column's own name, or a
                custom field you type yourself.
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={mapAllOriginal}
                >
                  Use original names
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearAllMapping}
                >
                  Clear all
                </Button>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="grid grid-cols-2 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>File Column</span>
                <span>Maps to</span>
              </div>
              <div className="divide-y divide-slate-100">
                {headers.map((h, i) => {
                  const choice = watch(`col_${i}`);
                  return (
                    <div
                      key={i}
                      className="grid grid-cols-2 items-start gap-3 px-4 py-2.5"
                    >
                      <span className="truncate pt-1.5 text-sm font-medium text-slate-700">
                        {h || `Column ${i + 1}`}
                      </span>
                      <div className="space-y-2">
                        <select
                          defaultValue=""
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                          {...register(`col_${i}`)}
                        >
                          <option value="">Ignore this column</option>
                          {SYSTEM_FIELDS[module].length > 0 && (
                            <optgroup label="System fields">
                              {SYSTEM_FIELDS[module].map((f) => (
                                <option key={f.value} value={f.value}>
                                  {f.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Other">
                            <option value={OPT_ORIGINAL}>
                              Use original column name ({h || `Column ${i + 1}`})
                            </option>
                            <option value={OPT_CUSTOM}>
                              + Add custom field…
                            </option>
                          </optgroup>
                        </select>

                        {choice === OPT_CUSTOM && (
                          <input
                            type="text"
                            placeholder="Custom field name (e.g. client_name)"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                            {...register(`custom_${i}`)}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {module === 'custom' && (
              <p className="text-xs text-slate-400">
                Custom module stores mapped fields as-is (no fixed schema) — ideal
                for original / custom field names.
              </p>
            )}

            <div className="flex justify-between">
              <Button variant="secondary" type="button" onClick={() => setStep(2)}>
                <ChevronLeft className="h-4 w-4" />
                Back
              </Button>
              <Button type="submit" loading={savingMapping}>
                Save Mapping
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        )}

        {/* STEP 4 */}
        {step === 4 && (
          <div className="space-y-5">
            {!result && !processing && (
              <>
                <div className="py-8 text-center">
                  <p className="mb-4 text-sm text-slate-500">
                    Ready to import. This will write the mapped rows into the{' '}
                    <span className="font-medium text-slate-700">{module}</span>{' '}
                    module.
                  </p>
                  <Button onClick={startImport} size="lg">
                    Start Import
                  </Button>
                </div>
                <div className="flex justify-start">
                  <Button variant="secondary" onClick={() => setStep(3)}>
                    <ChevronLeft className="h-4 w-4" />
                    Back to mapping
                  </Button>
                </div>
              </>
            )}

            {processing && (
              <div className="py-12 text-center text-slate-500">
                <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-primary" />
                <p className="text-sm font-medium">Importing rows...</p>
              </div>
            )}

            {result && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                    <div className="flex items-center gap-2 text-green-700">
                      <CheckCircle2 className="h-5 w-5" />
                      <span className="text-sm font-medium">Imported</span>
                    </div>
                    <p className="mt-1 text-2xl font-semibold text-green-700">
                      {result.imported_rows ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                    <div className="flex items-center gap-2 text-red-700">
                      <XCircle className="h-5 w-5" />
                      <span className="text-sm font-medium">Failed</span>
                    </div>
                    <p className="mt-1 text-2xl font-semibold text-red-700">
                      {result.failed_rows ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-sm font-medium text-slate-600">
                      Total processed
                    </div>
                    <p className="mt-1 text-2xl font-semibold text-slate-700">
                      {result.total_rows ?? 0}
                    </p>
                  </div>
                </div>

                {result.employees_created > 0 && (
                  <p className="text-sm text-slate-500">
                    <span className="font-medium text-slate-700">
                      {result.employees_created}
                    </span>{' '}
                    new employee{result.employees_created === 1 ? '' : 's'} were
                    auto-created and linked from this file.
                  </p>
                )}

                {result.failed_rows > 0 && (
                  <div className="rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShowFailed((v) => !v)}
                      className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-slate-700"
                    >
                      <span>View {result.failed_rows} failed rows</span>
                      <ChevronRight
                        className={clsx(
                          'h-4 w-4 transition-transform',
                          showFailed && 'rotate-90'
                        )}
                      />
                    </button>
                    {showFailed && (
                      <div className="overflow-x-auto border-t border-slate-100">
                        <table className="min-w-full divide-y divide-slate-100 text-sm">
                          <thead className="bg-slate-50">
                            <tr>
                              <th className="px-3 py-2 text-left font-semibold text-slate-600">
                                Row #
                              </th>
                              <th className="px-3 py-2 text-left font-semibold text-slate-600">
                                Raw data
                              </th>
                              <th className="px-3 py-2 text-left font-semibold text-slate-600">
                                Error
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {failedRows.map((r) => (
                              <tr key={r.id}>
                                <td className="px-3 py-2 text-slate-600">
                                  {r.row_number}
                                </td>
                                <td className="max-w-xs truncate px-3 py-2 text-slate-500">
                                  {JSON.stringify(r.raw_data)}
                                </td>
                                <td className="px-3 py-2 text-red-600">
                                  {r.error_message}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button variant="secondary" onClick={resetWizard}>
                    <RotateCcw className="h-4 w-4" />
                    Import Another File
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
