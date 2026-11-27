import assert from 'node:assert/strict';
import { test } from 'node:test';
import { containerConfig } from './container-config.mjs';

const env = {
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REPOSITORY: 'ExampleOrg/OpenSignup',
  GITHUB_SHA: 'a'.repeat(40),
  GITHUB_REF: 'refs/heads/trunk',
  DEFAULT_BRANCH: 'trunk',
  NEXT_PUBLIC_INSTANCE_NAME: 'Example signups',
  NEXT_PUBLIC_SUPPORT_EMAIL: 'support@example.com',
  NEXT_PUBLIC_GOVERNING_LAW: 'Example jurisdiction',
  NEXT_PUBLIC_APP_URL: 'https://signups.example.com',
};
const image = 'ghcr.io/exampleorg/opensignup';

test('default branch uses the fork package, latest, edge and full SHA', () => {
  const config = containerConfig(env);
  assert.equal(config.publish, true);
  assert.deepEqual(config.tags, [
    `${image}:sha-${env.GITHUB_SHA}`,
    `${image}:edge`,
    `${image}:latest`,
  ]);
  assert.ok(
    config.buildArgs.includes(
      `NEXT_PUBLIC_SOURCE_URL=https://github.com/ExampleOrg/OpenSignup/tree/${env.GITHUB_SHA}`,
    ),
  );
  assert.ok(config.buildArgs.includes('NEXT_PUBLIC_OPERATOR_NAME='));
});

test('stable tag and manual tag runs use version and SHA without moving the branch tags', () => {
  for (const event of ['push', 'workflow_dispatch']) {
    const config = containerConfig({
      ...env,
      GITHUB_EVENT_NAME: event,
      GITHUB_REF: 'refs/tags/v1.2.3',
    });
    assert.deepEqual(config.tags, [`${image}:sha-${env.GITHUB_SHA}`, `${image}:1.2.3`]);
  }
  assert.equal(containerConfig({ ...env, GITHUB_EVENT_NAME: 'workflow_dispatch' }).publish, true);
});

test('PRs cannot publish or use repository branding, even with a tag-shaped ref', () => {
  const config = containerConfig({
    GITHUB_REPOSITORY: env.GITHUB_REPOSITORY,
    GITHUB_SHA: env.GITHUB_SHA,
    GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_REF: 'refs/tags/v1.2.3',
    NEXT_PUBLIC_INSTANCE_NAME: 'Do not bake this into PRs',
    NEXT_PUBLIC_SOURCE_URL: 'https://wrong.example.com',
  });
  assert.equal(config.publish, false);
  assert.deepEqual(config.tags, []);
  assert.ok(config.buildArgs.includes('NEXT_PUBLIC_INSTANCE_NAME=OpenSignup (CI)'));
  assert.ok(!config.buildArgs.includes('wrong.example.com'));
});

test('an unconfigured repository smoke-tests default branch pushes without publishing', () => {
  const unconfigured = Object.fromEntries(
    Object.entries(env).filter(([key]) => !key.startsWith('NEXT_PUBLIC_')),
  );
  const config = containerConfig(unconfigured);
  assert.equal(config.publish, false);
  assert.deepEqual(config.tags, []);
  assert.ok(config.buildArgs.includes('NEXT_PUBLIC_INSTANCE_NAME=OpenSignup (CI)'));
  assert.throws(
    () => containerConfig({ ...unconfigured, GITHUB_EVENT_NAME: 'workflow_dispatch' }),
    /NEXT_PUBLIC_INSTANCE_NAME/,
  );
  assert.throws(
    () => containerConfig({ ...unconfigured, GITHUB_REF: 'refs/tags/v1.2.3' }),
    /NEXT_PUBLIC_INSTANCE_NAME/,
  );
});

test('nondefault branches, prereleases and malformed release tags cannot publish', () => {
  for (const ref of [
    'refs/heads/feature',
    'refs/tags/v1.2',
    'refs/tags/v1.2.3-rc.1',
    'refs/tags/v01.2.3',
    'refs/tags/v1.2.3\n',
  ]) {
    assert.throws(() => containerConfig({ ...env, GITHUB_REF: ref }), /Publish only/);
  }
  assert.throws(() => containerConfig({ ...env, DEFAULT_BRANCH: '' }), /Publish only/);
});

test('publication requires every branding variable and rejects unsafe values', () => {
  for (const key of [
    'NEXT_PUBLIC_INSTANCE_NAME',
    'NEXT_PUBLIC_SUPPORT_EMAIL',
    'NEXT_PUBLIC_GOVERNING_LAW',
    'NEXT_PUBLIC_APP_URL',
  ]) {
    for (const value of [undefined, '', '   ']) {
      assert.throws(() => containerConfig({ ...env, [key]: value }), new RegExp(key));
    }
  }
  for (const [key, value] of [
    ['NEXT_PUBLIC_SUPPORT_EMAIL', 'not-an-email'],
    ['NEXT_PUBLIC_APP_URL', 'not-a-url'],
    ['NEXT_PUBLIC_APP_URL', 'ftp://example.com'],
    ['NEXT_PUBLIC_SOURCE_URL', 'http://example.com'],
    ['NEXT_PUBLIC_SOURCE_URL', 'https://user:password@example.com'],
    ['NEXT_PUBLIC_INSTANCE_NAME', 'Example\nGIT_COMMIT_SHA=bad'],
    ['GITHUB_REPOSITORY', 'not/a/repository'],
    ['GITHUB_REPOSITORY', 'owner/repo\n'],
    ['GITHUB_SHA', 'short'],
    ['GITHUB_SHA', `${env.GITHUB_SHA}\n`],
    ['GITHUB_EVENT_NAME', 'pull_request_target'],
  ]) {
    assert.throws(() => containerConfig({ ...env, [key]: value }));
  }
});

test('explicit source and operator variables are trimmed and preserved', () => {
  const config = containerConfig({
    ...env,
    NEXT_PUBLIC_SOURCE_URL: ' https://source.example.com/release ',
    NEXT_PUBLIC_OPERATOR_NAME: ' Example operator ',
  });
  assert.ok(config.buildArgs.includes('NEXT_PUBLIC_SOURCE_URL=https://source.example.com/release'));
  assert.ok(config.buildArgs.includes('NEXT_PUBLIC_OPERATOR_NAME=Example operator'));
});
