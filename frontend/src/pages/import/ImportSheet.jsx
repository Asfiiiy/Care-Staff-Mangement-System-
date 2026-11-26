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
  { key: 'visits', label: 'Care Staff Rota' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'payroll_period', label: 'Payroll Period' },
  { key: 'employees', label: 'Employees' },
  { key: 'clients', label: 'Clients' },
  { key: 'private_clients', label: 'Private Clients' },
  { key: 'private_visits', label: 'PC Invoice Data' },
  { key: 'custom', label: 'Custom' },
];

const SYSTEM_FIELDS = {
  visits: [
    { value: 'employee_id', label: 'Employee ID' },
    { value: 'carer_first_name', label: 'Carer First Name' },
    { value: 'carer_last_name', label: 'Carer Second Name' },
    { value: 'client_first_name', label: 'Client First Name' },
    { value: 'client_last_name', label: 'Client Second Name' },
    { value: 'address', label: 'Address' },
    { value: 'postal_code', label: 'Postal Code' },
    { value: 'date', label: 'Date' },
    { value: 'period', label: 'Period' },
    { value: 'start_time', label: 'Start' },
    { value: 'end_time', label: 'End' },
    { value: 'minutes', label: 'Minutes' },
    { value: 'hours', label: 'Call Time/HR' },
  ],
  attendance: [
    { value: 'date', label: 'Date' },
    { value: 'day_of_week', label: 'Day of Week' },
    { value: 'employee_name', label: 'Employee Name' },
    { value: 'status', label: 'Status (P/A/H/SL)' },
  ],
  employees: [
    { value: 'employee_id', label: 'Employee ID' },
    { value: 'employee_no', label: 'Employee no' },
    { value: 'carer_forename', label: 'Carer Forename' },
    { value: 'carer_surname', label: 'Carer Surname' },
    { value: 'employee', label: 'Employee' },
    { value: 'ni_number', label: 'National Insurance No.' },
    { value: 'address', label: 'Address' },
    { value: 'ni_table', label: 'NI table' },
    { value: 'user_name', label: 'User Name' },
    { value: 'password', label: 'Password' },
    { value: 'hourly_rate', label: 'Hourly Rate' },
    { value: 'role', label: 'Job role' },
  ],
  clients: [
    { value: 'client_id', label: 'Client ID' },
    { value: 'client_first_name', label: 'Client First Name' },
    { value: 'client_last_name', label: 'Client Second Name' },
    { value: 'client_short_name', label: 'Client Short Name' },
    { value: 'our_ref', label: 'Our Ref' },
    { value: 'type_of_care', label: 'Type of Care' },
    { value: 'our_rate', label: 'Our Rate' },
    { value: 'bill_to', label: 'Bill To' },
    { value: 'email', label: 'Email' },
    { value: 'email_2', label: 'Email 2' },
  ],
  private_clients: [
    { value: 'client_first_name', label: 'Client First Name' },
    { value: 'client_last_name', label: 'Client Second Name' },
    { value: 'client_short_name', label: 'Client Short Name' },
    { value: 'our_ref', label: 'Our Ref' },
    { value: 'address', label: 'Address' },
    { value: 'invoice_no', label: 'Invoice No' },
    { value: 'type_of_care', label: 'Type of Care' },
    { value: 'our_rate', label: 'Our Rate' },
    { value: 'bill_to', label: 'Bill To' },
    { value: 'email', label: 'Email' },
    { value: 'email_2', label: 'Email 2' },
    { value: 'email_3', label: 'Email 3' },
  ],
  private_visits: [
    { value: 'client_id', label: 'Client ID' },
    { value: 'carer_forename', label: 'Carer forename' },
    { value: 'carer_surname', label: 'Carer surname' },
    { value: 'client_forename', label: 'Client forename' },
    { value: 'client_surname', label: 'Client surname' },
    { value: 'date', label: 'Date' },
    { value: 'planned_start_time', label: 'Planned start time' },
    { value: 'planned_end_time', label: 'Planned end time' },
    { value: 'actual_start_time', label: 'Actual start time' },
    { value: 'actual_end_time', label: 'Actual end time' },
    { value: 'minutes', label: 'Minutes' },
    { value: 'hour', label: 'Hour' },
    { value: 'confirmed', label: 'Confirmed' },
    { value: 'cancelled', label: 'Cancelled' },
  ],
  payroll_period: [
    { value: 'employee_id', label: 'Employee ID' },
    { value: 'employee', label: 'Employee' },
    { value: 'tax_code', label: 'Tax Code' },
    { value: 'total_payments', label: 'Total Payments' },
    { value: 'basic_pay', label: 'Basic Pay' },
    { value: 'total_hourly_pay', label: 'Total Hourly Pay' },
    { value: 'total_hours', label: 'Total Hours' },
    { value: 'total_additions', label: 'Total Additions' },
    { value: 'total_employee_pension', label: 'Total Employee Pension' },
    { value: 'employee_nic', label: 'Employee NIC' },
    { value: 'tax_deducted', label: 'Tax Deducted' },
    { value: 'net_pay', label: 'Net Pay' },
    { value: 'employer_nic', label: 'Employer NIC' },
    { value: 'total_employer_pension', label: 'Total Employer Pension' },
    { value: 'pay_date', label: 'Date' },
    { value: 'week', label: 'Week' },
    // Optional / older sheets
    { value: 'employee_no', label: 'Employee no' },
    { value: 'ni_number', label: 'National Insurance No.' },
    { value: 'ni_table', label: 'NI Table' },
    { value: 'address', label: 'Address' },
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
    <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center">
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
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                  done && 'bg-primary text-white',
                  active && 'bg-primary text-white ring-4 ring-primary/20',
                  !done && !active && 'bg-slate-200 text-slate-500'
                )}
              >
                {done ? <CheckCircle2 className="h-5 w-5" /> : step}
              </div>
              <span
                className={clsx(
                  'hidden text-sm font-medium sm:inline',
                  active ? 'text-slate-800' : 'text-slate-400'
                )}
              >
                {label}
              </span>
            </button>
            {step < STEPS.length && (
              <div
                className={clsx(
                  'mx-3 hidden h-0.5 flex-1 sm:block',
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
  const [rotaPeriods, setRotaPeriods] = useState([]);
  const [rotaPeriodId, setRotaPeriodId] = useState('');
  const { register, handleSubmit, reset, watch, setValue } = useForm();

  // Auto-match sheet headers to system fields (handles trailing spaces in headers).
  useEffect(() => {
    if (step !== 3 || !headers.length) return;
    const fields = SYSTEM_FIELDS[module] || [];
    const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
    headers.forEach((h, i) => {
      const nh = norm(h);
      const match = fields.find(
        (f) => norm(f.label) === nh || norm(f.value.replace(/_/g, ' ')) === nh
      );
      if (match) setValue(`col_${i}`, match.value);
    });
  }, [step, headers, module, setValue]);

  // process
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [failedRows, setFailedRows] = useState([]);
  const [showFailed, setShowFailed] = useState(false);

  function apiErr(err, fallback) {
    setError(err.response?.data?.message || fallback);
  }

  // Load rota period calendar for visits imports.
  useEffect(() => {
    if (step !== 3 || module !== 'visits') return;
    api
      .get('/rota-periods')
      .then(({ data }) => {
        const list = data?.data ?? data ?? [];
        setRotaPeriods(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
    api
      .get('/rota-periods/current')
      .then(({ data }) => {
        const cur = data?.data ?? data;
        if (cur?.id && !rotaPeriodId) setRotaPeriodId(String(cur.id));
      })
      .catch(() => {});
  }, [step, module, rotaPeriodId]);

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
      const { data } = await api.post('/import/upload', form);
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
    if (key === 'private_visits' && headers.length) {
      autoMapPrivateVisits(headers);
    }
    if (key === 'payroll_period' && headers.length) {
      autoMapPayrollPeriod(headers);
    }
    if (key === 'employees' && headers.length) {
      autoMapEmployees(headers);
    }
  }

  function normHeader(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Exact header → system field for P C Rota sheets. */
  function autoMapPrivateVisits(hdrs) {
    const exact = {
      'client id': 'client_id',
      'carer forename': 'carer_forename',
      'carer surname': 'carer_surname',
      'client forename': 'client_forename',
      'client surname': 'client_surname',
      date: 'date',
      'planned start time': 'planned_start_time',
      'planned end time': 'planned_end_time',
      'actual start time': 'actual_start_time',
      'actual end time': 'actual_end_time',
      minutes: 'minutes',
      hour: 'hour',
      hours: 'hour',
      confirmed: 'confirmed',
      cancelled: 'cancelled',
      canceled: 'cancelled',
    };
    hdrs.forEach((h, i) => {
      const field = exact[normHeader(h)];
      setValue(`col_${i}`, field || OPT_ORIGINAL);
    });
  }

  /** Exact header → system field for Payroll Period sheets. */
  function autoMapPayrollPeriod(hdrs) {
    const exact = {
      'employee id': 'employee_id',
      employee: 'employee',
      'employee name': 'employee',
      'employee no': 'employee_no',
      'employee no.': 'employee_no',
      date: 'pay_date',
      'pay date': 'pay_date',
      'tax code': 'tax_code',
      'national insurance no.': 'ni_number',
      'national insurance no': 'ni_number',
      'national insurance number': 'ni_number',
      'ni table': 'ni_table',
      address: 'address',
      'total payments': 'total_payments',
      'basic pay': 'basic_pay',
      'total hourly pay': 'total_hourly_pay',
      'total hours': 'total_hours',
      'total additions': 'total_additions',
      'total employee pension': 'total_employee_pension',
      'employee nic': 'employee_nic',
      'tax deducted': 'tax_deducted',
      'net pay': 'net_pay',
      'employer nic': 'employer_nic',
      'total employer pension': 'total_employer_pension',
      week: 'week',
      'week no': 'week',
      'week no.': 'week',
      'week number': 'week',
    };
    let employeeNicSeen = false;
    hdrs.forEach((h, i) => {
      const nh = normHeader(h);
      let field = exact[nh];
      // Some sheets label Employer NIC as a second "Employee NIC" column
      if (nh === 'employee nic') {
        if (employeeNicSeen) field = 'employer_nic';
        employeeNicSeen = true;
      }
      setValue(`col_${i}`, field || OPT_ORIGINAL);
    });
  }

  /** Exact header → system field for Employees sheets. */
  function autoMapEmployees(hdrs) {
    const exact = {
      'employee id': 'employee_id',
      'employee no': 'employee_no',
      'employee no.': 'employee_no',
      'carer forename': 'carer_forename',
      'carer surname': 'carer_surname',
      employee: 'employee',
      'employee name': 'employee',
      'national insurance no.': 'ni_number',
      'national insurance no': 'ni_number',
      'national insurance number': 'ni_number',
      'ni number': 'ni_number',
      address: 'address',
      'ni table': 'ni_table',
      'user name': 'user_name',
      username: 'user_name',
      password: 'password',
      'hourly rate': 'hourly_rate',
      'job role': 'role',
      role: 'role',
      'first name': 'carer_forename',
      'last name': 'carer_surname',
      forename: 'carer_forename',
      surname: 'carer_surname',
    };
    hdrs.forEach((h, i) => {
      const field = exact[normHeader(h)];
      setValue(`col_${i}`, field || OPT_ORIGINAL);
    });
  }

  function mapAllOriginal() {
    headers.forEach((_, i) => setValue(`col_${i}`, OPT_ORIGINAL));
  }

  function clearAllMapping() {
    headers.forEach((_, i) => setValue(`col_${i}`, ''));
  }

  // When entering map step with known modules already selected, auto-map headers.
  useEffect(() => {
    if (step === 3 && module === 'private_visits' && headers.length) {
      autoMapPrivateVisits(headers);
    }
    if (step === 3 && module === 'payroll_period' && headers.length) {
      autoMapPayrollPeriod(headers);
    }
    if (step === 3 && module === 'employees' && headers.length) {
      autoMapEmployees(headers);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, module, headers]);

  const onSaveMapping = handleSubmit(async (values) => {
    if (module === 'visits' && !rotaPeriodId) {
      setError('Select which rota period this sheet belongs to.');
      return;
    }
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
        rota_period_id: module === 'visits' ? Number(rotaPeriodId) : undefined,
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
    setRotaPeriodId('');
    reset();
    setProcessing(false);
    setResult(null);
    setFailedRows([]);
    setShowFailed(false);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Import Sheets</h1>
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

            {module === 'private_visits' && (
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-sm text-slate-600">
                Imports into <strong>PC Invoice Data</strong> only (linked to Private Clients). Sheet Client
                ID matches private client ID, Invoice No, or Our Ref. Used later for{' '}
                <strong>P Invoices</strong>.
              </div>
            )}

            {module === 'payroll_period' && (
              <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-4 py-3 text-sm text-slate-600">
                Imports into the <strong>Payroll Period</strong> tab using sheet headers:
                Employee ID, Employee, Tax Code, Total Payments, Basic Pay, Total Hourly Pay,
                Total Hours, Total Additions, Total Employee Pension, Employee NIC, Tax Deducted,
                Net Pay, Employer NIC, Total Employer Pension, Date, Week. Then use{' '}
                <strong>Payroll → Generate payroll</strong> — payslips use this data (Week becomes
                the period number when set; Date is used as the pay date).
              </div>
            )}

            {module === 'private_clients' && (
              <div className="rounded-lg border border-amber-100 bg-amber-50/60 px-4 py-3 text-sm text-slate-600">
                Imports into the <strong>Private Clients</strong> tab only (separate from normal
                Clients). Map: First/Second/Short Name, Our Ref, Address, Invoice No, Type of Care,
                Our Rate, Bill To, Email. <strong>Description</strong> is not on the sheet — add it
                later when editing the client for invoices.
              </div>
            )}

            {module === 'visits' && (
              <div className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Rota period <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={rotaPeriodId}
                    onChange={(e) => setRotaPeriodId(e.target.value)}
                    className="w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    <option value="">Select period…</option>
                    {rotaPeriods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({String(p.start_date).slice(0, 10)} –{' '}
                        {String(p.end_date).slice(0, 10)})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Uploading again for the same period replaces the live rota.
                    Changed rows are highlighted in red on the Care Staff Rota tab;
                    same-carer overlapping Start/End times are highlighted in yellow
                    automatically.
                  </p>
                </div>
                <p className="text-sm text-slate-600">
                  Each row is assigned to the carer matching its{' '}
                  <strong>Employee ID</strong>.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-400">
                Map each column to a system field, the column&apos;s own name, or a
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
              <div className="hidden bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid sm:grid-cols-2">
                <span>File Column</span>
                <span>Maps to</span>
              </div>
              <div className="divide-y divide-slate-100">
                {headers.map((h, i) => {
                  const choice = watch(`col_${i}`);
                  return (
                    <div
                      key={i}
                      className="grid grid-cols-1 items-start gap-3 px-4 py-2.5 sm:grid-cols-2"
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

                {result.changes && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                    <span className="font-medium text-slate-800">Rota changes: </span>
                    <span className="text-green-700">{result.changes.added ?? 0} added</span>
                    {' · '}
                    <span className="text-red-600">{result.changes.modified ?? 0} modified</span>
                    {' · '}
                    <span>{result.changes.unchanged ?? 0} unchanged</span>
                    {(result.changes.removed ?? 0) > 0 && (
                      <>
                        {' · '}
                        <span className="text-slate-500">
                          {result.changes.removed} replaced (archived)
                        </span>
                      </>
                    )}
                    <p className="mt-2 text-xs text-slate-500">
                      Open{' '}
                      <a href="/visits" className="font-medium text-primary hover:underline">
                        Care Staff Rota
                      </a>{' '}
                      — overlapping Start/End for the same carer are highlighted in yellow
                      automatically (green/red row colours stay as they are).
                    </p>
                  </div>
                )}

                {module === 'visits' && result && !result.changes && (
                  <p className="text-xs text-slate-500">
                    Open{' '}
                    <a href="/visits" className="font-medium text-primary hover:underline">
                      Care Staff Rota
                    </a>{' '}
                    — overlapping Start/End for the same carer are highlighted in yellow
                    automatically.
                  </p>
                )}

                {module === 'private_visits' && result && (
                  <p className="text-xs text-slate-500">
                    Open{' '}
                    <a href="/private-visits" className="font-medium text-primary hover:underline">
                      PC Invoice Data
                    </a>{' '}
                    to review imported visits, then generate from{' '}
                    <a href="/private-invoices" className="font-medium text-primary hover:underline">
                      P Invoices
                    </a>
                    .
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
