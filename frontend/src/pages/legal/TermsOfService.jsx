import { Link } from 'react-router-dom';
import LegalDoc, { List, Section } from '../../components/legal/LegalDoc';

const UPDATED = '15 September 2026';

export default function TermsOfService() {
  return (
    <LegalDoc title="Terms of Service" updated={UPDATED}>
      <p>
        These Terms of Service (&quot;Terms&quot;) govern access to and use of CarePulse, the Rota
        Management System available at pulse.zeviqai.co.uk (the &quot;Service&quot;). By creating an
        account, signing in, or otherwise using the Service, you agree to these Terms.
      </p>

      <Section title="1. The Service">
        <p>
          CarePulse provides software tools for care organisations to manage employees, clients,
          visit rotas, attendance, payroll-related records, and invoicing. Features may change as
          we improve the product.
        </p>
      </Section>

      <Section title="2. Who may use CarePulse">
        <List
          items={[
            'The Service is offered on a B2B basis to care and related organisations',
            'Individual users must be authorised by their organisation',
            'You must be at least 18 years old and capable of entering a binding contract',
            'You must provide accurate account information and keep credentials confidential',
          ]}
        />
      </Section>

      <Section title="3. Accounts and access">
        <p>
          Organisation administrators are responsible for creating and managing user accounts,
          roles, and permissions. You are responsible for all activity under your login. Notify
          your administrator immediately if you suspect unauthorised access.
        </p>
      </Section>

      <Section title="4. Customer data">
        <p>
          Your organisation retains ownership of data it enters or uploads (&quot;Customer
          Data&quot;), including staff, client, visit, and payroll information. You grant us a
          licence to host and process Customer Data solely to provide and secure the Service.
        </p>
        <p>
          You represent that you have a lawful basis to upload and process personal data in the
          Service (including sensitive workforce data such as National Insurance numbers where
          used).
        </p>
      </Section>

      <Section title="5. Acceptable use">
        <p>You must not:</p>
        <List
          items={[
            'Use the Service unlawfully or for purposes unrelated to authorised care-agency operations',
            'Attempt to gain unauthorised access to systems, accounts, or data',
            'Upload malware, or content that infringes others\' rights',
            'Reverse engineer or resell the Service except as allowed by law or written agreement',
            'Interfere with the integrity or performance of the Service',
          ]}
        />
      </Section>

      <Section title="6. Imports, exports, and documents">
        <p>
          Spreadsheet imports, PDF/ZIP exports, invoices, and payslips depend on the accuracy of
          Customer Data and mappings you configure. You are responsible for verifying outputs
          before relying on them for payroll, billing, or regulatory purposes.
        </p>
      </Section>

      <Section title="7. Intellectual property">
        <p>
          CarePulse software, branding, and documentation remain our intellectual property (or our
          licensors’). These Terms do not transfer ownership of the software to you. Customer Data
          remains yours.
        </p>
      </Section>

      <Section title="8. Privacy">
        <p>
          Personal data is handled as described in our{' '}
          <Link to="/privacy" className="font-medium text-primary hover:underline">
            Privacy Policy
          </Link>
          . By using the Service you acknowledge that policy.
        </p>
      </Section>

      <Section title="9. Availability and changes">
        <p>
          We aim for reliable availability but do not guarantee uninterrupted access. We may
          modify, suspend, or discontinue features with reasonable notice where practicable. We
          may update these Terms; continued use after the updated date constitutes acceptance
          where permitted by law.
        </p>
      </Section>

      <Section title="10. Disclaimers">
        <p>
          The Service is provided &quot;as is&quot; and &quot;as available&quot; to the fullest
          extent permitted by law. We do not warrant that the Service will be error-free or meet
          every regulatory filing requirement without your own review. Nothing in these Terms
          excludes liability that cannot be excluded under applicable UK law.
        </p>
      </Section>

      <Section title="11. Liability">
        <p>
          To the maximum extent permitted by law, we are not liable for indirect, incidental,
          special, consequential, or lost-profit damages, or for losses arising from inaccurate
          Customer Data, third-party systems, or unauthorised access caused by compromised
          credentials. Our aggregate liability arising from the Service is limited to the fees
          paid for the Service in the twelve (12) months before the claim (or £100 if no fees
          apply), except where liability cannot be limited by law.
        </p>
      </Section>

      <Section title="12. Suspension and termination">
        <p>
          We may suspend or terminate access for breach of these Terms, non-payment (where
          applicable), or risk to the Service or other users. Your organisation may stop using the
          Service at any time subject to any separate commercial agreement.
        </p>
      </Section>

      <Section title="13. Governing law">
        <p>
          These Terms are governed by the laws of England and Wales. Courts of England and Wales
          have exclusive jurisdiction, except where mandatory consumer or other protections
          require otherwise (which is not expected for this B2B Service).
        </p>
      </Section>

      <Section title="14. Contact">
        <p>
          For questions about these Terms, contact your CarePulse administrator or visit{' '}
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
