import { describe, expect, it } from 'bun:test';

import type { GetSubscriptionInfoByShortUuidCommand } from '@remnawave/backend-contract';

import { getSafeSubscriptionPageData } from '../src/modules/webpage/safe-page-data';

const now = Date.parse('2026-12-12T00:00:00.000Z');
const subscriptionUrl = 'https://info.netroute.cc/synthetic-link-123';

function makeInfo(overrides: Record<string, unknown> = {}) {
    const { user: userOverrides, ...responseOverrides } = overrides;
    const user = {
        shortUuid: 'synthetic-uuid',
        daysLeft: 10,
        trafficUsed: '1 GB',
        trafficLimit: '10 GB',
        lifetimeTrafficUsed: '1 GB',
        trafficUsedBytes: '1073741824',
        trafficLimitBytes: '10737418240',
        lifetimeTrafficUsedBytes: '1073741824',
        username: 'synthetic-user',
        expiresAt: '2027-01-01T00:00:00.000Z',
        isActive: true,
        userStatus: 'ACTIVE',
        trafficLimitStrategy: 'NO_RESET',
    };

    return {
        isFound: true,
        user: { ...user, ...(userOverrides as object | undefined) },
        links: ['vless://synthetic'],
        ssConfLinks: { synthetic: 'ss://synthetic' },
        subscriptionUrl,
        ...responseOverrides,
    } as unknown as GetSubscriptionInfoByShortUuidCommand.Response['response'];
}

describe('getSafeSubscriptionPageData', () => {
    it('returns only whitelisted fields and preserves the exact subscription URL', () => {
        const result = getSafeSubscriptionPageData(makeInfo(), now);

        expect(result).toEqual({
            status: 'active',
            expiresAt: '2027-01-01T00:00:00.000Z',
            subscriptionUrl,
        });
        expect(Object.keys(result).sort()).toEqual(['expiresAt', 'status', 'subscriptionUrl']);
        expect(JSON.stringify(result)).not.toContain('synthetic-user');
        expect(JSON.stringify(result)).not.toContain('vless://');
    });

    it('shows expired state without releasing a link', () => {
        const result = getSafeSubscriptionPageData(
            makeInfo({ user: { userStatus: 'EXPIRED', isActive: false } }),
            now,
        );

        expect(result).toEqual({ status: 'expired', expiresAt: '2027-01-01T00:00:00.000Z' });
    });

    it('treats a past expiry, disabled, unknown, and not-found response as unavailable or expired', () => {
        expect(getSafeSubscriptionPageData(makeInfo({ user: { expiresAt: '2026-12-01T00:00:00.000Z' } }), now))
            .toEqual({ status: 'expired', expiresAt: '2026-12-01T00:00:00.000Z' });
        expect(getSafeSubscriptionPageData(makeInfo({ user: { userStatus: 'DISABLED', isActive: false } }), now))
            .toEqual({ status: 'unavailable' });
        expect(getSafeSubscriptionPageData(makeInfo({ user: { userStatus: 'FUTURE_STATUS' } }), now))
            .toEqual({ status: 'unavailable' });
        expect(getSafeSubscriptionPageData(makeInfo({ isFound: false }), now)).toEqual({ status: 'unavailable' });
        expect(getSafeSubscriptionPageData(makeInfo({ isFound: 'true' }), now)).toEqual({ status: 'unavailable' });
    });

    it('fails closed for unknown origins and malformed subscription URLs', () => {
        for (const url of [
            'https://info.skkproxy.icu/synthetic-link-123',
            'https://example.invalid/synthetic-link-123',
            'http://info.netroute.cc/synthetic-link-123',
            'https://user@info.netroute.cc/synthetic-link-123',
            'https://info.netroute.cc/synthetic-link-123?token=synthetic',
            'https://info.netroute.cc/synthetic-link-123#fragment',
            'not-a-url',
        ]) {
            expect(getSafeSubscriptionPageData(makeInfo({ subscriptionUrl: url }), now)).toEqual({ status: 'unavailable' });
        }
    });
});
