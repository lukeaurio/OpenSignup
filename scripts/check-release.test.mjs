import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('container publication stops on push failure or a stale branch', () => {
  const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
  const step = workflow.split('      - name: Publish the tested image and report its digest\n')[1];
  assert.ok(step);
  assert.match(step.split('        run: |\n')[0], /        shell: bash\n/);
  const script = step
    .split('        run: |\n')[1]
    .split('\n  chart:')[0]
    .split('\n')
    .map((line) => line.replace(/^          /, ''))
    .join('\n');
  const dir = mkdtempSync(join(tmpdir(), 'release-check-'));
  try {
    writeFileSync(
      join(dir, 'docker'),
      `#!/usr/bin/env bash
echo "$*" >> "$CALLS"
if [[ "$1" == push && "$2" == "$FAIL_TAG" ]]; then exit 1; fi
if [[ "$1" == push ]]; then echo "digest: sha256:$(printf '%064d' 1) size: 123"; fi
`,
      { mode: 0o755 },
    );
    writeFileSync(
      join(dir, 'curl'),
      `#!/usr/bin/env bash
count=$(cat "$COUNT")
count=$((count + 1))
echo "$count" > "$COUNT"
if [[ "\${CHANGE_AT:-0}" -le "$count" && "\${CHANGE_AT:-0}" -gt 0 ]]; then HEAD_SHA=changed; fi
printf '{"sha":"%s"}' "$HEAD_SHA"
`,
      { mode: 0o755 },
    );
    const sha = 'a'.repeat(40);
    const tags = [
      'ghcr.io/owner/repo:sha-test',
      'ghcr.io/owner/repo:edge',
      'ghcr.io/owner/repo:latest',
    ];
    const run = (extra = {}) => {
      writeFileSync(join(dir, 'calls'), '');
      writeFileSync(join(dir, 'count'), '0');
      const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH}`,
          CONFIG: JSON.stringify({ tags }),
          DEFAULT_BRANCH: 'main',
          GH_TOKEN: 'test',
          GITHUB_REF_TYPE: 'branch',
          GITHUB_REPOSITORY: 'owner/repo',
          GITHUB_API_URL: 'https://example.invalid',
          GITHUB_SHA: sha,
          HEAD_SHA: sha,
          RUNNER_TEMP: dir,
          GITHUB_OUTPUT: join(dir, 'output'),
          GITHUB_STEP_SUMMARY: join(dir, 'summary'),
          CALLS: join(dir, 'calls'),
          COUNT: join(dir, 'count'),
          ...extra,
        },
      });
      return { result, calls: readFileSync(join(dir, 'calls'), 'utf8') };
    };
    for (const tag of tags) {
      const { result, calls } = run({ FAIL_TAG: tag });
      assert.notEqual(result.status, 0, `failed push ${tag} must fail the step`);
      assert.ok(calls.includes(`push ${tag}\n`));
      assert.doesNotMatch(calls, new RegExp(`push ${tags[tags.indexOf(tag) + 1]}\\n`));
    }
    const stale = run({ HEAD_SHA: 'b'.repeat(40) });
    assert.notEqual(stale.result.status, 0);
    assert.equal(stale.calls, '');
    const moved = run({ CHANGE_AT: '3' });
    assert.notEqual(moved.result.status, 0);
    assert.ok(moved.calls.includes('push ghcr.io/owner/repo:edge\n'));
    assert.ok(!moved.calls.includes('push ghcr.io/owner/repo:latest\n'));
    const stable = run({
      GITHUB_REF_TYPE: 'tag',
      CONFIG: JSON.stringify({ tags: ['ghcr.io/owner/repo:1.2.3'] }),
      FAIL_TAG: 'ghcr.io/owner/repo:1.2.3',
    });
    assert.notEqual(stable.result.status, 0);
    assert.ok(stable.calls.includes('push ghcr.io/owner/repo:1.2.3\n'));
    const success = run();
    assert.equal(success.result.status, 0, success.result.stderr);
    assert.match(readFileSync(join(dir, 'output'), 'utf8'), /digest=sha256:0{63}1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
