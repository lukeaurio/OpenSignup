/**
 * What the worker's emails to a participant about a slot they hold (the
 * reminder and the slot-change email) share: loading the commitment the job
 * names and logging why it was skipped, the links every such email carries,
 * and sending it, with the activity row that records it went out or was
 * refused for good.
 */
import { createHash } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import type { Db, Queryable } from '@/db/client';
import { recordActivity } from '@/lib/activity';
import { isPermanentSendFailure } from '@/email/send-error';
import { log } from '@/lib/log';
import { reminderUnsubscribePostUrl, reminderUnsubscribeUrl } from '@/lib/links';
import { editTokenFor } from '@/lib/token';
import { reminderOptOutTokenFor } from '@/services/reminder-optout';
import {
  commitmentEmailProps,
  loadCommitmentRow,
  type CommitmentRow,
} from '@/email/commitment-row';
import { allOf, moveOfSlot, skipReasons } from './notify-rules';

/** Serialize both queues without locking signup or commitment rows. Busy jobs retry. */
export async function withCommitmentEmailLock(
  db: Db,
  commitmentId: string,
  run: (db: Queryable) => Promise<void>,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [lock] = await tx.execute<{ acquired: boolean }>(
      sql`select pg_try_advisory_xact_lock(hashtextextended(${`worker-email:${commitmentId}`}, 0)) as acquired`,
    );
    if (!lock?.acquired) throw new Error('commitment email lock busy; retrying');
    await run(tx);
  });
}

/** Latest move distinguishes a later return to a previously emailed time. */
export async function workerEmailKey(
  db: Queryable,
  row: CommitmentRow,
  slotAt: Date,
  event: string,
) {
  const [move] = await db.execute<{ id: string }>(sql`
    SELECT m.id FROM activity m
    WHERE ${moveOfSlot(sql`${row.signup.id}`, sql`${row.slot.id}`)}
    ORDER BY m.occurred_at DESC, m.id DESC LIMIT 1
  `);
  const identity = JSON.stringify([
    event,
    row.commitment.id,
    slotAt.toISOString(),
    move?.id ?? null,
  ]);
  return `worker-email/${createHash('sha256').update(identity).digest('hex')}`;
}

/**
 * The commitment as it is now, if it still passes every rule in `rules`,
 * with the email and slot time the rules guarantee. Otherwise logs
 * `messages.notFound` when there is no such commitment, or
 * `messages.notDue` with the names of the rules it fails, and returns nothing.
 */
export async function loadDueRow(
  db: Queryable,
  commitmentId: string,
  rules: Record<string, SQL>,
  messages: { notFound: string; notDue: string },
): Promise<{ row: CommitmentRow; to: string; slotAt: Date } | undefined> {
  const row = await loadCommitmentRow(db, commitmentId, allOf(rules));
  if (!row) {
    const reasons = await skipReasons(db, commitmentId, rules);
    if (reasons === null) {
      log.warn({ commitmentId }, messages.notFound);
    } else {
      log.info({ commitmentId, reasons }, messages.notDue);
    }
    return undefined;
  }
  // The rules require an email and a slot time, so this only narrows the types.
  const to = row.participant.email;
  const slotAt = row.slot.slotAt;
  if (to === null || slotAt === null) return undefined;
  return { row, to, slotAt };
}

/**
 * The props every worker email to a participant shares, in its signup's
 * language, and the one-click unsubscribe target for its headers. One opt-out
 * link serves both emails, so one unsubscribe silences both.
 */
export async function workerEmailParts(db: Queryable, row: CommitmentRow) {
  const optOutToken = reminderOptOutTokenFor(row.participant.id);
  return {
    props: {
      // Edit tokens are HMAC(secret, commitment_id), so the job can re-derive
      // the participant's own link without storing anything recoverable.
      ...(await commitmentEmailProps(db, row, editTokenFor(row.commitment.id))),
      unsubscribeUrl: reminderUnsubscribeUrl(row.signup.slug, row.participant.id, optOutToken),
    },
    unsubscribePostUrl: reminderUnsubscribePostUrl(row.participant.id, optOutToken),
  };
}

type WorkerEmailEvents =
  | { sent: 'reminder.sent'; refused: 'reminder.refused' }
  | { sent: 'slot.change_sent'; refused: 'slot.change_refused' };

/**
 * Sends the email with `send`, then records `events.sent` for the slot time it
 * named: the row the jobs' own checks find before sending again.
 *
 * A send the mail server or Resend refused for good, for this address
 * (`isPermanentSendFailure`), records `events.refused` for that time instead
 * and returns, so the job isn't retried and the scans stop picking the
 * commitment for that time, as they would after a sent email. Sending again
 * would only be refused again, every scan until the slot passed, and that
 * costs the instance its standing with its mail relay. Any other failure
 * rejects as before, and the job retries: an outage delays the email rather
 * than losing it.
 * Resend keys expire after 24 hours. SMTP acceptance or a failed activity
 * write can leave delivery uncertain; retrying may send a duplicate.
 */
export async function sendWorkerEmail(
  db: Queryable,
  row: CommitmentRow,
  slotAt: Date,
  events: WorkerEmailEvents,
  send: () => Promise<unknown>,
): Promise<void> {
  try {
    await send();
  } catch (err) {
    if (!isPermanentSendFailure(err)) throw err;
    // `err` is send()'s copy, cleaned of the address (see sendScrubbed).
    log.warn(
      { commitmentId: row.commitment.id, eventType: events.refused, err },
      'email refused for good; not sending it again for this slot time',
    );
    await recordWorkerEmail(db, row, events.refused, slotAt);
    return;
  }
  await recordWorkerEmail(db, row, events.sent, slotAt);
}

async function recordWorkerEmail(
  db: Queryable,
  row: CommitmentRow,
  eventType: WorkerEmailEvents['sent'] | WorkerEmailEvents['refused'],
  slotAt: Date,
): Promise<void> {
  await recordActivity(db, {
    signupId: row.signup.id,
    workspaceId: row.signup.workspaceId,
    actor: { actorId: null, actorType: 'system' },
    eventType,
    payload: {
      commitmentId: row.commitment.id,
      participantId: row.participant.id,
      channel: 'email',
      slotAt: slotAt.toISOString(),
    },
  });
}
