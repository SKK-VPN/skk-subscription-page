import { renderSVG } from 'uqr'

export function createSubscriptionQrSvg(subscriptionUrl) {
  return renderSVG(subscriptionUrl, {
    whiteColor: '#ffffff',
    blackColor: '#087eae',
    ecc: 'H',
    border: 4,
  })
}
