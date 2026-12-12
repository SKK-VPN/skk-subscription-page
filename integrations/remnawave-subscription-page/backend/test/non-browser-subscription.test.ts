import { describe, expect, it } from 'bun:test';
import { AxiosService } from '../src/common/axios/axios.service';
import { REMNAWAVE_REAL_IP_HEADER, TRequestTemplateTypeKeys } from '@remnawave/backend-contract';

describe('non-browser subscription response compatibility', () => {
    it('preserves synthetic client bytes, UA/HWID/IP headers, and explicit format routes', async () => {
        const service = new AxiosService({
            getOrThrow: (key: string) => key === 'REMNAWAVE_PANEL_URL' ? 'https://panel.invalid' : 'synthetic-token',
            get: () => undefined,
        } as never);
        const requests: Array<{ url: string; headers: Record<string, unknown> }> = [];
        const syntheticBody = Buffer.from('vless://synthetic-client-response-bytes\r\n');
        const panelResponseHeaders = {
            'content-type': 'text/plain',
            'x-fixture-format': 'synthetic',
            'x-forwarded-for': 'SENTINEL-REDACTED-HEADER',
        };

        service.axiosInstance.request = async options => {
            requests.push({ url: String(options.url), headers: options.headers as Record<string, unknown> });
            return { data: syntheticBody, headers: panelResponseHeaders } as never;
        };

        const userAgents = ['UXWay Synthetic/1.0', 'Happ Synthetic/1.0', 'Prizrak Synthetic/1.0'];
        const uuid = 'synthetic-short-uuid';
        const clientIp = '192.0.2.44';
        for (const userAgent of userAgents) {
            const result = await service.getSubscription(clientIp, uuid, {
                'user-agent': userAgent,
                'x-hwid-device': 'synthetic-device-id',
            });
            expect(result?.subscription).toEqual(syntheticBody);
            expect(result?.headers).toEqual({ 'content-type': 'text/plain', 'x-fixture-format': 'synthetic' });
        }

        for (const clientType of ['XRAY_JSON', 'MIHOMO'] as TRequestTemplateTypeKeys[]) {
            const result = await service.getSubscription(
                clientIp,
                uuid,
                { 'user-agent': 'Synthetic format selector', 'x-hwid-device': 'synthetic-device-id' },
                true,
                clientType,
            );
            expect(result?.subscription).toEqual(syntheticBody);
        }

        expect(requests.slice(0, 3).map(request => request.url)).toEqual([
            `api/sub/${uuid}`,
            `api/sub/${uuid}`,
            `api/sub/${uuid}`,
        ]);
        expect(requests.slice(3).map(request => request.url)).toEqual([
            `api/sub/${uuid}/XRAY_JSON`,
            `api/sub/${uuid}/MIHOMO`,
        ]);
        for (const request of requests) {
            expect(request.headers['x-hwid-device']).toBe('synthetic-device-id');
            expect(request.headers['user-agent']).toBeDefined();
            expect(request.headers[REMNAWAVE_REAL_IP_HEADER]).toBe(clientIp);
        }
    });
});
