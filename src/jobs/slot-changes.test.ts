import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  loadDueRow: vi.fn(),
  reminderDue: vi.fn(),
  sendWorkerEmail: vi.fn(),
  sendSlotChanged: vi.fn(),
}));

vi.mock('@/db/client', () => ({ getDb: () => ({}) }));
vi.mock('@/email/send', () => ({ sendSlotChanged: mocks.sendSlotChanged }));
vi.mock('./reminders', () => ({ reminderDueForCommitment: mocks.reminderDue }));
vi.mock('./worker-email', () => ({
  withCommitmentEmailLock: async (_db: unknown, _id: string, run: (db: unknown) => Promise<void>) =>
    run({}),
  loadDueRow: mocks.loadDueRow,
  workerEmailParts: async () => ({ props: {}, unsubscribePostUrl: 'https://example.com' }),
  workerEmailKey: async () => 'key',
  sendWorkerEmail: mocks.sendWorkerEmail,
}));

import { sendSlotChangeJob } from './slot-changes';

describe('slot-change job', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadDueRow.mockResolvedValue({ row: {}, to: 'p@example.com', slotAt: new Date() });
  });

  it('defers to a due reminder, then sends a genuine later change', async () => {
    mocks.reminderDue.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await sendSlotChangeJob({ commitmentId: 'c' });
    expect(mocks.sendWorkerEmail).not.toHaveBeenCalled();
    await sendSlotChangeJob({ commitmentId: 'c' });
    expect(mocks.sendWorkerEmail).toHaveBeenCalledOnce();
  });

  it('does not send if the state changed while the job waited', async () => {
    mocks.loadDueRow.mockResolvedValue(undefined);
    await sendSlotChangeJob({ commitmentId: 'c' });
    expect(mocks.reminderDue).not.toHaveBeenCalled();
    expect(mocks.sendWorkerEmail).not.toHaveBeenCalled();
  });

  it('keeps deferring after a transient reminder failure while the reminder remains due', async () => {
    mocks.reminderDue.mockResolvedValue(true);
    await sendSlotChangeJob({ commitmentId: 'c' });
    await sendSlotChangeJob({ commitmentId: 'c' });
    expect(mocks.sendWorkerEmail).not.toHaveBeenCalled();
    mocks.reminderDue.mockResolvedValue(false);
    await sendSlotChangeJob({ commitmentId: 'c' });
    expect(mocks.sendWorkerEmail).toHaveBeenCalledOnce();
  });
});
