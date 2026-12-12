import type { GetSubscriptionInfoByShortUuidCommand } from '@remnawave/backend-contract';

export type SafeSubscriptionPageData =
    | { status: 'unavailable' }
    | { status: 'expired'; expiresAt: string }
    | { status: 'active'; expiresAt: string; subscriptionUrl: string };

type SubscriptionInfo = GetSubscriptionInfoByShortUuidCommand.Response['response'];

export function getSafeSubscriptionPageData(
    info: SubscriptionInfo,
    now: number = Date.now(),
): SafeSubscriptionPageData {
    if (typeof info.isFound !== 'boolean') return { status: 'unavailable' };
    if (!info.isFound) return { status: 'unavailable' };

    const expiresAt = new Date(info.user.expiresAt);
    if (!Number.isFinite(expiresAt.getTime())) return { status: 'unavailable' };

    const hasKnownStatus = ['ACTIVE', 'DISABLED', 'LIMITED', 'EXPIRED'].includes(info.user.userStatus);
    if (!hasKnownStatus) return { status: 'unavailable' };

    if (info.user.userStatus === 'EXPIRED' || expiresAt.getTime() <= now) {
        return { status: 'expired', expiresAt: expiresAt.toISOString() };
    }

    if (info.user.userStatus !== 'ACTIVE' || info.user.isActive !== true) {
        return { status: 'unavailable' };
    }

    const subscriptionUrl = getValidSubscriptionUrl(info.subscriptionUrl);
    if (!subscriptionUrl) return { status: 'unavailable' };

    return {
        status: 'active',
        expiresAt: expiresAt.toISOString(),
        subscriptionUrl,
    };
}

function getValidSubscriptionUrl(value: unknown): string | null {
    if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return null;

    try {
        const url = new URL(value);
        if (
            url.protocol !== 'https:' ||
            url.hostname !== 'info.netroute.cc' ||
            url.port !== '' ||
            url.username !== '' ||
            url.password !== '' ||
            url.search !== '' ||
            url.hash !== '' ||
            url.pathname === '/' ||
            url.toString() !== value
        ) {
            return null;
        }

        return value;
    } catch {
        return null;
    }
}
