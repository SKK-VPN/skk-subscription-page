import { describe, expect, it } from 'bun:test';
import ejs from 'ejs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { WebpageService } from '../src/modules/webpage/webpage.service';

const subscriptionUrl = 'https://info.netroute.cc/synthetic-link-123';
const expiresAt = '2027-01-01T00:00:00.000Z';
const sourceTemplate = readFileSync(join(import.meta.dir, '../../frontend/index.html'), 'utf8');
const stagedTemplate = ejs.render(sourceTemplate, {
    panelData: '<%= panelData %>',
    metaDescription: '<%= metaDescription %>',
    metaTitle: '<%= metaTitle %>',
});
const indexTemplate = ejs.compile(stagedTemplate);

function makeSubscriptionInfo(overrides: Record<string, unknown> = {}) {
    const { user: userOverrides, ...responseOverrides } = overrides;
    return {
        isFound: true,
        user: {
            shortUuid: 'synthetic-short-uuid',
            daysLeft: 20,
            trafficUsed: '1 GB',
            trafficLimit: '10 GB',
            lifetimeTrafficUsed: '1 GB',
            trafficUsedBytes: '1000',
            trafficLimitBytes: '10000',
            lifetimeTrafficUsedBytes: '1000',
            username: 'SENTINEL-USERNAME',
            expiresAt,
            isActive: true,
            userStatus: 'ACTIVE',
            trafficLimitStrategy: 'NO_RESET',
            ...((userOverrides as object | undefined) ?? {}),
        },
        links: ['SENTINEL-CLIENT-LINK'],
        ssConfLinks: { synthetic: 'SENTINEL-RAW-BLOB' },
        subscriptionUrl,
        ...responseOverrides,
    };
}

function makeService(subscriptionInfoResponse: unknown, subpageConfigResponse: unknown) {
    const config = { getOrThrow: (key: string) => key === 'INTERNAL_JWT_SECRET' ? 'synthetic-secret' : 'synthetic-config-id' };
    const axios = {
        getSubscriptionInfo: async () => subscriptionInfoResponse,
        getSubpageConfig: async () => subpageConfigResponse,
    };
    const service = new WebpageService(config as never, axios as never, { sign: () => 'synthetic-cookie' } as never);
    (service as never as { indexTemplate: typeof indexTemplate }).indexTemplate = indexTemplate;
    return service;
}

function makeResponse() {
    const result: { headers: Record<string, string>; statusCode: number; contentType: string; html: string; cookieCalls: number } = {
        headers: {},
        statusCode: 200,
        contentType: '',
        html: '',
        cookieCalls: 0,
    };
    const response = {
        set(headers: Record<string, string>) { Object.assign(result.headers, headers); return response; },
        status(statusCode: number) { result.statusCode = statusCode; return response; },
        type(contentType: string) { result.contentType = contentType; return response; },
        cookie() { result.cookieCalls++; return response; },
        send(html: string) { result.html = html; return response; },
    };
    return { result, response };
}

function expectStandaloneErrorPage(
    result: ReturnType<typeof makeResponse>['result'],
    status: number,
): void {
    expect(result.statusCode).toBe(status);
    expect(result.cookieCalls).toBe(0);
    expect(result.contentType).toBe('html');
    expect(result.headers['Cache-Control']).toContain('no-store');
    expect(result.headers['Referrer-Policy']).toBe('no-referrer');
    expect(result.html).toContain('href="https://github.com/SKK-VPN/skk-subscription-page"');
    expect(result.html).toContain('Исходный код и лицензии');
    expect(result.html).toContain('© 2025 Remnawave · AGPL-3.0-only · Без гарантий');
    expect(result.html).toContain('rel="noreferrer"');
    expect(result.html).not.toContain('<script');
    expect(result.html).not.toContain('/assets');
    expect(result.html).not.toContain('SENTINEL');
    expect(result.html).not.toContain('Bearer');
    expect(result.html).not.toContain(subscriptionUrl);
}

describe('WebpageService personalized browser rendering', () => {
    it('sends only the minimal active data with no-store and no-referrer headers', async () => {
        const service = makeService(
            { isOk: true, response: { response: makeSubscriptionInfo() } },
            { isOk: true, response: { webpageAllowed: true, subpageConfigUuid: null } },
        );
        const { result, response } = makeResponse();

        await service.serveWebpage('192.0.2.10', { headers: {} } as never, response as never, 'synthetic-short-uuid');

        expect(result.statusCode).toBe(200);
        expect(result.cookieCalls).toBe(1);
        expect(result.headers['Cache-Control']).toContain('no-store');
        expect(result.headers['Referrer-Policy']).toBe('no-referrer');
        const encoded = result.html.match(/id="sbpg" data-panel="([^"]+)"/)?.[1];
        expect(encoded).toBeDefined();
        const panelData = JSON.parse(Buffer.from(encoded!, 'base64').toString('utf8'));
        expect(panelData).toEqual({ status: 'active', expiresAt, subscriptionUrl });
        expect(result.html).not.toContain('SENTINEL-USERNAME');
        expect(result.html).not.toContain('SENTINEL-CLIENT-LINK');
        expect(result.html).not.toContain('SENTINEL-RAW-BLOB');
    });

    it('renders revoked links neutrally without returning personal or subscription data', async () => {
        const service = makeService(
            { isOk: false, failureStatus: 404 },
            { isOk: false, failureStatus: 404 },
        );
        const { result, response } = makeResponse();

        await service.serveWebpage(
            '192.0.2.10',
            {
                headers: { referer: 'https://example.invalid/SENTINEL-REFERRER' },
                originalUrl: '/synthetic-link?token=SENTINEL-QUERY',
            } as never,
            response as never,
            'SENTINEL-PATH',
        );

        expect(result.html).toContain('Ссылка недоступна');
        expectStandaloneErrorPage(result, 404);
    });

    it('fails closed for SRR false and malformed access data on a first visit', async () => {
        for (const subpageConfigResponse of [
            { isOk: true, response: { webpageAllowed: false, subpageConfigUuid: null } },
            { isOk: true, response: { subpageConfigUuid: null } },
        ]) {
            const service = makeService(
                { isOk: true, response: { response: makeSubscriptionInfo() } },
                subpageConfigResponse,
            );
            const { result, response } = makeResponse();

            await service.serveWebpage('192.0.2.10', { headers: {} } as never, response as never, 'SENTINEL-PATH');

            expect(result.html).toContain('Ссылка недоступна');
            expectStandaloneErrorPage(result, 404);
        }

        const malformedInfo = makeSubscriptionInfo({ isFound: 'true' });
        const malformedService = makeService(
            { isOk: true, response: { response: malformedInfo } },
            { isOk: true, response: { webpageAllowed: true, subpageConfigUuid: null } },
        );
        const { result, response } = makeResponse();

        await malformedService.serveWebpage('192.0.2.10', { headers: {} } as never, response as never, 'SENTINEL-PATH');

        expect(result.html).toContain('Ссылка недоступна');
        expectStandaloneErrorPage(result, 404);
    });

    it('returns a generic 503 for panel outages without exposing exception details', async () => {
        const serviceInfoOutage = makeService({ isOk: false, failureStatus: 503 }, { isOk: false });
        const serviceConfigOutage = makeService(
            { isOk: true, response: { response: makeSubscriptionInfo() } },
            { isOk: false, failureStatus: 503 },
        );

        for (const service of [serviceInfoOutage, serviceConfigOutage]) {
            const { result, response } = makeResponse();
            await service.serveWebpage(
                '192.0.2.10',
                {
                    headers: { referer: 'https://example.invalid/SENTINEL-REFERRER' },
                    originalUrl: '/synthetic-link?token=SENTINEL-QUERY',
                } as never,
                response as never,
                'SENTINEL-PATH',
            );

            expect(result.html).toContain('Страница временно недоступна');
            expectStandaloneErrorPage(result, 503);
        }
    });

    it('renders a static 503 without setting a cookie when HTML rendering throws', async () => {
        const service = makeService(
            { isOk: true, response: { response: makeSubscriptionInfo() } },
            { isOk: true, response: { webpageAllowed: true, subpageConfigUuid: null } },
        );
        (service as never as { indexTemplate: typeof indexTemplate }).indexTemplate = (() => {
            throw new Error('SENTINEL-RENDER-EXCEPTION');
        }) as never;
        const { result, response } = makeResponse();

        await service.serveWebpage(
            '192.0.2.10',
            {
                headers: { referer: 'https://example.invalid/SENTINEL-REFERRER' },
                originalUrl: '/synthetic-link?token=SENTINEL-QUERY',
            } as never,
            response as never,
            'SENTINEL-PATH',
        );

        expect(result.html).toContain('Страница временно недоступна');
        expectStandaloneErrorPage(result, 503);
    });
});
