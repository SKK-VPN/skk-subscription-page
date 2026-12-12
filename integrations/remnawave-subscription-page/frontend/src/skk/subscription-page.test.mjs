import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const subscriptionUrl = 'https://info.netroute.cc/synthetic-link-123'
const expiresAt = '2027-01-01T00:00:00.000Z'
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { userAgent: 'iPhone', maxTouchPoints: 1 },
})

const vite = await createServer({
  configFile: 'vite.config.ts',
  appType: 'custom',
  server: { middlewareMode: true, watch: null },
})
const [{ App }, actions] = await Promise.all([
  vite.ssrLoadModule('/src/skk/App.jsx'),
  vite.ssrLoadModule('/src/skk/subscription-actions.js'),
])
after(async () => vite.close())

test('active state shows the exact imported and manual subscription URL without user data', () => {
  const html = renderToStaticMarkup(React.createElement(App, {
    data: { status: 'active', expiresAt, subscriptionUrl },
  }))

  assert.match(html, /Подписка активна/)
  assert.match(html, /<a[^>]+href="https:\/\/github\.com\/SKK-VPN\/skk-subscription-page"[^>]+rel="noreferrer"/)
  assert.ok(html.includes('Исходный код и лицензии'))
  assert.ok(html.includes('rel="noreferrer"'))
  assert.ok(html.includes('© 2025 Remnawave · AGPL-3.0-only · Без гарантий'))
  assert.ok(!html.includes('Ваши данные не сохраняются в браузере'))
  assert.ok(html.includes(`uxway://add/${subscriptionUrl}`))
  assert.ok(html.includes(`value="${subscriptionUrl}"`))
  assert.ok(!html.includes('synthetic-user'))
})

test('expired and unavailable states do not render import, copy, or QR actions', () => {
  const expired = renderToStaticMarkup(React.createElement(App, {
    data: { status: 'expired', expiresAt },
  }))
  const unavailable = renderToStaticMarkup(React.createElement(App, {
    data: { status: 'unavailable' },
  }))

  assert.match(expired, /Подписка истекла/)
  assert.ok(expired.includes('href="https://github.com/SKK-VPN/skk-subscription-page"'))
  assert.ok(!expired.includes('Ваши данные не сохраняются в браузере'))
  assert.ok(!expired.includes('uxway://add/'))
  assert.ok(!expired.includes('Скопировать ссылку'))
  assert.match(unavailable, /Ссылка недоступна/)
  const sourceHref = unavailable.match(/href="(https:\/\/github\.com\/SKK-VPN\/skk-subscription-page[^"]*)"/)?.[1]
  assert.equal(sourceHref, 'https://github.com/SKK-VPN/skk-subscription-page')
  assert.ok(unavailable.includes('Исходный код и лицензии'))
  assert.ok(!unavailable.includes(subscriptionUrl))
  assert.ok(!unavailable.includes('Ваши данные не сохраняются в браузере'))
})

test('copy, app import, and local QR generation use the same exact URL input', async () => {
  let copied = ''
  await actions.copySubscriptionUrl(subscriptionUrl, { writeText: async value => { copied = value } })
  const importLink = actions.getSubscriptionImportLink('ios', subscriptionUrl)
  const svg = actions.createSubscriptionQrSvg(subscriptionUrl)

  assert.equal(copied, subscriptionUrl)
  assert.equal(importLink, `uxway://add/${subscriptionUrl}`)
  assert.match(svg, /^<svg\b/)
  assert.ok(!svg.includes('https://'))
})

test('Prizrak import preserves exact URL bytes for reserved characters and Unicode', async () => {
  const inputs = [
    'https://info.netroute.cc/ordinary-link',
    'https://info.netroute.cc/a%2Fb',
    'https://info.netroute.cc/a&b',
    'https://info.netroute.cc/путь/ссылка',
  ]

  for (const input of inputs) {
    let copied = ''
    await actions.copySubscriptionUrl(input, { writeText: async value => { copied = value } })
    const importLink = actions.getSubscriptionImportLink('macos', input)

    assert.equal(copied, input)
    assert.equal(new URL(importLink).searchParams.get('url'), input)
  }
})
