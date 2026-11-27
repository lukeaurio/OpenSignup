import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

test('development commands preserve settings, forward arguments and stop on failures', () => {
  const script = resolve('scripts/dev.sh');
  const dir = mkdtempSync(join(tmpdir(), 'signup-dev-'));
  try {
    mkdirSync(join(dir, 'bin'));
    for (const name of ['pnpm', 'docker']) {
      writeFileSync(
        join(dir, 'bin', name),
        `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$CALLS"
if [[ "$*" == "\${FAIL_COMMAND:-}" ]]; then exit 7; fi
`,
        { mode: 0o755 },
      );
    }
    writeFileSync(join(dir, '.env.example'), readFileSync('.env.example'));
    writeFileSync(join(dir, 'package.json'), '{}');
    writeFileSync(join(dir, 'docker-compose.yml'), '');
    const calls = join(dir, 'calls');
    const run = (args, env = {}) => {
      writeFileSync(calls, '');
      const result = spawnSync('bash', [script, ...args], {
        cwd: dir,
        encoding: 'utf8',
        env: { ...process.env, PATH: `${dir}/bin:${process.env.PATH}`, CALLS: calls, ...env },
      });
      return { ...result, calls: readFileSync(calls, 'utf8') };
    };

    assert.equal(run(['setup']).status, 0);
    const settings = readFileSync(join(dir, '.env.local'), 'utf8');
    assert.match(settings, /^AUTH_SECRET=[a-f0-9]{64}$/m);
    assert.match(settings, /^NEXT_PUBLIC_INSTANCE_NAME=OpenSignup \(local\)$/m);
    assert.equal(statSync(join(dir, '.env.local')).mode & 0o777, 0o600);
    writeFileSync(join(dir, '.env.local'), 'AUTH_SECRET=keep-existing-settings\n');
    assert.equal(run(['setup']).status, 0);
    assert.equal(
      readFileSync(join(dir, '.env.local'), 'utf8'),
      'AUTH_SECRET=keep-existing-settings\n',
    );
    assert.equal(run(['db']).calls, 'compose -f docker-compose.yml up --detach --wait db\n');
    assert.equal(run(['compose', 'down']).calls, 'compose -f docker-compose.yml down\n');
    assert.equal(
      run(['docker', 'up', '--build', '-d']).calls,
      'compose -f docker-compose.prod.yml up --build -d\n',
    );
    assert.equal(run(['build']).calls, 'build\nbudgets\n');
    const failed = run(['build'], { FAIL_COMMAND: 'build' });
    assert.equal(failed.status, 7);
    assert.equal(failed.calls, 'build\n');
    assert.equal(run(['check'], { FAIL_COMMAND: 'lint' }).calls, 'lint\n');
    assert.equal(run(['dev']).calls, 'dev\n');
    assert.equal(run(['worker']).calls, 'worker\n');
    assert.equal(run(['migrate']).calls, 'db:migrate\n');
    assert.equal(run(['unknown']).status, 2);
    assert.equal(run(['build', 'unexpected']).status, 2);
    rmSync(join(dir, 'package.json'));
    assert.equal(run(['setup']).status, 1);
    assert.equal(run(['help']).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
