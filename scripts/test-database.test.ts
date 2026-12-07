import { describe, expect, it } from 'vitest';
import { validateTestDatabase } from '../tests/config/test-database';

const testUrl = 'postgres://tester:password@localhost:5433/signup_test';

describe('test database safety', () => {
  it('requires an explicit PostgreSQL URL for a test-named database', () => {
    expect(() => validateTestDatabase(undefined, [])).toThrow(/TEST_DATABASE_URL/);
    expect(() => validateTestDatabase('postgres://localhost/signup', [])).toThrow(/_test/);
    expect(() => validateTestDatabase('https://localhost/signup_test', [])).toThrow(/Database URL/);
    expect(() => validateTestDatabase(`${testUrl}?host=production`, [])).toThrow(/parameters/);
    expect(validateTestDatabase(testUrl, ['postgres://localhost/signup'])).toBe(testUrl);
  });

  it('rejects the same database name even with different credentials or hosts', () => {
    expect(() =>
      validateTestDatabase(testUrl, ['postgres://other:secret@production:5432/signup_test']),
    ).toThrow(/different database/);
    expect(() => validateTestDatabase(testUrl, ['postgres://localhost/SIGNUP_TEST'])).toThrow(
      /different database/,
    );
    expect(() =>
      validateTestDatabase(testUrl, [
        'postgres://localhost/other',
        'postgres://localhost/signup_test',
      ]),
    ).toThrow(/different database/);
  });
});
