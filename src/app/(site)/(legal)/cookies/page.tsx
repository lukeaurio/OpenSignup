import type { Metadata } from 'next';
import Link from 'next/link';
import { SESSION_MAX_AGE_DAYS } from '@/auth/session-lifetime';
import { PREFILL_KEY } from '@/app/s/[slug]/prefill-key';
import { AI_DRAFT_WARNINGS_KEY_PREFIX } from '@/components/magic-compose/ai-draft-warnings';
import { COMMIT_COOKIE_NAME } from '@/lib/returning-participant';
import { OAUTH_COOKIES } from '@/oauth/config';
import { pageMetadata } from '@/lib/seo';
import { INSTANCE_NAME } from '@/lib/site-config';
import {
  COMMIT_COOKIE_AFTER_SLOT,
  COMMIT_COOKIE_MAX,
  COMMIT_COOKIE_MIN,
  OAUTH_SESSION_LIFETIME,
  CONNECTION_REQUEST_LIFETIME,
} from '@/lib/lifetimes';
import { LegalHeader } from '../legal-header';

/** When this page's text last changed, as YYYY-MM-DD. */
const PAGE_UPDATED = '2026-12-03';

export const metadata: Metadata = pageMetadata({
  path: '/cookies',
  title: 'Cookies',
  description: `The cookies and browser storage ${INSTANCE_NAME} uses, what they are for, and how long they last.`,
  siteName: INSTANCE_NAME,
});

export default function CookiesPage() {
  return (
    <>
      <LegalHeader title="Cookies" updated={PAGE_UPDATED} />

      <section className="space-y-3">
        <p>
          {INSTANCE_NAME} uses cookies to keep organizers signed in, to let people get back to their
          own sign-ups, and to connect apps. It uses no advertising cookies, and none that track you
          across other sites. If you sign in with another provider, such as Google, that provider
          may set its own cookies on its own site.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">Cookies we set</h2>
        <div className="overflow-hidden rounded-lg border border-surface-sunk">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-raised text-ink-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Cookie</th>
                <th className="px-4 py-3 font-medium">What they do</th>
                <th className="px-4 py-3 font-medium">How long</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-sunk">
              <tr>
                <td className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere] sm:[overflow-wrap:normal]">
                  authjs.session-token (or __Secure-authjs.session-token over HTTPS)
                </td>
                <td className="px-4 py-3">Keeps organizers signed in after they sign in.</td>
                <td className="px-4 py-3">{SESSION_MAX_AGE_DAYS} days from when you sign in</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere] sm:[overflow-wrap:normal]">
                  authjs.csrf-token (__Host-authjs.csrf-token over HTTPS)
                </td>
                <td className="px-4 py-3">
                  Prevents cross-site request forgery on the sign-in form.
                </td>
                <td className="px-4 py-3">Short-lived</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere] sm:[overflow-wrap:normal]">
                  authjs.callback-url (__Secure-authjs.callback-url over HTTPS)
                </td>
                <td className="px-4 py-3">
                  Remembers where to return you after a successful magic-link sign-in.
                </td>
                <td className="px-4 py-3">Short-lived</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere] sm:[overflow-wrap:normal]">
                  authjs.pkce.code_verifier (__Secure-authjs.pkce.code_verifier over HTTPS)
                </td>
                <td className="px-4 py-3">
                  Checks that a Google sign-in finishing here is the one this browser started. Set
                  only if this site has Google sign-in turned on and you use it.
                </td>
                <td className="px-4 py-3">15 minutes</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere] sm:[overflow-wrap:normal]">
                  {COMMIT_COOKIE_NAME}
                </td>
                <td className="px-4 py-3">
                  Keeps the private link to change or cancel each slot a participant signed up for,
                  so they can come back from the same browser without finding the link again,
                  whether or not they gave an email. Also lets the signup page check whether this
                  browser can see shared notes. <code>httpOnly</code>; not readable from JavaScript.
                </td>
                <td className="px-4 py-3">
                  {COMMIT_COOKIE_MIN}, or until {COMMIT_COOKIE_AFTER_SLOT} after the latest slot it
                  holds if that is later (at most {COMMIT_COOKIE_MAX})
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere] sm:[overflow-wrap:normal]">
                  {OAUTH_COOKIES.session}
                </td>
                <td className="px-4 py-3">
                  Records which organizer is signed in while connecting an app or AI assistant to
                  their account. Sent only to the connection endpoints under <code>/api/oauth</code>
                  .
                </td>
                <td className="px-4 py-3">{OAUTH_SESSION_LIFETIME}</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere] sm:[overflow-wrap:normal]">
                  {OAUTH_COOKIES.interaction}
                </td>
                <td className="px-4 py-3">
                  Ties a pending connection request to the browser that started it, so only that
                  browser can approve it.
                </td>
                <td className="px-4 py-3">{CONNECTION_REQUEST_LIFETIME}</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono text-xs [overflow-wrap:anywhere] sm:[overflow-wrap:normal]">
                  {OAUTH_COOKIES.resume}
                </td>
                <td className="px-4 py-3">
                  Carries your allow-or-decline answer back to finish (or cancel) the connection.
                </td>
                <td className="px-4 py-3">{CONNECTION_REQUEST_LIFETIME}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">Other storage in your browser</h2>
        <p>
          When you choose a light or dark appearance, your choice is saved in your browser&apos;s
          local storage under the key <code>color-mode</code>. It is not sent to the server and
          stays until you clear this site&apos;s data in your browser. Public signup pages use the
          appearance chosen by their organizer instead.
        </p>
        <p>
          After you sign up for a slot, the sign-up form saves the name and email address you
          entered in your browser&apos;s local storage, under the key <code>{PREFILL_KEY}</code>,
          and uses it to fill in the form the next time you sign up for anything on {INSTANCE_NAME}.
          It is not a cookie and is not sent to us on its own; we only see it when you send the form
          again. It has no expiry: it stays until you clear this site&apos;s data in your browser,
          and each sign-up updates it. On a shared or public computer, the next person to sign up
          for anything on {INSTANCE_NAME} in the same browser will see your name and email address
          filled in, so clear this site&apos;s data when you have finished.
        </p>
        <p>
          While an organizer reviews an AI-drafted signup, the browser tab also keeps that
          draft&apos;s warnings under <code>{AI_DRAFT_WARNINGS_KEY_PREFIX}</code> until the tab is
          closed.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">Related</h2>
        <p>
          See the{' '}
          <Link href="/privacy" className="text-brand underline">
            privacy policy
          </Link>{' '}
          for what data we keep and how to ask for a copy or deletion.
        </p>
      </section>
    </>
  );
}
