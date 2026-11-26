import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import api from '../../api/axios';

const schema = z.object({
  client_id: z.string().optional(),
  client_first_name: z.string().optional(),
  client_last_name: z.string().optional(),
  client_short_name: z.string().optional(),
  our_ref: z.string().optional(),
  type_of_care: z.string().optional(),
  our_rate: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v === '' || v == null ? null : Number(v))),
  bill_to: z.string().optional(),
  email: z.string().optional(),
  email_2: z.string().optional(),
});

const EMPTY = {
  client_id: '',
  client_first_name: '',
  client_last_name: '',
  client_short_name: '',
  our_ref: '',
  type_of_care: '',
  our_rate: '',
  bill_to: '',
  email: '',
  email_2: '',
};

export default function ClientForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(isEdit);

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
        const { data } = await api.get(`/clients/${id}`);
        const c = data?.data ?? data;
        reset({
          client_id: c.client_id ?? '',
          client_first_name: c.first_name ?? '',
          client_last_name: c.last_name === '-' ? '' : c.last_name ?? '',
          client_short_name: c.client_short_name ?? '',
          our_ref: c.our_ref ?? '',
          type_of_care: c.type_of_care ?? '',
          our_rate: c.our_rate ?? '',
          bill_to: c.bill_to ?? '',
          email: c.email ?? '',
          email_2: c.email_2 ?? '',
        });
      } catch (err) {
        setApiError(err.response?.data?.message || 'Failed to load client.');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isEdit, reset]);

  async function onSubmit(values) {
    setApiError('');
    try {
      const payload = {
        ...values,
        first_name: values.client_first_name,
        last_name: values.client_last_name || '-',
      };
      if (isEdit) {
        await api.put(`/clients/${id}`, payload);
      } else {
        await api.post('/clients', payload);
      }
      navigate('/clients');
    } catch (err) {
      setApiError(err.response?.data?.message || 'Failed to save client.');
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-slate-400">Loading…</div>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <button
        type="button"
        onClick={() => navigate('/clients')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" /> Back to clients
      </button>

      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">
          {isEdit ? 'Edit Client' : 'Add Client'}
        </h1>
        <p className="text-sm text-slate-500">
          Invoices are emailed to this client — no login account is created.
        </p>
      </div>

      {apiError && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{apiError}</div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="card space-y-4 p-6">
        <Input
          label="Client ID"
          placeholder="Leave blank to auto-generate"
          disabled={isEdit}
          {...register('client_id')}
        />
        <Input label="Client First Name" {...register('client_first_name')} />
        <Input label="Client Second Name" {...register('client_last_name')} />
        <Input label="Client Short Name" {...register('client_short_name')} />
        <Input label="Our Ref" {...register('our_ref')} />
        <Input label="Type of Care" {...register('type_of_care')} />
        <Input label="Our Rate" type="number" step="0.01" {...register('our_rate')} />
        <Input label="Bill To" {...register('bill_to')} />
        <Input label="Email" type="email" {...register('email')} />
        <Input label="Email 2" type="email" {...register('email_2')} />

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={() => navigate('/clients')}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isEdit ? 'Save changes' : 'Create client'}
          </Button>
        </div>
      </form>
    </div>
  );
}
