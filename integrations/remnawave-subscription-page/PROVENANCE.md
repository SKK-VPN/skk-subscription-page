# Remnawave subscription page integration

The upstream application in this directory is Remnawave Subscription Page 8.0.0, tag object `8b14560973d548acd32575dfe5a5b20bd115fe5a`, resolving to commit `2a125d180240bb4f373871daf1100f9bb0e2ae3f` from `https://github.com/remnawave/subscription-page`. Its upstream `LICENCE` is retained unchanged (AGPL-3.0-only). The source is vendored so the adapter and build inputs can be reviewed together.

SKK changes are limited to the personalized browser webpage renderer, its privacy headers/logging, and the browser UI. The non-browser subscription request/controller and proxy/client behavior are not changed. The separately maintained `apps/web/src/features/subscription/clientApps.ts` is imported by the subscription UI for store and deep-import URLs.

The adapter only accepts canonical HTTPS subscription URLs on `info.netroute.cc`, with no credentials, port, query, or fragment. This allowlist follows the current SKK domain specified for this work. Repository notes also mention the historical `info.skkproxy.icu`; the repository does not prove that the current panel cannot still issue URLs on it or another origin. Confirm this allowlist against the current panel URL settings and a privacy-safe, domain-only metadata sample before releasing. Unknown origins intentionally fail closed.

## Public source offer and release mapping

The public source repository is [`SKK-VPN/skk-subscription-page`](https://github.com/SKK-VPN/skk-subscription-page). Its root README identifies the corresponding SKK monorepo snapshot. The deployed application must link to this repository without subscription query data or a referrer.

The upstream program is Remnawave Subscription Page 8.0.0, source commit `2a125d180240bb4f373871daf1100f9bb0e2ae3f`. The public repository retains its AGPL-3.0-only license as root `LICENSE` and upstream `integrations/remnawave-subscription-page/LICENCE`, along with the Geist and geo asset notices. The page displays the upstream copyright notice, license identifier, no-warranty notice, and a link to source and licenses.

Before each deployment, mirror the exact source used for the image to the public repository and verify its tracked integration and shared client-guide files byte-for-byte against the monorepo snapshot. Update the public README with the monorepo commit and record the public commit and image digest in the release record; do not try to embed a commit's own hash in its contents. Keep root `LICENSE`, upstream `LICENCE`, and the asset notices intact. The source offer must correspond to the version actually deployed.

## Staged build

Use the repository root as the Docker build context. This produces a local candidate image and does not deploy it or change the running Remnawave service:

```sh
docker build -f integrations/remnawave-subscription-page/Dockerfile.skk -t skk/remnawave-subscription-page:8.0.0-skk .
```

The Dockerfile copies the frontend `.npmrc` before `npm ci` so the lockfile is installed with its required `legacy-peer-deps=true` setting. Node uses the immutable multi-platform manifest digest `sha256:ac39e4b5fcb2b1b34b20364fd58b2e898f3bb80731ee6f62a7536f9df3d6aadc`; the runtime supervisor is pinned to the version observed in the existing service, `pm2@7.0.3`. The path-filtered `Subscription page CI` workflow performs an actual `docker buildx build --load` without publishing an image, in addition to the integration tests and staged builds. No local full Docker image build has been run for this change.

The image retains the upstream backend entrypoint and public port. Before any rollout, compare the resulting image and compose settings with the existing installation, verify Caddy privacy settings separately, then follow the operator's normal staged service replacement and rollback process. No production host configuration is included here.

## Synthetic verification

The adapter accepts fixed synthetic fixtures only. Tests must assert that the rendered UI receives only `status`, `expiresAt` when applicable, and the original exact `subscriptionUrl` for active subscriptions; a fixed fixture URL must match byte-for-byte across displayed copy text, app import target payload, and decoded QR. Include malformed/unknown URL origins, revoked or unknown, disabled, expired, SRR false, 404, and panel outage cases. Log-capture fixtures should include sentinel path/query/referrer values and assert they never appear. Verify no-store/no-referrer headers on both active and unavailable HTML responses.

The candidate's `AxiosService.getSubscription` method and the upstream subscription controller, service, and client-type middleware were compared byte-for-byte with the pinned source. A path-filtered GitHub Actions check builds the candidate and pulls the immutable stock 8.0.0 image digest for `linux/amd64`; no image is published. The HTTP differential compares 12 synthetic client, format, HWID, and panel-error scenarios, including response bytes and headers. Six further synthetic scenarios check the browser HTML, safe data, errors, session and JavaScript asset delivery. Generated configuration and metadata are validated against upstream schemas. No live account, VPN endpoint, or physical client is part of these checks, so the test does not prove end-to-end VPN connectivity or production URL coverage.

The committed `frontend/scripts/verify-qr.mjs` generates the actual QR SVG with the production helper and pipes it to `decode-qr.py`. It uses a fixed synthetic URL and pinned test-only Python packages (`zxing-cpp==3.2.2`, `pillow==13.0.0`), invoked with `uv run --no-project`; the script checks decoded bytes exactly.
