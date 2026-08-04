#!/usr/bin/env node

const baseUrl = process.env.MCP_BASE_URL ?? 'https://mcp.epkproperties.com';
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

async function request(path) {
  return fetch(new URL(path, baseUrl), { signal: AbortSignal.timeout(15_000) });
}

async function json(path) {
  const response = await request(path);
  assert(response.status === 200, `${path} returned HTTP ${response.status}`);
  return response.json();
}

const [health, readiness, card, distribution, statusPage, mcpGet] = await Promise.all([
  json('/health'),
  json('/ready'),
  json('/.well-known/mcp/server-card.json'),
  json('/.well-known/mcp/distribution.json'),
  request('/status'),
  request('/mcp'),
]);

assert(health.status === 'ok', `health status is ${health.status}`);
assert(readiness.status === 'ready', `readiness status is ${readiness.status}`);
assert(card.endpoint === `${baseUrl}/mcp`, `endpoint is ${card.endpoint}`);
assert(card.auth?.type === 'none', `auth is ${card.auth?.type}`);
assert(card.readOnly === true, 'server card is not read-only');
assert(card.capabilities?.tools && card.capabilities?.prompts && card.capabilities?.resources, 'capabilities are incomplete');
assert(JSON.stringify(card.tools.map((tool) => tool.name).sort()) === JSON.stringify(expectedTools), 'tool surface changed');
assert(card.tools.every((tool) => tool.readOnly === true), 'a tool is not read-only');
assert(JSON.stringify(card.prompts.map((prompt) => prompt.name).sort()) === JSON.stringify(expectedPrompts), 'prompt surface changed');
assert(card.resources.some((resource) => resource.uri === 'ui://widget/epk-property-explorer.v1.html'), 'MCP App resource is missing');
assert(distribution.server?.endpoint === `${baseUrl}/mcp`, 'distribution endpoint is invalid');
assert(distribution.surfaces?.some((surface) => surface.id === 'production' && surface.status === 'live'), 'production is not marked live');
assert(statusPage.status === 200, `status page returned HTTP ${statusPage.status}`);
assert(mcpGet.status === 405, `GET /mcp returned HTTP ${mcpGet.status}`);

console.log(`EPK public MCP monitor passed for ${baseUrl}`);
