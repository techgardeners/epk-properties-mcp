#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const baseUrl = process.env.MCP_BASE_URL ?? 'https://mcp.epkproperties.com';
const propertyExplorerUriPattern = /^ui:\/\/widget\/epk-property-explorer\.v[1-9]\d*\.html$/;
const propertyExplorerMimeType = 'text/html;profile=mcp-app';
const expectedTools = [
  'fetch',
  'get_guide_section',
  'get_property',
  'search',
  'search_guides',
  'search_properties',
].sort();
const expectedPrompts = ['find-property', 'research-buying-rules'].sort();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function findPropertyExplorerResource(resources) {
  if (!Array.isArray(resources)) return undefined;

  return resources.find(
    (resource) =>
      resource?.name === 'epk-property-explorer' &&
      propertyExplorerUriPattern.test(resource?.uri ?? '') &&
      resource?.mimeType === propertyExplorerMimeType,
  );
}

async function request(path) {
  return fetch(new URL(path, baseUrl), { signal: AbortSignal.timeout(15_000) });
}

async function json(path) {
  const response = await request(path);
  assert(response.status === 200, `${path} returned HTTP ${response.status}`);
  return response.json();
}

async function rpc(method, params = {}) {
  const response = await fetch(new URL('/mcp', baseUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params}),
    signal: AbortSignal.timeout(20_000),
  });
  assert(response.ok, method + ' returned HTTP ' + response.status);
  const body = await response.text();
  const data = response.headers.get('content-type')?.includes('text/event-stream')
    ? body.split('\n').filter(line => line.startsWith('data:')).at(-1)?.slice(5) : body;
  let message;
  try { message = JSON.parse(data); } catch { throw Error('Invalid MCP response'); }
  assert(message.id === 1 && message.result && !message.result.isError, (params.name ?? method) + ' failed');
  return message.result;
}

async function checkCatalog() {
  await rpc('initialize', {protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {name: 'epk-monitor', version: '1'}});
  const {tools} = await rpc('tools/list');
  assert(JSON.stringify(tools.map(t => t.name).sort()) === JSON.stringify(expectedTools), 'Live tool catalog changed');
  assert(tools.every(t => t.annotations?.readOnlyHint === true), 'Unsafe live tool');
  const call = async (name, args) => (await rpc('tools/call', {name, arguments: args})).structuredContent;
  const listings = await call('search_properties', {limit: 1, language: 'es'});
  const home = listings.results[0];
  assert(home?.property_id && listings.total > 0, 'Public property catalog empty');
  const detail = await call('get_property', {property_id: home.property_id, language: 'es'});
  assert(detail.id === home.id && detail.text?.length, 'Property detail mismatch');
  const guides = await call('search_guides', {query: 'Panama', language: 'en', country: 'PTY', limit: 1});
  const guide = guides.results[0];
  assert(guide?.id, 'Public guide catalog empty');
  const section = await call('get_guide_section', {id: guide.id});
  assert(section.id === guide.id && section.text?.length, 'Guide detail mismatch');
  const combined = await call('search', {query: 'Panama'});
  assert(combined.results[0]?.id, 'Combined search empty');
  const document = await call('fetch', {id: combined.results[0].id});
  assert(document.id === combined.results[0].id && document.text?.length, 'Fetch mismatch');
}

export async function runMonitor() {
  const manifest = JSON.parse(await readFile(new URL('../server.json', import.meta.url), 'utf8'));
  const [health, readiness, card, distribution, statusPage, mcpGet] = await Promise.all([
    json('/health'),
    json('/ready'),
    json('/.well-known/mcp/server-card.json'),
    json('/.well-known/mcp/distribution.json'),
    request('/status'),
    request('/mcp'),
  ]);

  assert(health.status === 'ok', `health status is ${health.status}`);
  assert(
    health.version === manifest.version,
    `server.json version ${manifest.version} does not match live MCP version ${health.version}; update server.json and README.md together`,
  );
  assert(readiness.status === 'ready', `readiness status is ${readiness.status}`);
  assert(card.endpoint === `${baseUrl}/mcp`, `endpoint is ${card.endpoint}`);
  assert(card.auth?.type === 'none', `auth is ${card.auth?.type}`);
  assert(card.readOnly === true, 'server card is not read-only');
  assert(card.capabilities?.tools && card.capabilities?.prompts && card.capabilities?.resources, 'capabilities are incomplete');
  assert(JSON.stringify(card.tools.map((tool) => tool.name).sort()) === JSON.stringify(expectedTools), 'tool surface changed');
  assert(card.tools.every((tool) => tool.readOnly === true), 'a tool is not read-only');
  assert(JSON.stringify(card.prompts.map((prompt) => prompt.name).sort()) === JSON.stringify(expectedPrompts), 'prompt surface changed');
  assert(findPropertyExplorerResource(card.resources), 'versioned MCP App resource or MIME type is invalid');
  assert(distribution.server?.endpoint === `${baseUrl}/mcp`, 'distribution endpoint is invalid');
  assert(distribution.server?.version === manifest.version, `distribution version ${distribution.server?.version} does not match server.json ${manifest.version}`);
  assert(distribution.surfaces?.some((surface) => surface.id === 'production' && surface.status === 'live'), 'production is not marked live');
  assert(statusPage.status === 200, `status page returned HTTP ${statusPage.status}`);
  assert(mcpGet.status === 405, `GET /mcp returned HTTP ${mcpGet.status}`);

  await checkCatalog();
  console.log(`EPK public MCP monitor passed for ${baseUrl}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runMonitor();
}
