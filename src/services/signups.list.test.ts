import { getTableColumns } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/client';
import { signups } from '@/db/schema/signups';
import { unitContext } from '@/mcp/testing/fixtures';
import { listSignupsForWorkspace } from './signups';

describe('workspace signup list projection', () => {
  it('selects every signup column but removes banner strings in SQL', async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
    };
    const select = vi.fn().mockReturnValue(chain);
    const ctx = unitContext();
    await listSignupsForWorkspace({ select } as unknown as Db, ctx.actor, 'ws_1');
    const columns = select.mock.calls[0]![0];
    expect(Object.keys(columns)).toEqual(Object.keys(getTableColumns(signups)));
    const query = new PgDialect().sqlToQuery(columns.settings).sql;
    expect(query).toContain('jsonb_typeof(');
    expect(query).toContain("->'theme'->'banner') = 'string'");
    expect(query).toContain(`"signups"."settings" #- '{theme,banner}'`);
    expect(query).toContain('else "signups"."settings"');
  });
});
