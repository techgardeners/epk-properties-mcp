import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { findPropertyExplorerResource } from './check-public.mjs';

function resource(overrides = {}) {
  return {
    name: 'epk-property-explorer',
    uri: 'ui://widget/epk-property-explorer.v7.html',
    mimeType: 'text/html;profile=mcp-app',
    ...overrides,
  };
}

test('accepts the deployed and future versioned MCP App resource', () => {
  for (const uri of [
    'ui://widget/epk-property-explorer.v7.html',
    'ui://widget/epk-property-explorer.v42.html',
  ]) {
    assert.deepEqual(findPropertyExplorerResource([resource({ uri })]), resource({ uri }));
  }
});

test('rejects an unversioned or malformed MCP App resource', () => {
  for (const uri of [
    'ui://widget/epk-property-explorer.html',
    'ui://widget/epk-property-explorer.v0.html',
    'ui://widget/epk-property-explorer.latest.html',
  ]) {
    assert.equal(findPropertyExplorerResource([resource({ uri })]), undefined);
  }
});

test('rejects the wrong resource identity or MIME type', () => {
  assert.equal(findPropertyExplorerResource([resource({ name: 'another-app' })]), undefined);
  assert.equal(findPropertyExplorerResource([resource({ mimeType: 'text/html' })]), undefined);
  assert.equal(findPropertyExplorerResource(undefined), undefined);
});

test('keeps public repository version metadata aligned', async () => {
  const manifest = JSON.parse(await readFile(new URL('../server.json', import.meta.url), 'utf8'));
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

  assert.ok(readme.includes('Current public release: `' + manifest.version + '`.'));
});
