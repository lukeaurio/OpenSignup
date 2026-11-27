import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function containerConfig(env) {
  const { GITHUB_REPOSITORY: repository, GITHUB_SHA: sha, GITHUB_REF: ref } = env;
  if (
    repository?.trim() !== repository ||
    !/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(repository ?? '')
  ) {
    throw new Error('GITHUB_REPOSITORY must be owner/repository');
  }
  if (sha?.length !== 40 || !/^[a-f0-9]{40}$/.test(sha)) {
    throw new Error('GITHUB_SHA must be a full commit SHA');
  }
  const pullRequest = env.GITHUB_EVENT_NAME === 'pull_request';
  if (!['pull_request', 'push', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME)) {
    throw new Error('Unsupported container build event');
  }
  const version = /^refs\/tags\/v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(ref ?? '');
  const stableVersion = version && version[0] === ref ? version.slice(1).join('.') : null;
  const defaultBranch = env.DEFAULT_BRANCH;
  if (!pullRequest && !stableVersion && (!defaultBranch || ref !== `refs/heads/${defaultBranch}`)) {
    throw new Error('Publish only from the default branch or a stable vX.Y.Z tag');
  }

  const branding = Object.fromEntries(
    [
      'NEXT_PUBLIC_INSTANCE_NAME',
      'NEXT_PUBLIC_SUPPORT_EMAIL',
      'NEXT_PUBLIC_GOVERNING_LAW',
      'NEXT_PUBLIC_APP_URL',
      'NEXT_PUBLIC_OPERATOR_NAME',
      'NEXT_PUBLIC_SOURCE_URL',
    ].map((key) => [key, env[key]?.trim() ?? '']),
  );
  // Keep ordinary CI green in repositories that haven't opted into publishing.
  const publish =
    !pullRequest &&
    (Boolean(stableVersion) ||
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' ||
      Object.values(branding).some(Boolean));
  const image = `ghcr.io/${repository.toLowerCase()}`;
  const values = publish
    ? branding
    : {
        NEXT_PUBLIC_INSTANCE_NAME: 'OpenSignup (CI)',
        NEXT_PUBLIC_SUPPORT_EMAIL: 'ci@example.com',
        NEXT_PUBLIC_GOVERNING_LAW: 'CI placeholder jurisdiction (not for deployment)',
        NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
        NEXT_PUBLIC_OPERATOR_NAME: '',
      };
  values.NEXT_PUBLIC_SOURCE_URL ||= `https://github.com/${repository}/tree/${sha}`;
  for (const [key, value] of Object.entries(values)) {
    if (!value && key !== 'NEXT_PUBLIC_OPERATOR_NAME') {
      throw new Error(`Set repository variable ${key} before publishing`);
    }
    if (/[\u0000-\u001f\u007f]/.test(value)) {
      throw new Error(`${key} must be a single line without control characters`);
    }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.NEXT_PUBLIC_SUPPORT_EMAIL)) {
    throw new Error('NEXT_PUBLIC_SUPPORT_EMAIL must be an email address');
  }
  for (const key of ['NEXT_PUBLIC_SOURCE_URL', 'NEXT_PUBLIC_APP_URL']) {
    let url;
    try {
      url = new URL(values[key]);
    } catch {
      throw new Error(`${key} must be an absolute HTTP(S) URL`);
    }
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      (key === 'NEXT_PUBLIC_SOURCE_URL' && url.protocol !== 'https:') ||
      url.username ||
      url.password
    ) {
      throw new Error(
        `${key} must use ${key === 'NEXT_PUBLIC_SOURCE_URL' ? 'HTTPS' : 'HTTP(S)'} without credentials`,
      );
    }
  }
  return {
    publish,
    tags: !publish
      ? []
      : [
          `${image}:sha-${sha}`,
          ...(stableVersion ? [`${image}:${stableVersion}`] : [`${image}:edge`, `${image}:latest`]),
        ],
    buildArgs: Object.entries({ ...values, GIT_COMMIT_SHA: sha })
      .map(([key, value]) => `${key}=${value}`)
      .join('\n'),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const config = containerConfig(process.env);
    if (!process.env.GITHUB_OUTPUT) throw new Error('GITHUB_OUTPUT is required');
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `config=${JSON.stringify(config)}\npublish=${config.publish}\n`,
    );
  } catch (error) {
    console.error(`Container configuration failed: ${error.message}`);
    process.exitCode = 1;
  }
}
