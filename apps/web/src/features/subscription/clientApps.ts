import { Laptop, Monitor, Smartphone, Tv } from 'lucide-react';

/**
 * Recommended VPN clients per platform. Keep in sync with the Remnawave
 * subscription page config ("SKK") so the cabinet and the subscription page
 * recommend the same apps:
 *   phones  — UXWay, INCY and Happ as alternatives
 *   desktop — Prizrak Box (Mihomo), Flowvy / Happ as alternatives
 *   TV      — Happ (Android TV code linking lives in the bot/cabinet)
 */
export type PlatformKey = 'ios' | 'android' | 'macos' | 'windows' | 'tv';

export interface StepItem {
  title: string;
  text: string;
}

export interface PlatformGuide {
  key: PlatformKey;
  label: string;
  /** Fits the 5-up segmented control at 375px. */
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  appName: string;
  downloadUrl: string;
  storeLabel: string;
  /** Deep link that imports the subscription into `appName`; null when the app has no import link. */
  importLink: ((subscriptionUrl: string) => string) | null;
  /** Other supported apps shown as a hint under the steps. */
  alternatives: string[];
  steps: [StepItem, StepItem, StepItem];
}

const PRIZRAK_RELEASES = 'https://github.com/legiz-ru/Prizrak-Box/releases/latest';
const uxwayImport = (url: string) => `uxway://add/${url}`;
const prizrakImport = (url: string) => `prizrak-box://install-config?url=${url}`;
export const happImport = (url: string) => `happ://add/${url}`;

export const PLATFORM_GUIDES: PlatformGuide[] = [
  {
    key: 'ios',
    label: 'iOS',
    icon: Smartphone,
    appName: 'UXWay',
    downloadUrl: 'https://apps.apple.com/ru/app/uxway/id6762559624',
    storeLabel: 'App Store',
    importLink: uxwayImport,
    alternatives: ['INCY', 'Happ'],
    steps: [
      { title: 'Установите приложение', text: 'Скачайте UXWay из App Store на iPhone или iPad.' },
      { title: 'Добавьте подписку', text: 'Нажмите «Импортировать в UXWay» или вставьте ссылку в приложении.' },
      { title: 'Включите VPN', text: 'Разрешите добавление конфигурации, выберите сервер и подключитесь.' },
    ],
  },
  {
    key: 'android',
    label: 'Android',
    icon: Smartphone,
    appName: 'UXWay',
    downloadUrl: 'https://play.google.com/store/apps/details?id=com.buttone.client',
    storeLabel: 'Google Play',
    importLink: uxwayImport,
    alternatives: ['INCY', 'Happ', 'Prizrak Box'],
    steps: [
      { title: 'Установите приложение', text: 'Скачайте UXWay из Google Play.' },
      { title: 'Добавьте подписку', text: 'Нажмите «Импортировать в UXWay» или вставьте ссылку из буфера обмена.' },
      { title: 'Включите VPN', text: 'Выберите сервер и нажмите кнопку подключения.' },
    ],
  },
  {
    key: 'macos',
    label: 'macOS',
    icon: Laptop,
    appName: 'Prizrak Box',
    downloadUrl: PRIZRAK_RELEASES,
    storeLabel: 'GitHub',
    importLink: prizrakImport,
    alternatives: ['Flowvy', 'Happ'],
    steps: [
      {
        title: 'Установите приложение',
        text: 'Скачайте macos-arm64.dmg (Apple Silicon) или macos-amd64.dmg (Intel). Нужна macOS 12 или новее.',
      },
      { title: 'Добавьте подписку', text: 'Нажмите «Импортировать в Prizrak Box» и подтвердите добавление.' },
      { title: 'Включите VPN', text: 'Российские сайты пойдут напрямую, остальное — через VPN.' },
    ],
  },
  {
    key: 'windows',
    label: 'Windows',
    icon: Monitor,
    appName: 'Prizrak Box',
    downloadUrl: PRIZRAK_RELEASES,
    storeLabel: 'GitHub',
    importLink: prizrakImport,
    alternatives: ['Flowvy', 'Happ'],
    steps: [
      {
        title: 'Установите приложение',
        text: 'Скачайте windows-amd64.msi (на Linux — .deb или .rpm) и установите.',
      },
      { title: 'Добавьте подписку', text: 'Нажмите «Импортировать в Prizrak Box» и подтвердите добавление.' },
      { title: 'Включите VPN', text: 'Российские сайты пойдут напрямую, остальное — через VPN.' },
    ],
  },
  {
    key: 'tv',
    label: 'Android TV',
    shortLabel: 'ТВ',
    icon: Tv,
    appName: 'Happ TV',
    downloadUrl: 'https://play.google.com/store/apps/details?id=com.happproxy.tv',
    storeLabel: 'Google Play TV',
    importLink: null,
    alternatives: [],
    steps: [
      { title: 'Установите на ТВ', text: 'Установите Happ на телевизор или медиаприставку.' },
      { title: 'Свяжите устройство', text: 'Используйте 5-значный код связки на экране ТВ в разделе Устройства.' },
      { title: 'Приятного просмотра', text: 'VPN активируется на телевизоре автоматически.' },
    ],
  },
];

export function detectDefaultPlatform(): PlatformKey {
  if (typeof navigator === 'undefined') return 'ios';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('iphone') || ua.includes('ipad')) return 'ios';
  if (ua.includes('macintosh') || ua.includes('mac os')) return 'macos';
  if (ua.includes('windows') || ua.includes('linux')) return 'windows';
  return 'ios';
}

export function guideFor(key: PlatformKey): PlatformGuide {
  return PLATFORM_GUIDES.find((g) => g.key === key) ?? PLATFORM_GUIDES[0]!;
}
