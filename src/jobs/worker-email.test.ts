import { describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import type { Db } from '@/db/client';
import type { CommitmentRow } from '@/email/commitment-row';
import { sendWorkerEmail, withCommitmentEmailLock, workerEmailKey } from './worker-email';

const recordActivity = vi.hoisted(() => vi.fn());
vi.mock('@/lib/activity', () => ({ recordActivity }));

describe('worker email coordination', () => {
  it('rejects a competing job and releases the lock after the first send', async () => {
    let locked = false;
    const queries: string[] = [];
    const transaction = vi.fn(async (run: (tx: unknown) => Promise<void>) => {
      let acquired = false;
      const tx = {
        execute: async (query: SQL) => {
          queries.push(new PgDialect().sqlToQuery(query).sql);
          if (locked) return [{ acquired: false }];
          acquired = locked = true;
          return [{ acquired: true }];
        },
      };
      try {
        await run(tx);
      } finally {
        if (acquired) locked = false;
      }
    });
    const db = { transaction } as unknown as Db;
    let finish!: () => void;
    let entered!: () => void;
    const started = new Promise<void>((resolve) => (entered = resolve));
    const wait = new Promise<void>((resolve) => (finish = resolve));
    const first = withCommitmentEmailLock(db, 'com_1', async (lockedDb) => {
      expect(lockedDb).toHaveProperty('execute');
      entered();
      await wait;
    });
    await started;
    await expect(withCommitmentEmailLock(db, 'com_1', async () => {})).rejects.toThrow('lock busy');
    finish();
    await first;
    expect(locked).toBe(false);
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(queries).toHaveLength(2);
    expect(queries.every((query) => query.includes('pg_try_advisory_xact_lock'))).toBe(true);
  });

  it('unlocks after a failed send', async () => {
    const tx = { execute: vi.fn(async () => [{ acquired: true }]) };
    const transaction = vi.fn(async (run: (tx: unknown) => Promise<void>) => run(tx));
    const db = { transaction } as unknown as Db;
    await expect(
      withCommitmentEmailLock(db, 'com_1', async () => {
        throw new Error('send failed');
      }),
    ).rejects.toThrow('send failed');
    expect(tx.execute).toHaveBeenCalledOnce();
    expect(transaction).toHaveBeenCalledOnce();
  });

  it('keeps retry keys stable but distinguishes later moves and different emails', async () => {
    let move = 'move_1';
    const db = { execute: async () => [{ id: move }] } as unknown as Db;
    const row = {
      signup: { id: 's' },
      slot: { id: 'slot' },
      commitment: { id: 'c' },
    } as CommitmentRow;
    const time = new Date('2030-01-01T12:00:00Z');
    const key = await workerEmailKey(db, row, time, 'slot-change');
    expect(await workerEmailKey(db, row, time, 'slot-change')).toBe(key);
    expect(await workerEmailKey(db, row, time, 'reminder')).not.toBe(key);
    move = 'move_2';
    expect(await workerEmailKey(db, row, time, 'slot-change')).not.toBe(key);
  });

  it('propagates a failed activity write so the job retries', async () => {
    recordActivity
      .mockRejectedValueOnce(new Error('database unavailable'))
      .mockResolvedValueOnce(undefined);
    const row = {
      signup: { id: 's', workspaceId: 'w' },
      commitment: { id: 'c' },
      participant: { id: 'p' },
    } as CommitmentRow;
    const send = vi.fn().mockResolvedValue(undefined);
    const events = { sent: 'reminder.sent', refused: 'reminder.refused' } as const;
    const db = {} as Db;
    const time = new Date('2030-01-01T12:00:00Z');
    await expect(sendWorkerEmail(db, row, time, events, send)).rejects.toThrow(
      'database unavailable',
    );
    await sendWorkerEmail(db, row, time, events, send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(recordActivity).toHaveBeenCalledTimes(2);
  });
});
