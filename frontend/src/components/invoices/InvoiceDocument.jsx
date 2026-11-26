import logoUrl from '../../assets/invoice-logo.png';
import {
  INV,
  fmtDateGb,
  fmtPeriod,
  money,
  formatRate,
  clientName,
  DEFAULT_REGISTRATION,
} from './invoiceTheme';

const cell =
  'border border-[#333] bg-white px-3 py-2 align-top text-[11px] leading-[1.55] text-black';
const label = 'font-bold';

export default function InvoiceDocument({
  invoice,
  client,
  template,
  description,
  amount,
  ourRate,
  invoiceDate,
  dueDateText,
}) {
  const t = template || {};
  const desc = description || invoice?.description || '—';
  const amt = amount ?? invoice?.amount;
  const rate = ourRate ?? invoice?.our_rate;
  const due = dueDateText || invoice?.due_date_text || t.due_date_text || 'Friday this Week';
  const date = fmtDateGb(invoiceDate || invoice?.invoice_date || invoice?.created_at);
  const registration = t.registration_text || DEFAULT_REGISTRATION;

  return (
    <div
      className="invoice-print-root mx-auto max-w-[820px] bg-white text-black"
      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
    >
      <div
        className="invoice-sheet border-2 p-5 sm:p-6 print:border-[#7dd3e8] print:p-3"
        style={{ borderColor: '#7dd3e8' }}
      >
        <div className="invoice-sheet-top">
          {/* Header */}
          <div className="invoice-header mb-4 grid grid-cols-[72px_1fr_auto] items-center gap-2">
          <img src={logoUrl} alt="Lets Care All" className="h-[72px] w-[72px] object-contain" />
          <div className="text-center">
            <div className="text-[26px] font-bold leading-tight tracking-wide">
              <span style={{ color: INV.blue }}>LETS </span>
              <span style={{ color: INV.green }}>CARE </span>
              <span style={{ color: INV.blue }}>ALL</span>
            </div>
          </div>
          <div className="text-right text-[32px] font-bold leading-none" style={{ color: INV.pink }}>
            INVOICE
          </div>
        </div>

        {/* Invoice meta — stacked fields like the Word template */}
        <table className="invoice-meta mb-0 w-full border-collapse border border-[#333] bg-white text-[11px]">
          <tbody>
            <tr>
              <td className={`${cell} w-1/2 border-r border-[#333]`}>
                <div>
                  <span className={label}>Invoice No:</span> {invoice?.invoice_no}
                </div>
                <div className="mt-1.5">
                  <span className={label}>Date:</span> {date}
                </div>
                <div className="mt-1.5">
                  <span className={label}>Our Ref:</span> {client?.our_ref || '—'}
                </div>
                <div className="mt-1.5">
                  <span className={label}>Period:</span>{' '}
                  {fmtPeriod(invoice?.period_start, invoice?.period_end)}
                </div>
              </td>
              <td className={`${cell} align-top`}>
                <div>
                  <span className={label}>Bill To:</span> {client?.bill_to || '—'}
                </div>
                <div className="mt-1.5">
                  <span className={label}>Email:</span> {client?.email || '—'}
                </div>
              </td>
            </tr>
            <tr>
              <td className={`${cell} bg-white`} colSpan={2}>
                <span className={label}>Client ID:</span> {client?.client_id || '—'}
                <span className="mx-4" />
                <span className={label}>Client Name:</span> {clientName(client)}
                <span className="mx-4" />
                <span className={label}>Type of Care</span> {client?.type_of_care || '—'}
              </td>
            </tr>
          </tbody>
        </table>
        </div>

        <div className="invoice-sheet-middle">
        {/* Space between invoice details and line items table */}
        <div className="invoice-before-table-gap h-5" aria-hidden />

        {/* Line items */}
        <table className="invoice-table mb-0 w-full border-collapse border border-[#333] bg-white text-[11px]">
          <thead>
            <tr className="text-center text-[11px] font-bold text-white">
              <th
                className="w-10 border border-[#333] px-1 py-1.5"
                style={{ background: INV.green }}
              >
                No
              </th>
              <th className="border border-[#333] px-2 py-1.5" style={{ background: INV.green }}>
                Description
              </th>
              <th
                className="w-28 border border-[#333] px-2 py-1.5"
                style={{ background: INV.teal }}
              >
                Our Rate
              </th>
              <th
                className="w-28 border border-[#333] px-2 py-1.5"
                style={{ background: INV.amountBlue }}
              >
                Total Amount
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={`${cell} text-center`}>1</td>
              <td className={cell}>{desc}</td>
              <td className={`${cell} whitespace-nowrap text-center`}>{formatRate(rate)}</td>
              <td className={`${cell} text-right font-semibold`}>{money(amt)}</td>
            </tr>
            <tr>
              <td className={cell} colSpan={2} />
              <td className={`${cell} whitespace-nowrap text-right font-bold`}>
                Total Net Amount Due
              </td>
              <td className={`${cell} text-right font-bold`}>{money(amt)}</td>
            </tr>
          </tbody>
        </table>

        {/* Space between line items table and payment details */}
        <div className="invoice-before-payment-gap h-6" aria-hidden />

        {/* Payment details */}
        <div className="invoice-payment space-y-0.5 text-[11px] leading-[1.55]">
          <p className="m-0">
            <span className={label}>Due Date:</span> {due}
          </p>
          <p className="m-0 font-bold">Payment Method:</p>
          <p className="m-0">
            <span className={label}>Bank:</span> {t.bank_name || 'Santander'}
          </p>
          <p className="m-0">
            <span className={label}>Account Name:</span> {t.account_name || 'Lets Care All Ltd.'}
          </p>
          <p className="m-0">
            <span className={label}>Bank Account No:</span> {t.account_number || '08450708'}
          </p>
          <p className="m-0">
            <span className={label}>Sort Code:</span> {t.sort_code || '09-01-29'}
          </p>
          <p className="m-0">
            <span className={label}>Payments Ref No:</span>{' '}
            {t.payment_ref_text || 'Your Invoice Number'}
          </p>
        </div>
        </div>

        {/* Footer — contact box + registration box (reference doc) */}
        <div className="invoice-footer-wrap mt-6 print:mt-0">
          <div
            className="invoice-footer-contact border px-3 py-2.5 text-[10px]"
            style={{ borderColor: '#7dd3e8' }}
          >
            <table className="w-full border-collapse">
              <tbody>
                <tr>
                  <td
                    className="w-1/3 align-top py-0.5 pr-3"
                    style={{ borderRight: '1px solid #7dd3e8' }}
                  >
                    <span className="font-bold" style={{ color: INV.footerGreen }}>
                      Phone:{' '}
                    </span>
                    <span style={{ color: INV.blue }}>{t.phone || '+44 (0) 20 3802 4114'}</span>
                  </td>
                  <td
                    className="w-1/3 align-top px-3 py-0.5"
                    style={{ borderRight: '1px solid #7dd3e8' }}
                  >
                    <span className="font-bold" style={{ color: INV.footerGreen }}>
                      Email:{' '}
                    </span>
                    <span className="underline" style={{ color: INV.blue }}>
                      {t.email || 'info@letscareall.org.uk'}
                    </span>
                  </td>
                  <td className="w-1/3 align-top py-0.5 pl-3">
                    <span className="font-bold" style={{ color: INV.footerGreen }}>
                      Address:{' '}
                    </span>
                    <span style={{ color: INV.footerGreen }}>
                      {t.address ||
                        'First Floor Office No1, Fairlawn, High Street, Southall UB1 3HB'}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div
            className="invoice-footer-reg border border-t-0 px-3 py-2 text-center text-[9px]"
            style={{ borderColor: '#7dd3e8', color: INV.footerGreen }}
          >
            {registration}
          </div>
        </div>
      </div>
    </div>
  );
}
