# Cory Shield — Security status report

Date: 2026-12-19  
Scope: read-only production audit plus isolated security branch and sandbox tests.  
Production changes: **none**. No merge or production Worker deployment was performed.

## Verified production findings

### High priority

1. **Main API Worker has no explicit origin allowlist configured.** The deployed `cory-ai-api` was observed without `ALLOWED_ORIGINS`; its current code has a permissive fallback when that variable is absent. Configure an exact allowlist before replacing the Worker. The security candidate fails closed instead.
2. **Main API Worker has no dedicated Rate Limiting bindings.** The production API's chat/vision/TTS paths are not protected by the new per-route bindings yet. The isolated test Worker has separate bindings and has passed burst tests; this does not mean production is protected.
3. **CORS is not authentication.** Both API and TTS are public endpoints. An allowlisted browser origin prevents ordinary cross-origin browser access, but non-browser clients can forge an `Origin` header. A public caller may still attempt to consume provider quota. Plan a server-verified challenge (for example, Turnstile) or a short-lived signed request flow before treating origin checks as abuse prevention.

### Medium priority

4. **Production API health response reveals implementation details.** It currently reports provider configuration flags and model name. The API security candidate returns a minimal health response.
5. **Production TTS body-size check happens after `request.text()`.** The existing Worker reads the complete body before checking its byte length. The staged candidate enforces the 8 KiB cap while streaming.
6. **Production TTS health reveals whether its provider key is configured.** The staged candidate removes that detail.
7. **Production TTS CORS accepts a broad pattern of Cory Preview subdomains.** The staged candidate uses an exact environment allowlist.
8. **Production TTS uses a binding named `CHAT_RATE_LIMITER`.** It is present and functioning as configured, but the name is misleading. The candidate uses `TTS_RATE_LIMITER`; a migration must create the new binding before cutover.
9. **Production frontend is served from GitHub Pages.** The `_headers` file in this security branch applies to Cloudflare Pages Preview, not automatically to the existing GitHub Pages production site. Do not assume Preview security headers protect the live frontend.

### Edge protection limitation

The connected Cloudflare account currently returned no active zones. The Workers use `workers.dev` hostnames. Cloudflare recommends a custom domain or Worker Route for production workloads; zone WAF custom rules and zone-level rate limits require traffic on a zone-controlled hostname. A custom domain/zone setup is a separate migration and must not be improvised during this branch.

## Work completed in the isolated branch

- DOM rendering in Preview no longer uses the identified unsafe `innerHTML` paths for history/typing indicators.
- API security candidate adds strict origin handling, fail-closed route limiters, request-size checks, and reduced health output.
- Security headers added for Cloudflare Pages Preview.
- Dedicated API sandbox Worker has no provider keys and never calls AI/TTS providers.
- GitHub Actions checks CORS, health response, oversized bodies and the three sandbox rate limiters.
- TTS Worker candidate adds exact origin allowlist, minimal health response, fail-closed limiter, bounded streaming body reader, and generic provider errors.
- Ten mocked TTS candidate runtime tests pass. The provider fetch is replaced with a local stub; no ElevenLabs request or credit is used.

## Test status

Latest successful run: [GitHub Actions 50507255068](https://github.com/gio09062009-droid/Cory-ia-preview/actions/runs/50507255068).

It passed:
- Static validation of the TTS candidate.
- 10 mocked TTS runtime tests.
- Sandbox API HTTP checks, including CORS, body limit, and observed 429 responses from chat, vision and TTS limiters.

Latest Preview deployment: `92b5d49dc83a54664dff9b13a163b7feead0b978`, status successful.

## Not yet verified

- Full browser-based behavior in multiple browsers.
- Production rate-limit behavior after safe rollout.
- Actual WAF/managed-rule coverage (no active zone is available in the connected account).
- Load testing at scale.
- Abuse resistance against distributed clients or IP rotation.
- Provider voice generation with the staged candidate (deliberately not tested to avoid spending credits).

## Release gate

Do not merge or deploy the candidates until:
1. Exact production origins and Preview origins are confirmed.
2. Required API and TTS rate-limit bindings are created.
3. The TTS limiter binding migration is planned without removing the existing binding early.
4. Provider secrets are confirmed to remain Cloudflare secret bindings.
5. Browser smoke tests pass against Preview.
6. A rollback path and maintenance window are agreed.
