import { createHash } from 'node:crypto';
import { addressOf, type EmailMessage, type EmailResult, type EmailTransport } from './transport';

export class ResendTransport implements EmailTransport {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(msg: EmailMessage): Promise<EmailResult> {
    const body = JSON.stringify({
      from: addressOf(msg.from) ?? this.from,
      to: [msg.to],
      reply_to: addressOf(msg.replyTo),
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      headers: msg.headers,
    });
    // Resend rejects a reused key with a different body; changed content must remain retryable.
    const idempotencyKey = msg.idempotencyKey
      ? `${msg.idempotencyKey}/${createHash('sha256').update(body).digest('hex')}`
      : undefined;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(30_000),
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`resend send failed (${res.status}): ${body}`);
    }
    const json = (await res.json()) as { id: string };
    return { id: json.id, transport: 'resend' };
  }
}
