# Remnawave subscription page integration

The upstream application in this directory is Remnawave Subscription Page 8.0.0, tag object `8b14560973d548acd32575dfe5a5b20bd115fe5a`, resolving to commit `2a125d180240bb4f373871daf1100f9bb0e2ae3f` from `https://github.com/remnawave/subscription-page`. Its upstream `LICENCE` is retained unchanged (AGPL-3.0-only). The source is vendored so the adapter and build inputs can be reviewed together.

SKK changes are limited to the personalized browser webpage renderer, its privacy headers/logging, and the browser UI. The non-browser subscription request/controller and proxy/client behavior are not changed. The separately maintained `apps/web/src/features/subscription/clientApps.ts` is imported by the subscription UI for store and deep-import URLs.

The adapter only accepts canonical HTTPS subscription URLs on `info.netroute.cc`, with no credentials, port, query, or fragment. This allowlist follows the current SKK domain specified for this work. Repository notes also mention the historical `info.skkproxy.icu`; the repository does not prove that the current panel cannot still issue URLs on it or another origin. Confirm this allowlist against the current panel URL settings and a privacy-safe, domain-only metadata sample before releasing. Unknown origins intentionally fail closed.

## Release blocker: AGPL source offer

The upstream application is AGPL-3.0-only. Before operating this modified network service for users, prepare a concrete way for every user interacting with it over a network to obtain the corresponding source for the exact deployed fork, including these changes, applicable build inputs, upstream notices, and the retained license. A private SKK repository alone does not establish that offer. This checkout contains the source for review, but this change does not publish it or establish the user-facing source-offer mechanism. Do not release until that mechanism and its URL are reviewed and ready.

## Staged build

Use the repository root as the Docker build context. This produces a local candidate image and does not deploy it or change the running Remnawave service:

```sh
docker build -f integrations/remnawave-subscription-page/Dockerfile.skk -t skk/remnawave-subscription-page:8.0.0-skk .
```

The Dockerfile copies the frontend `.npmrc` before `npm ci` so the lockfile is installed with its required `legacy-peer-deps=true` setting. Node uses the immutable multi-platform manifest digest `sha256:ac39e4b5fcb2b1b34b20364fd58b2e898f3bb80731ee6f62a7536f9df3d6aadc`; the runtime supervisor is pinned to the version observed in the existing service, `pm2@7.0.3`. The path-filtered `Subscription page CI` workflow performs an actual `docker buildx build --load` without publishing an image, in addition to the integration tests and staged builds. No local full Docker image build has been run for this change.

The image retains the upstream backend entrypoint and public port. Before any rollout, compare the resulting image and compose settings with the existing installation, verify Caddy privacy settings separately, then follow the operator's normal staged service replacement and rollback process. No production host configuration is included here.

## Synthetic verification

The adapter accepts fixed synthetic fixtures only. Tests must assert that the rendered UI receives only `status`, `expiresAt` when applicable, and the original exact `subscriptionUrl` for active subscriptions; a fixed fixture URL must match byte-for-byte across displayed copy text, app import target payload, and decoded QR. Include malformed/unknown URL origins, revoked or unknown, disabled, expired, SRR false, 404, and panel outage cases. Log-capture fixtures should include sentinel path/query/referrer values and assert they never appear. Verify no-store/no-referrer headers on both active and unavailable HTML responses.

The candidate's `AxiosService.getSubscription` method and the upstream subscription controller, service, and client-type middleware were compared byte-for-byte with the pinned source. A mocked Axios unit test (not an HTTP fake-panel comparison) covers synthetic UXWay/Happ/Prizrak-style User-Agent pass-through, x-hwid/IP propagation, explicit `XRAY_JSON` and `MIHOMO` selectors, filtered response headers, and response bytes from a fixed buffer. This verifies the current method contract, not equivalence against a running stock service. No live account, VPN endpoint, or physical client is part of this checkout; these checks cannot claim a client connection works.

The committed `frontend/scripts/verify-qr.mjs` generates the actual QR SVG with the production helper and pipes it to `decode-qr.py`. It uses a fixed synthetic URL and pinned test-only Python packages (`zxing-cpp==3.2.2`, `pillow==13.0.0`), invoked with `uv run --no-project`; the script checks decoded bytes exactly.
