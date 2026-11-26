import { useEffect, useState } from 'react';
import { ArrowLeft, Save, Loader2 } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import InvoiceDocument from '../../components/invoices/InvoiceDocument';
import api from '../../api/axios';

export default function InvoiceTemplate() {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/invoice-template');
        setForm(data?.data ?? data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load template settings.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  function setField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await api.put('/invoice-template', {
        ...form,
        next_invoice_number: Number(form.next_invoice_number) || 129278,
      });
      setForm(data?.data ?? data);
      setSuccess('Template settings saved.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save template settings.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-slate-400">Loading…</div>;
  }

  const previewNo = `${form?.invoice_prefix || 'LCAPC'}${form?.next_invoice_number || 129278}`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-800 sm:text-2xl">Invoice Template</h1>
        <p className="text-sm text-slate-500">
          Company details, bank information, and invoice numbering — used for print, PDF, and client emails.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div>
      )}
      {success && (
        <div className="rounded-lg bg-green-50 px-3 py-2.5 text-sm text-green-700">{success}</div>
      )}

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        <div className="card space-y-4 p-6">
          <h2 className="text-sm font-semibold text-slate-700">Invoice numbering</h2>
          <p className="text-xs text-slate-500">
            Numbers follow your reference format (e.g. LCAPC129278). Each new invoice uses the next number.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Invoice prefix"
              value={form?.invoice_prefix || ''}
              onChange={(e) => setField('invoice_prefix', e.target.value)}
              placeholder="LCAPC"
            />
            <Input
              label="Next invoice number"
              type="number"
              value={form?.next_invoice_number ?? ''}
              onChange={(e) => setField('next_invoice_number', e.target.value)}
              placeholder="129278"
            />
          </div>
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            Next invoice will be: <span className="font-semibold text-primary">{previewNo}</span>
          </p>

          <h2 className="pt-2 text-sm font-semibold text-slate-700">Payment details</h2>
          <Input
            label="Due date text"
            value={form?.due_date_text || ''}
            onChange={(e) => setField('due_date_text', e.target.value)}
            placeholder="Friday this Week"
          />
          <Input
            label="Payment method"
            value={form?.payment_method || ''}
            onChange={(e) => setField('payment_method', e.target.value)}
          />
          <Input
            label="Payment reference text"
            value={form?.payment_ref_text || ''}
            onChange={(e) => setField('payment_ref_text', e.target.value)}
          />
          <Input
            label="Bank name"
            value={form?.bank_name || ''}
            onChange={(e) => setField('bank_name', e.target.value)}
          />
          <Input
            label="Account name"
            value={form?.account_name || ''}
            onChange={(e) => setField('account_name', e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Account number"
              value={form?.account_number || ''}
              onChange={(e) => setField('account_number', e.target.value)}
            />
            <Input
              label="Sort code"
              value={form?.sort_code || ''}
              onChange={(e) => setField('sort_code', e.target.value)}
            />
          </div>
        </div>

        <div className="card space-y-4 p-6">
          <h2 className="text-sm font-semibold text-slate-700">Company footer</h2>
          <Input
            label="Company name"
            value={form?.company_name || ''}
            onChange={(e) => setField('company_name', e.target.value)}
          />
          <Input
            label="Phone"
            value={form?.phone || ''}
            onChange={(e) => setField('phone', e.target.value)}
          />
          <Input
            label="Email"
            type="email"
            value={form?.email || ''}
            onChange={(e) => setField('email', e.target.value)}
          />
          <Input
            label="Website"
            value={form?.website || ''}
            onChange={(e) => setField('website', e.target.value)}
          />
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Address</label>
            <textarea
              rows={2}
              value={form?.address || ''}
              onChange={(e) => setField('address', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Registration text</label>
            <textarea
              rows={3}
              value={form?.registration_text || ''}
              onChange={(e) => setField('registration_text', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="lg:col-span-2 flex justify-end">
          <Button type="submit" loading={saving}>
            <Save className="h-4 w-4" />
            Save template
          </Button>
        </div>
      </form>

      <div className="card overflow-hidden p-0">
        <h2 className="border-b border-slate-100 px-6 py-3 text-sm font-semibold text-slate-700">
          Template preview
        </h2>
        <InvoiceDocument
          invoice={{
            invoice_no: previewNo,
            invoice_date: '2026-07-01',
            period_start: '2026-06-24',
            period_end: '2026-06-30',
            our_rate: 20.45,
            amount: 178.93,
            description:
              'Wednesday – Tuesday - Morning, 45 minutes – Evening, 30 minutes. Daily 01 hour 15 minutes and weekly 08 hours 45 minutes.',
          }}
          client={{
            client_id: 'LCA000129',
            client_short_name: 'J.B',
            our_ref: 'LCA000129',
            type_of_care: 'Standard Personal Care',
            bill_to: 'Sylvia Burbidge',
            email: 'sylvie.burbidge@hotmail.co.uk',
          }}
          template={form}
          dueDateText={form?.due_date_text}
        />
      </div>
    </div>
  );
}
