import { describe, expect, it } from 'bun:test';
import { AxiosError } from 'axios';
import { Logger } from '@nestjs/common';
import morgan from 'morgan';
import { EventEmitter } from 'node:events';

import { HTTP_ACCESS_LOG_FORMAT } from '../src/common/access-log-format';
import { AxiosService } from '../src/common/axios/axios.service';
import { MarzbanService } from '../src/modules/marzban/marzban.service';

const sentinelPath = '/SENTINEL-PATH?token=SENTINEL-QUERY';
const sentinelReferrer = 'https://example.invalid/SENTINEL-REFERRER';

describe('privacy-safe error and access logging', () => {
    it('omits request URL and Referer sentinels from HTTP access log output', () => {
        const lines: string[] = [];
        const req = Object.assign(new EventEmitter(), {
            method: 'GET',
            url: sentinelPath,
            originalUrl: sentinelPath,
            httpVersion: '1.1',
            headers: {
                referer: sentinelReferrer,
                'user-agent': 'Synthetic Browser',
            },
            connection: { remoteAddress: '192.0.2.10' },
            socket: { remoteAddress: '192.0.2.10' },
        });
        const res = Object.assign(new EventEmitter(), {
            statusCode: 404,
            getHeader: () => undefined,
        });
        const log = morgan(HTTP_ACCESS_LOG_FORMAT, {
            immediate: true,
            stream: { write: (line: string) => lines.push(line) },
        });

        log(req as never, res as never, () => {});

        expect(lines).toHaveLength(1);
        expect(lines[0]).not.toContain('SENTINEL');
        expect(lines[0]).toContain('Synthetic Browser');
    });

    it('uses fixed Axios failure messages and returns only a safe failure status', async () => {
        const config = {
            getOrThrow: (key: string) => key === 'REMNAWAVE_PANEL_URL' ? 'https://panel.invalid' : 'synthetic-token',
            get: () => undefined,
        };
        const service = new AxiosService(config as never);
        const messages: string[] = [];
        const originalWarn = Logger.prototype.warn;
        Logger.prototype.warn = function (message: unknown) { messages.push(String(message)); };

        try {
            service.axiosInstance.request = async () => {
                throw new AxiosError(
                    `Request failed at https://info.netroute.cc${sentinelPath} ${sentinelReferrer}`,
                    'ERR_BAD_REQUEST',
                    {} as never,
                    {},
                    { status: 404, statusText: 'Not Found', data: { secret: 'SENTINEL-SECRET' }, headers: {}, config: {} as never },
                );
            };

            const infoResult = await service.getSubscriptionInfo('192.0.2.10', 'synthetic-short-uuid');
            const pageResult = await service.getSubpageConfig('synthetic-short-uuid', {});

            expect(infoResult).toEqual({ isOk: false, failureStatus: 404 });
            expect(pageResult).toEqual({ isOk: false, failureStatus: 404 });
            expect(messages).toEqual([
                'Subscription info request failed.',
                'Subscription page access check failed.',
            ]);
            expect(messages.join(' ')).not.toContain('SENTINEL');
        } finally {
            Logger.prototype.warn = originalWarn;
        }
    });

    it('treats malformed authenticated panel payloads as unavailable', async () => {
        const service = new AxiosService({
            getOrThrow: (key: string) => key === 'REMNAWAVE_PANEL_URL' ? 'https://panel.invalid' : 'synthetic-token',
            get: () => undefined,
        } as never);
        const messages: string[] = [];
        const originalWarn = Logger.prototype.warn;
        Logger.prototype.warn = function (message: unknown) { messages.push(String(message)); };

        try {
            service.axiosInstance.request = async options => ({
                data: String(options.url).includes('subpage')
                    ? { response: { subpageConfigUuid: null } }
                    : { response: { isFound: 'true' } },
            }) as never;

            const infoResult = await service.getSubscriptionInfo('192.0.2.10', 'synthetic-short-uuid');
            const configResult = await service.getSubpageConfig('synthetic-short-uuid', {});

            expect(infoResult).toEqual({ isOk: false, failureStatus: 503 });
            expect(configResult).toEqual({ isOk: false, failureStatus: 503 });
            expect(messages).toEqual([
                'Subscription info request failed.',
                'Subscription page access check failed.',
            ]);
        } finally {
            Logger.prototype.warn = originalWarn;
        }
    });

    it('never writes legacy Marzban tokens or secret keys to debug logs', async () => {
        const token = 'SYNTHETIC-BEARER-TOKEN';
        const secret = 'SYNTHETIC-LEGACY-SECRET';
        const service = new MarzbanService(
            {
                getOrThrow: () => false,
                get: (key: string) => key === 'MARZBAN_LEGACY_SECRET_KEY' ? secret : undefined,
            } as never,
            { verifyAsync: async () => { throw new Error(`bad token ${token} ${secret}`); } } as never,
            {} as never,
        );
        const messages: string[] = [];
        const originalDebug = Logger.prototype.debug;
        Logger.prototype.debug = function (message: unknown) { messages.push(String(message)); };

        try {
            const result = await service.resolveShortUuid(token, '192.0.2.10');
            expect(result).toEqual({ dropConnection: false, shortUuid: null });
            expect(messages.length).toBeGreaterThan(0);
            expect(messages.join(' ')).not.toContain(token);
            expect(messages.join(' ')).not.toContain(secret);
        } finally {
            Logger.prototype.debug = originalDebug;
        }
    });

    it('treats synthetic panel access refusals as neutral unavailable responses', async () => {
        const service = new AxiosService({
            getOrThrow: (key: string) => key === 'REMNAWAVE_PANEL_URL' ? 'https://panel.invalid' : 'synthetic-token',
            get: () => undefined,
        } as never);
        service.axiosInstance.request = async () => {
            throw new AxiosError('synthetic access denied', 'ERR_BAD_REQUEST', {} as never, {}, {
                status: 403,
                statusText: 'Forbidden',
                data: { secret: 'SENTINEL-SECRET' },
                headers: {},
                config: {} as never,
            });
        };

        const infoResult = await service.getSubscriptionInfo('192.0.2.10', 'synthetic-short-uuid');
        const pageResult = await service.getSubpageConfig('synthetic-short-uuid', {});

        expect(infoResult).toEqual({ isOk: false, failureStatus: 404 });
        expect(pageResult).toEqual({ isOk: false, failureStatus: 404 });
    });
});
