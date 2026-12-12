import ejs from 'ejs';
import { Request, Response } from 'express';
import { nanoid } from 'nanoid';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { exit } from 'node:process';

import { Injectable, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import {
    SubscriptionPageRawConfigSchema,
    TSubscriptionPageRawConfig,
    SUBPAGE_DEFAULT_CONFIG_UUID,
} from '@remnawave/subscription-page-types';

import { AxiosService } from '@common/axios';
import { TypedConfigService } from '@common/config/app-config';
import { getAssetsPath, isDevelopment } from '@common/utils';
import { decryptUuid, encryptUuid } from '@common/utils/crypt-utils';
import { getSafeSubscriptionPageData } from './safe-page-data';

@Injectable()
export class WebpageService implements OnApplicationBootstrap {
    private readonly logger = new Logger(WebpageService.name);
    private readonly internalJwtSecret: string;
    private readonly subpageConfigUuid: string;
    private readonly subpageConfigMap: Map<string, TSubscriptionPageRawConfig> = new Map();
    private indexTemplate: ejs.TemplateFunction;

    constructor(
        private readonly configService: TypedConfigService,
        private readonly axiosService: AxiosService,
        private readonly jwtService: JwtService,
    ) {
        this.internalJwtSecret = this.configService.getOrThrow('INTERNAL_JWT_SECRET');
        this.subpageConfigUuid = this.configService.getOrThrow('SUBPAGE_CONFIG_UUID');
    }

    public async onApplicationBootstrap(): Promise<void> {
        this.indexTemplate = ejs.compile(
            readFileSync(path.join(getAssetsPath(), 'index.html'), 'utf8'),
        );

        const subscriptionPageConfigList = await this.fetchSubscriptionPageConfigList();

        if (subscriptionPageConfigList.length === 0) {
            this.logger.error('[FATAL] Subscription page config list is empty, exiting...');

            exit(1);
        }

        this.logger.log(`Found ${subscriptionPageConfigList.length} subscription page configs.`);

        for (const config of subscriptionPageConfigList) {
            const subscriptionPageConfig =
                await this.axiosService.getSubscriptionPageConfigByUuid(config);

            if (!subscriptionPageConfig.isOk || !subscriptionPageConfig.response) {
                this.logger.error(
                    `[FATAL] Error while fetching one of subpage config: ${config}, exiting...`,
                );

                exit(1);
            }

            const parsedConfig = await SubscriptionPageRawConfigSchema.safeParseAsync(
                subscriptionPageConfig.response.config,
            );

            if (!parsedConfig.success) {
                this.logger.error(
                    `[FATAL] ${config} is not valid: ${JSON.stringify(parsedConfig.error)}`,
                );

                exit(1);
            }

            this.logger.log(`[OK] ${config}`);
            this.subpageConfigMap.set(config, parsedConfig.data);
        }

        if (this.subpageConfigMap.size === 0) {
            this.logger.error('[FAILED] At least one SubPage config must be valid!');
            exit(1);
        }

        this.logger.log('[OK] Subpage configs are loaded successfully.');
    }

    public async getSubscriptionPageConfig(
        encryptedSubpageConfigUuid: string,
    ): Promise<object | void> {
        const decryptedSubpageConfigUuid = decryptUuid(
            encryptedSubpageConfigUuid,
            this.internalJwtSecret,
        );

        if (!decryptedSubpageConfigUuid) {
            this.logger.error(`[FATAL] SubPage config ${encryptedSubpageConfigUuid} is not valid`);
            throw new NotFoundException();
        }

        const subpageConfig = this.subpageConfigMap.get(decryptedSubpageConfigUuid);

        if (!subpageConfig) {
            this.logger.error(`[FATAL] SubPage config ${decryptedSubpageConfigUuid} not found`);
            throw new NotFoundException();
        }

        return subpageConfig;
    }

    private async fetchSubscriptionPageConfigList(): Promise<string[]> {
        const subscriptionPageConfigList = await this.axiosService.getSubscriptionPageConfigList();
        if (!subscriptionPageConfigList.isOk || !subscriptionPageConfigList.response) {
            this.logger.error('Subscription page config list cannot be fetched');
            return [];
        }

        return subscriptionPageConfigList.response.configs.map((config) => config.uuid);
    }

    public getEncryptedSubpageConfigUuid(subpageConfigUuidFromRemnawave: string | null): string {
        return encryptUuid(
            this.getFinalSubpageConfigUuid(subpageConfigUuidFromRemnawave),
            this.internalJwtSecret,
        );
    }

    public getBaseSettings(
        subpageConfigUuid: string | null,
    ): TSubscriptionPageRawConfig['baseSettings'] {
        const subpageConfig = this.subpageConfigMap.get(
            this.getFinalSubpageConfigUuid(subpageConfigUuid),
        );

        if (!subpageConfig) {
            return {
                metaTitle: 'Subscription Page',
                metaDescription: 'Subscription Page',
                showConnectionKeys: false,
                hideGetLinkButton: false,
            };
        }

        return {
            metaTitle: subpageConfig.baseSettings.metaTitle,
            metaDescription: subpageConfig.baseSettings.metaDescription,
            showConnectionKeys: subpageConfig.baseSettings.showConnectionKeys,
            hideGetLinkButton: subpageConfig.baseSettings.hideGetLinkButton,
        };
    }

    private getFinalSubpageConfigUuid(subpageConfigUuid: string | null): string {
        let finalSubpageConfigUuid: string;

        const isDefaultUuid = this.subpageConfigUuid === SUBPAGE_DEFAULT_CONFIG_UUID;

        if (isDefaultUuid && subpageConfigUuid) {
            finalSubpageConfigUuid = subpageConfigUuid;
        } else {
            finalSubpageConfigUuid = this.subpageConfigUuid;
        }

        return finalSubpageConfigUuid;
    }

    private generateJwtForCookie(uuid: string | null): string {
        return this.jwtService.sign(
            {
                sessionId: nanoid(32),
                su: this.getEncryptedSubpageConfigUuid(uuid),
            },
            {
                expiresIn: '33m',
            },
        );
    }

    public async serveWebpage(
        clientIp: string,
        req: Request,
        res: Response,
        shortUuid: string,
    ): Promise<void> {
        res.set({
            'Cache-Control': 'no-store, no-cache, must-revalidate, private, max-age=0',
            Pragma: 'no-cache',
            Expires: '0',
            'Referrer-Policy': 'no-referrer',
        });

        try {
            const subscriptionDataResponse = await this.axiosService.getSubscriptionInfo(
                clientIp,
                shortUuid,
            );

            if (!subscriptionDataResponse.isOk || !subscriptionDataResponse.response) {
                const status = subscriptionDataResponse.failureStatus ?? 503;
                if (status === 404) this.sendUnavailablePage(res);
                else this.sendTemporaryUnavailablePage(res, status);
                return;
            }

            const subscriptionInfo = subscriptionDataResponse.response.response;

            if (subscriptionInfo.isFound !== true) {
                this.sendUnavailablePage(res);
                return;
            }

            const subpageConfigResponse = await this.axiosService.getSubpageConfig(
                shortUuid,
                req.headers,
            );

            if (!subpageConfigResponse.isOk || !subpageConfigResponse.response) {
                const status = subpageConfigResponse.failureStatus ?? 503;
                if (status === 404) this.sendUnavailablePage(res);
                else this.sendTemporaryUnavailablePage(res, status);
                return;
            }

            const subpageConfig = subpageConfigResponse.response;

            if (subpageConfig.webpageAllowed !== true) {
                this.sendUnavailablePage(res);
                return;
            }

            const baseSettings = this.getBaseSettings(subpageConfig.subpageConfigUuid);

            if (!baseSettings.showConnectionKeys) {
                subscriptionInfo.links = [];
                subscriptionInfo.ssConfLinks = {};
            }

            const pageData = getSafeSubscriptionPageData(subscriptionInfo);
            const html = this.indexTemplate({
                metaTitle: 'SKK VPN — подписка',
                metaDescription: 'Состояние подписки SKK VPN и подключение устройства.',
                panelData: Buffer.from(JSON.stringify(pageData)).toString('base64'),
            });

            res.cookie('session', this.generateJwtForCookie(subpageConfig.subpageConfigUuid), {
                httpOnly: true,
                secure: !isDevelopment(),
                maxAge: 1_800_000, // 30 minutes
            });

            res.type('html').send(html);
        } catch {
            this.logger.error('Error while rendering subscription webpage.');
            this.sendTemporaryUnavailablePage(res, 503);
            return;
        }
    }

    private sendUnavailablePage(res: Response): void {
        this.sendStandaloneErrorPage(
            res,
            404,
            'SKK VPN — ссылка недоступна',
            'Ссылка недоступна',
            'Проверьте ссылку или обратитесь в поддержку.',
        );
    }

    private sendTemporaryUnavailablePage(res: Response, status: number): void {
        this.sendStandaloneErrorPage(
            res,
            status,
            'SKK VPN — временно недоступна',
            'Страница временно недоступна',
            'Попробуйте обновить страницу позже или обратитесь в поддержку.',
        );
    }

    private sendStandaloneErrorPage(
        res: Response,
        status: number,
        title: string,
        heading: string,
        message: string,
    ): void {
        res.status(status).type('html').send(`<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light">
<title>${title}</title>
<style>
:root{color-scheme:light;background:#f6f9fc;color:#202c3a;font:500 16px/1.5 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{min-height:100dvh;margin:0;display:grid;place-items:center;padding:24px}
main{width:min(100%,440px);padding:32px;border:1px solid #dbe5ef;border-radius:24px;background:#fff;box-shadow:0 16px 48px #163b5710}
.brand{display:flex;align-items:center;gap:10px;margin-bottom:34px;font-weight:700;letter-spacing:-.03em}
.mark{width:34px;height:34px;display:grid;place-items:center;border-radius:10px;background:#40afef;color:#10283a;font-size:18px}
h1{margin:0;font-size:25px;line-height:1.2;letter-spacing:-.035em}p{margin:12px 0 24px;color:#667789}
a{min-height:44px;display:inline-flex;align-items:center;padding:0 16px;border-radius:12px;background:#087eae;color:white;text-decoration:none;font-weight:600}
a.secondary{background:transparent;color:#087eae;padding:0 8px}
a:focus-visible{outline:3px solid #40afef;outline-offset:3px}
</style>
</head>
<body><main><div class="brand"><span class="mark" aria-hidden="true">S</span>SKK VPN</div>
<h1>${heading}</h1><p>${message}</p>
<a href="https://t.me/skk_manager" rel="noreferrer">Написать в поддержку</a>
<a class="secondary" href="https://github.com/SKK-VPN/skk-subscription-page" rel="noreferrer">Исходный код и лицензии</a>
<p>© 2025 Remnawave · AGPL-3.0-only · Без гарантий</p></main></body>
</html>`);
    }
}
