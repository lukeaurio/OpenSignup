import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = (name: string) => readFileSync(`src/db/migrations/${name}.sql`, 'utf8');

describe('legacy upgrade migration safeguards', () => {
  it('checks and locks both legacy tables before 0001 changes the schema', () => {
    const sql = migration('0001_lively_star_brand');
    expect(sql).toMatch(/LOCK TABLE "slots", "slot_groups" IN ACCESS EXCLUSIVE MODE/);
    expect(sql).toMatch(
      /EXISTS \(SELECT 1 FROM "slots"\) OR EXISTS \(SELECT 1 FROM "slot_groups"\)/,
    );
    expect(sql.indexOf('RAISE EXCEPTION')).toBeLessThan(sql.indexOf('CREATE TABLE'));
    expect(sql).not.toMatch(/DELETE\s+FROM/i);
  });

  it('locks and checks lowercase collisions before the repeatable email update', () => {
    const sql = migration('0019_normalize_organizer_emails');
    expect(sql).toMatch(/LOCK TABLE "organizers" IN SHARE ROW EXCLUSIVE MODE/);
    expect(sql).toMatch(/GROUP BY lower\("email"\)\s+HAVING count\(\*\) > 1/);
    expect(sql.indexOf('RAISE EXCEPTION')).toBeLessThan(sql.indexOf('UPDATE "organizers"'));
    expect(sql).toMatch(/WHERE "email" != lower\("email"\)/);
  });
});
