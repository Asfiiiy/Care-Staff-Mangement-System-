import { Link } from 'react-router-dom';
import { HeartPulse, MapPin, Phone, Mail, ChevronRight } from 'lucide-react';

const year = new Date().getFullYear();
const VERSION = '1.0.0';

const PAGE_LINKS = [
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Terms of Service', to: '/terms' },
  { label: 'Cookie Policy', to: '/cookies' },
];

const EMAIL_GROUPS = [
  {
    title: 'Support & Enquiries',
    emails: ['admin@letscareall.org.uk'],
  },
  {
    title: 'Accounts',
    emails: ['admin@letscareall.org.uk'],
  },
];

export default function Footer({ className = '' }) {
  return (
    <footer className={`shrink-0 bg-sidebar text-sidebar-text ${className}`}>
      <div className="h-[2px] w-full bg-gradient-to-r from-primary via-indigo-400 to-primary-hover" />

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-10 lg:grid-cols-4 lg:gap-8">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary shadow-sm">
                <HeartPulse className="h-6 w-6 text-white" />
              </div>
              <div>
                <p className="text-base font-bold tracking-tight text-white">CarePulse</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-sidebar-text">
                  Rota Management System
                </p>
              </div>
            </div>
            <p className="mt-4 break-words text-sm leading-relaxed text-sidebar-text/80">
              Secure rota, attendance, payroll and invoicing for UK care organisations, built for
              clarity, compliance and day-to-day operations.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-white">Contact Us</h3>
            <ul className="mt-4 space-y-3 text-sm text-sidebar-text/85">
              <li className="flex gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>
                  First Floor Office No1, Fairlawn,
                  <br />
                  High Street, Southall UB1 3HB,
                  <br />
                  United Kingdom
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-primary" />
                <a href="tel:+442038024114" className="transition hover:text-white">
                  +44 (0) 20 3802 4114
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-white">Contact Emails</h3>
            <div className="mt-4 space-y-4">
              {EMAIL_GROUPS.map((group) => (
                <div key={group.title}>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
                    {group.title}
                  </p>
                  <ul className="space-y-1.5">
                    {group.emails.map((email) => (
                      <li key={`${group.title}-${email}`} className="flex items-center gap-2 text-sm">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-sidebar-text" />
                        <a
                          href={`mailto:${email}`}
                          className="break-all text-sidebar-text/85 transition hover:text-white"
                        >
                          {email}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wide text-white">Pages</h3>
            <ul className="mt-4 space-y-2.5">
              {PAGE_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-flex items-center gap-2 text-sm text-sidebar-text/85 transition hover:text-white"
                  >
                    <ChevronRight className="h-3.5 w-3.5 text-primary" />
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-center text-xs text-sidebar-text/70 sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <p>
            Copyright © {year} <span className="text-primary">CarePulse</span>. All rights
            reserved. Version {VERSION}.
          </p>
          <p>
            Powered by{' '}
            <a
              href="https://zeviqai.co.uk/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-white transition hover:text-primary hover:underline"
            >
              ZevIQ AI
            </a>
            .
          </p>
        </div>
      </div>
    </footer>
  );
}
