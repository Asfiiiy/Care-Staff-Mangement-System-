import { Link } from 'react-router-dom';
import LegalDoc, { List, Section } from '../../components/legal/LegalDoc';

const UPDATED = '15 September 2026';

export default function PrivacyPolicy() {
  return (
    <LegalDoc title="Privacy Policy" updated={UPDATED}>
      <p>
        This Privacy Policy explains how CarePulse (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;)
        collects, uses, and protects personal data when you use the CarePulse Rota Management
        System at pulse.zeviqai.co.uk (the &quot;Service&quot;).
      </p>
      <p>
        CarePulse is a business-to-business (B2B) workforce and rota platform for care
        organisations primarily in the United Kingdom. This policy applies to authorised users of
        customer organisations (administrators and staff).
      </p>

      <Section title="1. Who is responsible">
        <p>
          Each care organisation that uses CarePulse is typically the data controller for staff
          and client records they upload or enter. CarePulse provides the software that processes
          that data on their behalf (as a processor), except where we determine purposes of
          processing for our own account administration and security.
        </p>
      </Section>

      <Section title="2. Data we process">
        <p>Depending on how the Service is used, we may process:</p>
        <List
          items={[
            'Account details: name, username or email, password (stored hashed), role and permissions, profile picture',
            'Employee / carer records: names, IDs, contact details, address, National Insurance number and NI table, employment and pay-related fields',
            'Client records: names, identifiers, care and billing information',
            'Operational data: visits, rotas, attendance, payroll/payslip figures, invoices',
            'Technical data: IP address and server logs for security and troubleshooting',
            'Files you upload: spreadsheets (imports), profile images, and generated documents (e.g. PDF exports)',
          ]}
        />
        <p>We do not collect payment card details through the Service.</p>
      </Section>

      <Section title="3. How we use data">
        <List
          items={[
            'To provide rota, attendance, payroll, invoicing, and related features',
            'To authenticate users and enforce role-based access',
            'To send transactional emails (for example invoice delivery) via configured SMTP',
            'To maintain security, prevent abuse, and improve reliability',
            'To meet legal obligations where applicable',
          ]}
        />
      </Section>

      <Section title="4. Legal bases (UK GDPR)">
        <p>Where UK GDPR applies, processing is typically based on:</p>
        <List
          items={[
            'Contract: providing the Service to the customer organisation',
            'Legitimate interests: security, service improvement, and fraud prevention',
            'Legal obligation: where law requires retention or disclosure',
            'Consent: only where we specifically ask for it',
          ]}
        />
      </Section>

      <Section title="5. Sharing">
        <p>
          We do not sell personal data. Data may be shared with: the customer organisation that
          owns the account; email delivery infrastructure (SMTP provider configured for the
          Service); and professional advisers or authorities where legally required.
        </p>
        <p>
          Hosting and infrastructure providers that store the application database and files act
          as processors under our instructions.
        </p>
      </Section>

      <Section title="6. International transfers">
        <p>
          The Service is operated for UK customers. If any processing occurs outside the UK, we
          take appropriate safeguards consistent with UK data protection law.
        </p>
      </Section>

      <Section title="7. Retention">
        <p>
          We retain data for as long as the customer organisation needs it for the Service, plus a
          reasonable period for backups, disputes, and legal requirements. Customer administrators
          control day-to-day records within the product. Account and log data may be retained
          longer for security and compliance.
        </p>
      </Section>

      <Section title="8. Security">
        <p>
          We use measures such as password hashing, JWT-based authentication, HTTPS (in
          production), role-based permissions, and access controls. No method of transmission or
          storage is completely secure; please use strong passwords and protect your credentials.
        </p>
      </Section>

      <Section title="9. Your rights">
        <p>
          Under UK GDPR you may have rights to access, rectify, erase, restrict, or object to
          processing, and to data portability. Staff users should normally contact their employer
          (the CarePulse customer) first. You may also contact us using the details below, or
          complain to the Information Commissioner&apos;s Office (ICO) in the UK.
        </p>
      </Section>

      <Section title="10. Cookies and similar technologies">
        <p>
          See our <Link to="/cookies" className="font-medium text-primary hover:underline">Cookie Policy</Link>{' '}
          for details. The Service relies mainly on browser local/session storage for login
          sessions rather than third-party advertising cookies.
        </p>
      </Section>

      <Section title="11. Children">
        <p>
          The Service is not directed at children and is intended for authorised adult users of
          care organisations.
        </p>
      </Section>

      <Section title="12. Changes">
        <p>
          We may update this policy from time to time. The &quot;Last updated&quot; date at the top
          will change when we do. Continued use of the Service after changes means you accept the
          updated policy, where permitted by law.
        </p>
      </Section>

      <Section title="13. Contact">
        <p>
          Questions about this policy: contact your organisation&apos;s CarePulse administrator, or
          reach the product team via{' '}
          <a
            href="https://zeviqai.co.uk/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary hover:underline"
          >
            zeviqai.co.uk
          </a>
          .
        </p>
      </Section>
    </LegalDoc>
  );
}
