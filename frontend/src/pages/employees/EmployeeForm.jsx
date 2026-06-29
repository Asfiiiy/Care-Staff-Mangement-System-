import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import api from '../../api/axios';

const schema = z
  .object({
    first_name: z.string().min(1, 'First name is required'),
    last_name: z.string().min(1, 'Last name is required'),
    email: z.string().email('Enter a valid email').or(z.literal('')),
    phone: z.string().optional(),
    ni_number: z.string().optional(),
    role: z.string().optional(),
    department: z.string().optional(),
    start_date: z.string().optional(),
    hourly_rate: z
      .union([z.string(), z.number()])
      .optional()
      .transform((v) => (v === '' || v == null ? null : Number(v))),
    is_active: z.boolean().optional(),
    password: z
      .string()
      .optional()
      .refine((v) => !v || v.length >= 6, 'Password must be at least 6 characters'),
  })
  .refine((d) => !d.password || (d.email && d.email.length > 0), {
    message: 'An email is required to create a login',
    path: ['email'],
  });

const EMPTY = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  ni_number: '',
  role: '',
  department: '',
  start_date: '',
  hourly_rate: '',
  is_active: true,
  password: '',
};

export default function EmployeeForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(isEdit);
  const [hasLogin, setHasLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY });

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const { data } = await api.get(`/employees/${id}`);
        const e = data?.data ?? data;
        setHasLogin(Boolean(e.has_login));
        setLoginEmail(e.login_email || '');
        reset({
          ...EMPTY,
          ...e,
          start_date: e.start_date ? String(e.start_date).slice(0, 10) : '',
          hourly_rate: e.hourly_rate ?? '',
          is_active: e.is_active ?? true,
          password: '',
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
      if (isEdit) {
        await api.put(`/employees/${id}`, values);
      } else {
        await api.post('/employees', values);
      }
      navigate('/employees');
    } catch (err) {
      setApiError(err.response?.data?.message || 'Failed to save employee.');
    }
  }

  if (loading) {
    return <div className="card p-10 text-center text-slate-400">Loading…</div>;
  }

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
        <h1 className="text-2xl font-semibold text-slate-800">
          {isEdit ? 'Edit Employee' : 'New Employee'}
        </h1>
        <p className="text-sm text-slate-500">
          {isEdit
            ? 'Update the employee record below.'
            : 'A unique Employee ID (EMP-YYYY-NNNN) is generated automatically.'}
        </p>
      </div>

      {apiError && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
          {apiError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="card space-y-5 p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="First name" error={errors.first_name?.message} {...register('first_name')} />
          <Input label="Last name" error={errors.last_name?.message} {...register('last_name')} />
          <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
          <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
          <Input label="NI number" error={errors.ni_number?.message} {...register('ni_number')} />
          <Input label="Job role" placeholder="e.g. Care Assistant" error={errors.role?.message} {...register('role')} />
          <Input label="Department" error={errors.department?.message} {...register('department')} />
          <Input label="Start date" type="date" error={errors.start_date?.message} {...register('start_date')} />
          <Input
            label="Hourly rate (£)"
            type="number"
            step="0.01"
            error={errors.hourly_rate?.message}
            {...register('hourly_rate')}
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-700">Login access</h3>
            {isEdit && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  hasLogin
                    ? 'bg-green-100 text-green-700'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {hasLogin ? 'Has login' : 'No login'}
              </span>
            )}
          </div>
          <p className="mb-3 text-xs text-slate-500">
            Set a password to give this employee a login. They sign in with their{' '}
            <span className="font-medium">email</span> and get the shared{' '}
            <span className="font-medium">Employee</span> role (manage its permissions
            once under Roles &amp; Permissions).
            {isEdit && hasLogin && loginEmail
              ? ` Current login email: ${loginEmail}.`
              : ''}
          </p>
          <div className="max-w-sm">
            <Input
              label={
                isEdit && hasLogin
                  ? 'New password (leave blank to keep current)'
                  : 'Password'
              }
              type="password"
              placeholder="At least 6 characters"
              autoComplete="new-password"
              error={errors.password?.message}
              {...register('password')}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
            {...register('is_active')}
          />
          Active employee
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => navigate('/employees')}>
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
