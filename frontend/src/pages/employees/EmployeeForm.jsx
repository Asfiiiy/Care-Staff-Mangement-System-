import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import api from '../../api/axios';

const schema = z
  .object({
    employee_id: z.string().optional(),
    employee_no: z.string().optional(),
    first_name: z.string().min(1, 'Carer forename is required'),
    last_name: z.string().optional().default(''),
    ni_number: z.string().optional(),
    address: z.string().optional(),
    ni_table: z.string().optional(),
    user_name: z.string().optional(),
    password: z
      .string()
      .optional()
      .refine((v) => !v || v.length >= 6, 'Password must be at least 6 characters'),
    hourly_rate: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => (v === '' || v == null ? null : Number(v))),
    travel_rate: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => (v === '' || v == null ? null : Number(v))),
    utr: z.string().optional(),
    role: z.string().optional(),
  })
  .refine((d) => !d.password || (d.user_name && d.user_name.length > 0), {
    message: 'A user name is required to set a password',
    path: ['user_name'],
  });

const EMPTY = {
  employee_id: '',
  employee_no: '',
  first_name: '',
  last_name: '',
  ni_number: '',
  address: '',
  ni_table: '',
  user_name: '',
  password: '',
  hourly_rate: '',
  travel_rate: '',
  utr: '',
  role: '',
};

export default function EmployeeForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(isEdit);
  const [hasLogin, setHasLogin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [initialPassword, setInitialPassword] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY });

  const forename = watch('first_name') || '';
  const surname = watch('last_name') || '';
  const passwordValue = watch('password') || '';
  const fullEmployee = [forename, surname].filter(Boolean).join(' ');

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const { data } = await api.get(`/employees/${encodeURIComponent(id)}`);
        const e = data?.data ?? data;
        const savedPassword = e.password || '';
        setHasLogin(Boolean(e.has_login));
        setInitialPassword(savedPassword);
        reset({
          ...EMPTY,
          employee_id: e.employee_id ?? '',
          employee_no: e.employee_no ?? '',
          first_name: e.first_name ?? '',
          last_name: e.last_name ?? '',
          ni_number: e.ni_number ?? '',
          address: e.address ?? '',
          ni_table: e.ni_table ?? '',
          user_name: e.user_name || e.login_email || e.email || '',
          hourly_rate: e.hourly_rate ?? '',
          travel_rate: e.travel_rate ?? '',
          utr: e.utr ?? '',
          role: e.role ?? '',
          password: savedPassword,
        });
      } catch (err) {
        setApiError(err.response?.data?.message || 'Failed to load employee.');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isEdit, reset]);

  async function onSubmit(values) {
    setApiError('');
    try {
      const passwordChanged =
        Boolean(values.password) && values.password !== initialPassword;
      const payload = {
        first_name: values.first_name,
        last_name: values.last_name,
        employee_no: values.employee_no || null,
        ni_number: values.ni_number || null,
        address: values.address || null,
        ni_table: values.ni_table || null,
        user_name: values.user_name || null,
        email: values.user_name || null,
        hourly_rate: values.hourly_rate,
        travel_rate: values.travel_rate,
        utr: values.utr || null,
        role: values.role || null,
        password: passwordChanged || (!isEdit && values.password)
          ? values.password
          : undefined,
      };
      if (!isEdit && values.employee_id?.trim()) {
        payload.employee_id = values.employee_id.trim();
      }
      if (isEdit) {
        await api.put(`/employees/${encodeURIComponent(id)}`, payload);
      } else {
        await api.post('/employees', payload);
      }
      navigate('/employees');
    } catch (err) {
      setApiError(err.response?.data?.message || 'Failed to save employee.');
    }
  }

  if (loading) {
    return <div className="card p-10 text-center text-slate-400">Loading…</div>;
  }

  const passwordLabel = (() => {
    if (!isEdit) return 'Password';
    if (hasLogin && initialPassword) return 'Password';
    if (hasLogin) return 'Password (set — enter a new value to change)';
    return 'Password';
  })();

  return (
    <div className="space-y-5">
      <button
        onClick={() => navigate('/employees')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to employees
      </button>

      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">
          {isEdit ? 'Edit Employee' : 'New Employee'}
        </h1>
        <p className="text-sm text-slate-500">
          {isEdit
            ? 'Update the employee record below.'
            : 'Leave Employee ID blank to auto-generate (EMP-YYYY-NNNN).'}
        </p>
      </div>

      {apiError && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
          {apiError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="card space-y-5 p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Employee ID"
            placeholder={isEdit ? undefined : 'Optional — auto-generated if blank'}
            disabled={isEdit}
            error={errors.employee_id?.message}
            {...register('employee_id')}
          />
          <Input
            label="Employee no"
            placeholder="e.g. A093"
            error={errors.employee_no?.message}
            {...register('employee_no')}
          />
          <Input
            label="Carer Forename"
            error={errors.first_name?.message}
            {...register('first_name')}
          />
          <Input
            label="Carer Surname"
            error={errors.last_name?.message}
            {...register('last_name')}
          />
          <Input
            label="Employee"
            value={fullEmployee}
            disabled
            readOnly
          />
          <Input
            label="National Insurance No."
            placeholder="e.g. QQ123456C"
            error={errors.ni_number?.message}
            {...register('ni_number')}
          />
          <div className="sm:col-span-2">
            <Input
              label="Address"
              error={errors.address?.message}
              {...register('address')}
            />
          </div>
          <Input
            label="NI table"
            placeholder="e.g. A"
            error={errors.ni_table?.message}
            {...register('ni_table')}
          />
          <Input
            label="User Name"
            placeholder="Login user name"
            error={errors.user_name?.message}
            {...register('user_name')}
          />
          <div className="w-full">
            <label
              htmlFor="password"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              {passwordLabel}
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder={
                  isEdit && hasLogin && !initialPassword
                    ? 'Enter new password to change'
                    : 'At least 6 characters'
                }
                autoComplete="new-password"
                className={`w-full rounded-lg border bg-white px-3 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  errors.password
                    ? 'border-red-400 focus:ring-red-300'
                    : 'border-slate-300 focus:border-primary focus:ring-primary/30'
                }`}
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 border-0 bg-transparent p-0 leading-none text-slate-500 hover:text-slate-800"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
            )}
            {isEdit && hasLogin && (
              <p className="mt-1.5 text-xs text-slate-500">
                {initialPassword
                  ? passwordValue === initialPassword
                    ? 'Current login password is shown. Edit it to change.'
                    : 'Password will be updated when you save.'
                  : 'A login password is set but was created before password viewing was enabled. Enter a new password to set one you can view later.'}
              </p>
            )}
          </div>
          <Input
            label="Hourly Rate (£)"
            type="number"
            step="0.01"
            error={errors.hourly_rate?.message}
            {...register('hourly_rate')}
          />
          <Input
            label="Travel Rate (£/hour)"
            type="number"
            step="0.01"
            placeholder="e.g. 0.20"
            error={errors.travel_rate?.message}
            {...register('travel_rate')}
          />
          <Input
            label="UTR number"
            placeholder="Unique Taxpayer Reference"
            error={errors.utr?.message}
            {...register('utr')}
          />
          <Input
            label="Job role"
            placeholder="e.g. Care Assistant"
            error={errors.role?.message}
            {...register('role')}
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button type="button" variant="secondary" onClick={() => navigate('/employees')}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isEdit ? 'Save changes' : 'Create employee'}
          </Button>
        </div>
      </form>
    </div>
  );
}
