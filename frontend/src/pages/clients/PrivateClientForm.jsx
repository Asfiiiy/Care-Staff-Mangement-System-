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
  private_client_id: z.string().optional(),
  client_first_name: z.string().optional(),
  client_last_name: z.string().optional(),
  client_short_name: z.string().optional(),
  our_ref: z.string().optional(),
  address: z.string().optional(),
  invoice_no: z.string().optional(),
  type_of_care: z.string().optional(),
  our_rate: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => (v === '' || v == null ? null : Number(v))),
  bill_to: z.string().optional(),
  email: z.string().optional(),
  email_2: z.string().optional(),
  email_3: z.string().optional(),
  description: z.string().optional(),
});

const EMPTY = {
  private_client_id: '',
  client_first_name: '',
  client_last_name: '',
  client_short_name: '',
  our_ref: '',
  address: '',
  invoice_no: '',
  type_of_care: '',
  our_rate: '',
  bill_to: '',
  email: '',
  email_2: '',
  email_3: '',
  description: '',
};

export default function PrivateClientForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(isEdit);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY });

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const { data } = await api.get(`/private-clients/${id}`);
        const c = data?.data ?? data;
        reset({
          private_client_id: c.private_client_id ?? '',
          client_first_name: c.first_name ?? '',
          client_last_name: c.last_name === '-' ? '' : c.last_name ?? '',
          client_short_name: c.client_short_name ?? '',
          our_ref: c.our_ref ?? '',
          address: c.address ?? '',
          invoice_no: c.invoice_no ?? '',
          type_of_care: c.type_of_care ?? '',
          our_rate: c.our_rate ?? '',
          bill_to: c.bill_to ?? '',
          email: c.email ?? '',
          email_2: c.email_2 ?? '',
          email_3: c.email_3 ?? '',
          description: c.description ?? '',
        });
      } catch (err) {
        setApiError(err.response?.data?.message || 'Failed to load private client.');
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
        private_client_id: values.private_client_id?.trim() || undefined,
        first_name: values.client_first_name,
        last_name: values.client_last_name || '-',
      };
      if (isEdit) {
        const { data } = await api.put(`/private-clients/${id}`, payload);
        const saved = data?.data ?? data;
        const newId = saved?.private_client_id || payload.private_client_id || id;
        if (newId !== id) {
          navigate(`/clients/private/${encodeURIComponent(newId)}/edit`, { replace: true });
          return;
        }
      } else {
        await api.post('/private-clients', payload);
      }
      navigate('/clients?tab=private');
    } catch (err) {
      setApiError(err.response?.data?.message || 'Failed to save private client.');
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-slate-400">Loading…</div>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <button
        type="button"
        onClick={() => navigate('/clients?tab=private')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" /> Back to private clients
      </button>

      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">
          {isEdit ? 'Edit Private Client' : 'Add Private Client'}
        </h1>
        <p className="text-sm text-slate-500">
          Separate from normal clients. Description is used on invoices and is not imported from
          sheets.
        </p>
      </div>

      {apiError && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{apiError}</div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="card space-y-4 p-6">
        <Input
          label="Private Client ID / Client ID"
          placeholder="Leave blank to auto-generate"
          {...register('private_client_id')}
        />
        <Input label="Client First Name" {...register('client_first_name')} />
        <Input label="Client Second Name" {...register('client_last_name')} />
        <Input label="Client Short Name" {...register('client_short_name')} />
        <Input label="Our Ref" {...register('our_ref')} />
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">Address</label>
          <textarea
            rows={2}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            {...register('address')}
          />
        </div>
        <div>
          <Input label="Invoice No" {...register('invoice_no')} />
          <p className="mt-1 text-xs text-slate-400">
            This client’s own invoice sequence. Next P invoice uses the next number (e.g.
            LCAPC421113 → LCAPC421114).
          </p>
        </div>
        <Input label="Type of Care" {...register('type_of_care')} />
        <Input label="Our Rate" type="number" step="0.01" {...register('our_rate')} />
        <Input label="Bill To" {...register('bill_to')} />
        <Input label="Email" type="email" {...register('email')} />
        <div>
          <Input label="Email 2" type="email" {...register('email_2')} />
          <p className="mt-1 text-xs text-slate-400">
            Optional. When set, P Invoices are emailed to this address as well.
          </p>
        </div>
        <div>
          <Input label="Email 3 (company / office)" type="email" {...register('email_3')} />
          <p className="mt-1 text-xs text-slate-400">
            Optional company copy. P Invoices go to Email, Email 2 and Email 3 when filled.
          </p>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Description
          </label>
          <textarea
            rows={4}
            placeholder="Used on invoices later — not imported from sheets"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            {...register('description')}
          />
          <p className="mt-1 text-xs text-slate-400">
            Add or edit this after creating the client. Sheet upload never overwrites Description.
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate('/clients?tab=private')}
          >
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {isEdit ? 'Save changes' : 'Create private client'}
          </Button>
        </div>
      </form>
    </div>
  );
}
