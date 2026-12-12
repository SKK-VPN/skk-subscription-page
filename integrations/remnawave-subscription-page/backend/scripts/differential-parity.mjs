import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { GetMetadataCommand, GetSubpageConfigsCommand, GetSubpageConfigCommand, GetSubpageConfigByShortUuidCommand, GetSubscriptionInfoByShortUuidCommand, REQUEST_TEMPLATE_TYPE } from '@remnawave/backend-contract';
import { SubscriptionPageRawConfigSchema } from '@remnawave/subscription-page-types';

const stockImage = 'remnawave/subscription-page:8.0.0@sha256:04e8d479afb3598024e4018e9e15cd7fe879938250090a690ba39f1ee91b79ac';
const candidateImage = 'skk-subscription-page:ci';
const uuid = '00000000-0000-4000-8000-000000000008';
const token = 'synthetic-parity-token';
const secret = 'synthetic-parity-internal-secret';
const body = Buffer.from('synthetic subscription bytes\r\n');
const ignored = new Set(['date', 'connection', 'content-length', 'transfer-encoding', 'keep-alive', 'server', 'etag', 'last-modified', 'alt-svc']);
const seen = [];

function sample(schema) {
  const def = schema?._def;
  if (!def) throw new Error('Unknown schema node');
  const name = def.typeName ?? `Zod${String(def.type ?? 'Unknown').replace(/^./, (letter) => letter.toUpperCase())}`;
  if (name === 'ZodDefault') return typeof def.defaultValue === 'function' ? def.defaultValue() : def.defaultValue;
  if (name === 'ZodOptional' || name === 'ZodNullable' || name === 'ZodUndefined' || name === 'ZodNull') return undefined;
  if (name === 'ZodEffects' || name === 'ZodBranded' || name === 'ZodReadonly' || name === 'ZodCatch' || name === 'ZodPipe') return sample(def.schema ?? def.type ?? def.in);
  if (name === 'ZodObject') {
    const shape = typeof def.shape === 'function' ? def.shape() : def.shape;
    return Object.fromEntries(Object.entries(shape).map(([key, value]) => [key, sample(value)]).filter(([, value]) => value !== undefined));
  }
  if (name === 'ZodArray') return def.minLength?.value || def.checks?.some((check) => (check._zod?.def ?? check._def)?.check === 'min_length') ? [sample(def.element ?? def.type)] : [];
  if (name === 'ZodString') {
    const checks = (def.checks ?? []).map((check) => check._zod?.def ?? check._def ?? check);
    const kind = (check) => check.kind ?? check.check ?? check.format;
    if (checks.some((check) => ['uuid', 'string_format'].includes(kind(check)) && ['uuid', undefined].includes(check.format))) return uuid;
    if (checks.some((check) => /url/.test(String(kind(check)).toLowerCase()) || /url/.test(String(check.format ?? '').toLowerCase()))) return 'https://t.me/synthetic';
    if (checks.some((check) => ['email', 'string_format'].includes(kind(check)) && ['email', undefined].includes(check.format))) return 'synthetic@example.invalid';
    const min = Math.max(0, ...checks.filter((check) => ['min', 'min_length'].includes(kind(check))).map((check) => check.value ?? check.minimum ?? 0));
    return 's'.repeat(Math.max(1, min));
  }
  if (name === 'ZodNumber') return def.checks?.some((check) => check.kind === 'min' && check.value > 0) ? 1 : 0;
  if (name === 'ZodBoolean') return false;
  if (name === 'ZodEnum') return def.values?.[0] ?? Object.values(def.entries ?? {})[0];
  if (name === 'ZodNativeEnum') return Object.values(def.values).find((value) => typeof value === 'string');
  if (name === 'ZodLiteral') return def.value;
  if (name === 'ZodUnion' || name === 'ZodDiscriminatedUnion') return sample(def.options?.[0] ?? [...def.optionsMap.values()][0]);
  if (name === 'ZodIntersection') return { ...sample(def.left), ...sample(def.right) };
  if (name === 'ZodRecord') {
    const keySchema = def.keyType;
    const keyDef = keySchema?._def;
    const allowedKeys = keyDef?.values ?? keyDef?.entries;
    const keys = allowedKeys ? (Array.isArray(allowedKeys) ? allowedKeys : Object.values(allowedKeys)) : ['en', 'ru', 'fa', 'fr', 'zh'];
    const valueSchema = def.valueType ?? def.value;
    return Object.fromEntries(keys.map((key) => [key, valueSchema ? sample(valueSchema) : 'synthetic']));
  }
  if (name === 'ZodTuple') return def.items.map(sample);
  if (name === 'ZodMap') return new Map();
  if (name === 'ZodSet') return new Set();
  if (name === 'ZodAny' || name === 'ZodUnknown') return null;
  throw new Error(`Unsupported Zod schema node: ${name}`);
}

const rawConfig = sample(SubscriptionPageRawConfigSchema);
// Platform icons are references into svgLibrary, not a fixed upstream enum.
// Keep both sides of that relationship synthetic while satisfying superRefine.
rawConfig.svgLibrary = { s: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' };
rawConfig.brandingSettings.supportUrl = 'https://example.com/support';
const checkedConfig = SubscriptionPageRawConfigSchema.safeParse(rawConfig);
assert(checkedConfig.success, `Synthetic config does not satisfy upstream schema: ${checkedConfig.success ? '' : JSON.stringify(checkedConfig.error.issues.map(({ path, code }) => ({ path, code })))}`);
const metadata = sample(GetMetadataCommand.ResponseSchema);
metadata.response.version = '2.4.0';
GetMetadataCommand.ResponseSchema.parse(metadata);
const configList = { response: { total: 1, configs: [{ uuid, viewPosition: 0, name: 'Synthetic', config: checkedConfig.data }] } };
GetSubpageConfigsCommand.ResponseSchema.parse(configList);

const metadataPath = normalize(GetMetadataCommand.url);
const configsPath = normalize(GetSubpageConfigsCommand.url);
const configPath = normalize(GetSubpageConfigCommand.url(uuid));
function normalize(value) { return new URL(String(value), 'http://fixture.invalid').pathname; }

const browserPaths = ['active', 'expired', 'denied', 'missing', 'unavailable', 'unknown-origin'];
const browserInfoPaths = new Map(browserPaths.map((value) => [normalize(GetSubscriptionInfoByShortUuidCommand.url(`browser-${value}`)), value]));
const browserConfigPaths = new Map(browserPaths.map((value) => [normalize(GetSubpageConfigByShortUuidCommand.url(`browser-${value}`)), value]));
const syntheticLink = 'https://info.netroute.cc/synthetic-link-123';
const browserInfo = {
  response: {
    isFound: true,
    user: {
      shortUuid: 'synthetic-id', daysLeft: 20, trafficUsed: '1 GB', trafficLimit: '10 GB', lifetimeTrafficUsed: '1 GB',
      trafficUsedBytes: '1000', trafficLimitBytes: '10000', lifetimeTrafficUsedBytes: '1000',
      username: 'SYNTHETIC-PRIVATE-USERNAME', expiresAt: '2099-01-01T00:00:00.000Z', isActive: true,
      userStatus: 'ACTIVE', trafficLimitStrategy: 'NO_RESET',
    },
    links: ['SYNTHETIC-PRIVATE-LINK'], ssConfLinks: { synthetic: 'SYNTHETIC-PRIVATE-CONFIG' }, subscriptionUrl: syntheticLink,
  },
};
GetSubscriptionInfoByShortUuidCommand.ResponseSchema.parse(browserInfo);
GetSubpageConfigByShortUuidCommand.ResponseSchema.parse({ response: { webpageAllowed: true, subpageConfigUuid: null } });

const panel = createServer((req, res) => {
  const url = new URL(req.url, 'http://fixture.invalid');
  if (url.pathname === metadataPath) return json(res, metadata);
  if (url.pathname === configsPath) return json(res, configList);
  if (url.pathname === configPath) return json(res, { response: { config: checkedConfig.data } });
  if (browserInfoPaths.has(url.pathname)) {
    const which = browserInfoPaths.get(url.pathname);
    if (which === 'missing' || which === 'unavailable') {
      res.writeHead(which === 'missing' ? 404 : 503); return res.end();
    }
    const response = structuredClone(browserInfo);
    if (which === 'expired') response.response.user.expiresAt = '2020-01-01T00:00:00.000Z';
    if (which === 'unknown-origin') response.response.subscriptionUrl = 'https://unknown.invalid/synthetic-link-123';
    return json(res, response);
  }
  if (browserConfigPaths.has(url.pathname)) return json(res, { response: { webpageAllowed: browserConfigPaths.get(url.pathname) !== 'denied', subpageConfigUuid: null } });
  if (url.pathname.startsWith('/api/sub/')) {
    seen.push({ path: url.pathname, source: req.headers['x-parity-client'], userAgent: req.headers['user-agent'], hwid: req.headers['x-hwid'], deviceOs: req.headers['x-device-os'], osVersion: req.headers['x-ver-os'], deviceModel: req.headers['x-device-model'], ip: req.headers['x-remnawave-real-ip'] });
    if (url.pathname.includes('synthetic-not-found')) { res.writeHead(404); return res.end('synthetic not found'); }
    if (url.pathname.includes('synthetic-unavailable')) { res.writeHead(503); return res.end('synthetic unavailable'); }
    const responseHeaders = {
      'content-type': 'application/octet-stream',
      'cache-control': 'public, max-age=77',
      'subscription-userinfo': 'upload=1; download=2; total=3; expire=1893456000',
      'profile-title': 'synthetic-profile',
      'x-synthetic-panel-header': 'preserved',
    };
    if (req.headers['x-hwid']) {
      responseHeaders['x-hwid-active'] = 'true';
      responseHeaders['x-hwid-not-supported'] = 'false';
    }
    if (url.pathname.includes('synthetic-hwid-not-supported')) {
      responseHeaders['x-hwid-active'] = 'false';
      responseHeaders['x-hwid-not-supported'] = 'true';
    }
    if (url.pathname.includes('synthetic-hwid-max-devices-reached')) responseHeaders['x-hwid-max-devices-reached'] = 'true';
    res.writeHead(200, responseHeaders);
    return res.end(body);
  }
  res.writeHead(404); res.end();
});
function json(res, data) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); }

await new Promise((resolve, reject) => panel.listen(0, '0.0.0.0', (error) => error ? reject(error) : resolve()));
const panelPort = panel.address().port;
const chosen = spawnSync('docker', ['pull', '--platform', 'linux/amd64', stockImage], { stdio: 'ignore' });
assert.equal(chosen.status, 0, 'Pinned stock 8.0.0 image is unavailable for linux/amd64');
const imageId = spawnSync('docker', ['image', 'inspect', stockImage, '--format', '{{.Id}}'], { encoding: 'utf8' }).stdout.trim();
assert(imageId, 'Could not inspect pinned stock image');

const containers = [];
async function start(image, port) {
  const name = `subpage-parity-${process.pid}-${containers.length}`;
  const args = ['run', '-d', '--name', name, '--network', 'host', '-e', `APP_PORT=${port}`, '-e', `REMNAWAVE_PANEL_URL=http://127.0.0.1:${panelPort}`, '-e', `REMNAWAVE_API_TOKEN=${token}`, '-e', `INTERNAL_JWT_SECRET=${secret}`, '-e', 'TRUST_PROXY=1', '-e', 'NODE_ENV=production', image];
  const started = spawnSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  assert.equal(started.status, 0, `Could not start ${image}`);
  containers.push(name);
  const healthUrl = `http://127.0.0.1:${port}/internal/health`;
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(healthUrl)).ok) return; } catch {}
    const state = spawnSync('docker', ['inspect', '--format', '{{.State.Running}}', name], { encoding: 'utf8' });
    if (state.stdout.trim() !== 'true') {
      const logs = spawnSync('docker', ['logs', name], { encoding: 'utf8' });
      const diagnostic = `${logs.stdout}${logs.stderr}`.replaceAll(token, '[synthetic token]').replaceAll(secret, '[synthetic secret]');
      throw new Error(`${image} stopped before readiness:\n${diagnostic}`);
    }
    await delay(1000);
  }
  throw new Error(`${image} did not become ready`);
}

function normalizeHeaders(headers) {
  return Object.fromEntries([...headers.entries()].filter(([key]) => !ignored.has(key.toLowerCase())).sort(([a], [b]) => a.localeCompare(b)));
}
async function request(port, path, userAgent, hwid) {
  const headers = { 'user-agent': userAgent, 'x-forwarded-for': '192.0.2.44', 'x-forwarded-proto': 'https', 'x-parity-client': port === 32108 ? 'stock' : 'candidate' };
  if (hwid) {
    headers['x-hwid'] = 'synthetic-hwid-12345';
    headers['x-device-os'] = 'synthetic-os';
    headers['x-ver-os'] = '1.2.3';
    headers['x-device-model'] = 'Synthetic Model';
  }
  try {
    const response = await fetch(`http://127.0.0.1:${port}/${path}`, { headers });
    return { status: response.status, body: Buffer.from(await response.arrayBuffer()), headers: normalizeHeaders(response.headers) };
  } catch (error) {
    if (['synthetic-not-found', 'synthetic-unavailable'].some((marker) => path.includes(marker))) return { status: 0, body: Buffer.alloc(0), headers: {} };
    throw error;
  }
}

try {
  await start(stockImage, 32108);
  await start(candidateImage, 32109);
  const cases = [];
  for (const userAgent of ['UXWay Synthetic/1.0', 'Happ Synthetic/1.0', 'Prizrak Synthetic/1.0']) {
    cases.push({ path: 'synthetic-short-uuid', userAgent, hwid: true });
    cases.push({ path: 'synthetic-short-uuid', userAgent, hwid: false });
  }
  for (const selector of [REQUEST_TEMPLATE_TYPE.XRAY_JSON, REQUEST_TEMPLATE_TYPE.MIHOMO]) cases.push({ path: `synthetic-short-uuid/${selector}`, userAgent: 'Synthetic format selector/1.0', hwid: true });
  cases.push({ path: 'synthetic-hwid-max-devices-reached', userAgent: 'UXWay Synthetic/1.0', hwid: true });
  cases.push({ path: 'synthetic-hwid-not-supported', userAgent: 'Happ Synthetic/1.0', hwid: true });
  for (const [path, userAgent] of [['synthetic-not-found', 'Happ Synthetic/1.0'], ['synthetic-unavailable', 'UXWay Synthetic/1.0']]) cases.push({ path, userAgent, hwid: false });

  for (const item of cases) {
    const seenBefore = seen.length;
    let stock, candidate;
    try {
      [stock, candidate] = await Promise.all([request(32108, item.path, item.userAgent, item.hwid), request(32109, item.path, item.userAgent, item.hwid)]);
    } catch (error) {
      throw new Error(`Synthetic case failed: ${item.path}, ${item.userAgent}, HWID=${item.hwid}; panel requests=${JSON.stringify(seen.slice(seenBefore))}`, { cause: error });
    }
    const requests = seen.slice(seenBefore).filter((entry) => entry.path === `/api/sub/${item.path}`);
    assert.deepEqual(requests.map((entry) => entry.source).sort(), ['candidate', 'stock'], `Both images must reach the fake panel exactly once for ${item.path}`);
    for (const entry of requests) {
      assert.equal(entry.userAgent, item.userAgent, `${entry.source} changed the user agent for ${item.path}`);
      assert.equal(entry.ip, '192.0.2.44', `${entry.source} changed the client IP for ${item.path}`);
      assert.equal(entry.hwid, item.hwid ? 'synthetic-hwid-12345' : undefined, `${entry.source} changed the HWID for ${item.path}`);
      assert.equal(entry.deviceOs, item.hwid ? 'synthetic-os' : undefined, `${entry.source} changed the device OS for ${item.path}`);
      assert.equal(entry.osVersion, item.hwid ? '1.2.3' : undefined, `${entry.source} changed the OS version for ${item.path}`);
      assert.equal(entry.deviceModel, item.hwid ? 'Synthetic Model' : undefined, `${entry.source} changed the device model for ${item.path}`);
    }
    assert.equal(candidate.status, stock.status, `HTTP status differs for ${item.path}`);
    assert.deepEqual(candidate.body, stock.body, `Response bytes differ for ${item.path}`);
    assert.deepEqual(candidate.headers, stock.headers, `Response headers differ for ${item.path}`);
    if (item.path.startsWith('synthetic-short-uuid')) {
      assert.equal(stock.status, 200, `Expected successful stock response for ${item.path}`);
      assert.deepEqual(stock.body, body, `Stock response body does not match fixed fixture for ${item.path}`);
      if (item.hwid) {
        assert.equal(stock.headers['x-hwid-active'], 'true', `Expected active HWID response for ${item.path}`);
        assert.equal(stock.headers['x-hwid-not-supported'], 'false', `Expected supported HWID response for ${item.path}`);
      }
    }
    if (item.path === 'synthetic-hwid-not-supported') assert.equal(stock.headers['x-hwid-not-supported'], 'true');
    if (item.path === 'synthetic-hwid-max-devices-reached') assert.equal(stock.headers['x-hwid-max-devices-reached'], 'true');
    if (item.path.includes('synthetic-not-found') || item.path.includes('synthetic-unavailable')) assert.equal(stock.status, 0, `Expected the upstream error to close the client response for ${item.path}`);
  }
  for (const userAgent of ['UXWay Synthetic/1.0', 'Happ Synthetic/1.0', 'Prizrak Synthetic/1.0']) {
    assert(seen.some((entry) => entry.userAgent === userAgent && entry.hwid === 'synthetic-hwid-12345' && entry.deviceOs === 'synthetic-os' && entry.osVersion === '1.2.3' && entry.deviceModel === 'Synthetic Model' && entry.ip === '192.0.2.44'), `Fake panel did not receive original UA/HWID/device/IP for ${userAgent}`);
  }
  assert(seen.some((entry) => entry.userAgent === 'Happ Synthetic/1.0' && entry.hwid === undefined && entry.deviceOs === undefined && entry.osVersion === undefined && entry.deviceModel === undefined), 'Fake panel did not receive missing x-hwid and device metadata as absent');
  assert(seen.some((entry) => entry.path.endsWith(`/${REQUEST_TEMPLATE_TYPE.XRAY_JSON}`)) && seen.some((entry) => entry.path.endsWith(`/${REQUEST_TEMPLATE_TYPE.MIHOMO}`)), 'Fake panel did not receive explicit format selectors');
  console.log(`HTTP parity passed for ${cases.length} synthetic cases; stock image ${imageId} is linux/amd64.`);

  for (const which of browserPaths) {
    const headers = { 'user-agent': 'Mozilla/5.0 synthetic browser', 'x-forwarded-for': '192.0.2.44', 'x-forwarded-proto': 'https' };
    const response = await fetch(`http://127.0.0.1:32109/browser-${which}`, { headers });
    const html = await response.text();
    assert.equal(response.status, ({ denied: 404, missing: 404, unavailable: 503 })[which] ?? 200, `Unexpected browser status for ${which}`);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/i);
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert(!html.includes('SYNTHETIC-PRIVATE-'), `Private panel data leaked into ${which} HTML`);
    const encoded = html.match(/id="sbpg" data-panel="([^"]+)"/)?.[1];
    if (['active', 'expired', 'unknown-origin'].includes(which)) {
      assert(encoded, `Missing browser data for ${which}`);
      const data = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
      if (which === 'active') {
        assert.deepEqual(data, { status: 'active', expiresAt: '2099-01-01T00:00:00.000Z', subscriptionUrl: syntheticLink });
        const script = html.match(/<script\b[^>]*\bsrc="(\/assets\/[^"?#]+\.js)"/)?.[1];
        assert(script, 'Browser HTML did not reference a built JavaScript asset');
        const session = response.headers.get('set-cookie')?.split(';', 1)[0];
        assert(session?.startsWith('session='), 'Browser page did not set the session cookie needed for its assets');
        const asset = await fetch(`http://127.0.0.1:32109${script}`, { headers: { ...headers, cookie: session } });
        assert.equal(asset.status, 200, 'Built browser JavaScript was not served');
        assert.match(asset.headers.get('content-type') ?? '', /javascript/i);
      }
      if (which === 'expired') assert.deepEqual(data, { status: 'expired', expiresAt: '2020-01-01T00:00:00.000Z' });
      if (which === 'unknown-origin') assert.deepEqual(data, { status: 'unavailable' });
    } else {
      assert(!encoded && !html.includes(syntheticLink), `Unexpected subscription data in ${which} HTML`);
    }
  }
  console.log(`Browser HTML checks passed for ${browserPaths.length} synthetic scenarios.`);
} finally {
  for (const name of containers.reverse()) spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' });
  await new Promise((resolve) => panel.close(resolve));
}
