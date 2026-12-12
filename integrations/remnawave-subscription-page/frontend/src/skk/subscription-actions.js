import { PLATFORM_GUIDES } from '../../../../../apps/web/src/features/subscription/clientApps'
export { createSubscriptionQrSvg } from './qr-generator.js'

export function getSubscriptionImportLink(platformKey, subscriptionUrl) {
  const guide = PLATFORM_GUIDES.find(item => item.key === platformKey)
  if (platformKey === 'macos' || platformKey === 'windows') {
    return `prizrak-box://install-config?url=${encodeURIComponent(subscriptionUrl)}`
  }
  return guide?.importLink?.(subscriptionUrl) ?? null
}

export async function copySubscriptionUrl(subscriptionUrl, clipboard = navigator.clipboard) {
  await clipboard.writeText(subscriptionUrl)
}

