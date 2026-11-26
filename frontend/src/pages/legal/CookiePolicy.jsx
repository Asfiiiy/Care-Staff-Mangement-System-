import { Link } from 'react-router-dom';
import LegalDoc, { List, Section } from '../../components/legal/LegalDoc';

const UPDATED = '15 September 2026';

export default function CookiePolicy() {
  return (
    <LegalDoc title="Cookie Policy" updated={UPDATED}>
      <p>
        This Cookie Policy explains how CarePulse (&quot;we&quot;, &quot;us&quot;) uses cookies and
        similar technologies on pulse.zeviqai.co.uk (the &quot;Service&quot;).
      </p>
      <p>
        For broader data practices, see our{' '}
        <Link to="/privacy" className="font-medium text-primary hover:underline">
          Privacy Policy
        </Link>
        .
      </p>

      <Section title="1. What are cookies and similar technologies?">
        <p>
          Cookies are small text files stored on your device by a website. CarePulse primarily uses
          browser <strong>localStorage</strong> and <strong>sessionStorage</strong> (similar
          technologies) to keep you signed in and remember preferences. These are not used for
          advertising tracking.
        </p>
      </Section>

      <Section title="2. How we use them">
        <p>We use essential / functional storage only, including:</p>
        <List
          items={[
            'Authentication tokens (access and refresh JWTs) so you can stay signed in',
            'Remember-me preference (whether tokens are kept in localStorage or sessionStorage)',
            'Cached user profile details needed for the app UI',
            'Interface preferences such as sidebar collapsed state',
          ]}
        />
        <p>
          Without these, core features (login, navigation, role-based screens) would not work
          reliably.
        </p>
      </Section>

      <Section title="3. What we do not use">
        <List
          items={[
            'Third-party advertising or marketing cookies',
            'Google Analytics, Meta Pixel, Hotjar, or similar analytics trackers',
            'Cross-site tracking for advertising networks',
          ]}
        />
      </Section>

      <Section title="4. Cookie / storage table">
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 font-semibold">Name / type</th>
                <th className="px-3 py-2 font-semibold">Purpose</th>
                <th className="px-3 py-2 font-semibold">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="px-3 py-2">Access / refresh tokens</td>
                <td className="px-3 py-2">Keep your session authenticated</td>
                <td className="px-3 py-2">Session or until logout / expiry (remember me)</td>
              </tr>
              <tr>
                <td className="px-3 py-2">User profile cache</td>
                <td className="px-3 py-2">Display name, role, and permissions in the UI</td>
                <td className="px-3 py-2">Until logout or refresh</td>
              </tr>
              <tr>
                <td className="px-3 py-2">Remember-me flag</td>
                <td className="px-3 py-2">Choose local vs session storage for tokens</td>
                <td className="px-3 py-2">Until changed</td>
              </tr>
              <tr>
                <td className="px-3 py-2">Sidebar preference</td>
                <td className="px-3 py-2">Remember collapsed/expanded sidebar</td>
                <td className="px-3 py-2">Until changed</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="5. Managing preferences">
        <p>
          You can clear site data via your browser settings (clear cookies / site data / storage
          for pulse.zeviqai.co.uk). Doing so will sign you out and reset preferences. Because we
          only use essential/functional storage, there is no separate marketing-cookie consent
          banner required for advertising trackers.
        </p>
      </Section>

      <Section title="6. Changes">
        <p>
          We may update this Cookie Policy when our practices change. The &quot;Last updated&quot;
          date will be revised accordingly.
        </p>
      </Section>

      <Section title="7. Contact">
        <p>
          Questions:{' '}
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
