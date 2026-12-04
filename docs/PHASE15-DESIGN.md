# Phase 15 — Security & Optimization

## API

The Fastify server bounds receipt of an entire HTTP request to 30 seconds and keeps its existing 16 KiB body limit. API responses use no-store caching, MIME-sniffing protection, frame restrictions and a no-referrer policy. Production HTTPS mode adds HSTS. These headers apply to the API server. The frontend host supplies its own document and transport policies.

Request completion records contain the method, route template, HTTP status and elapsed time. The logs omit raw URLs, query values, request headers and bodies. Account endpoints keep their per-IP quotas and fixed one-minute windows. The limiter uses a monotonic clock and checks at most one oldest entry when it needs a slot at capacity.

## Client

Training listens for graphics-setting changes instead of reading local storage every second. Combat display clocks skip updates while the tab is hidden. Exploration skips identical telemetry updates. Opening a rewarded arena fetches the tower record once, with subsequent refresh and reward updates still supported.

## Verification

Unit tests cover API response headers and the rate limiter's quotas, expiry order and capacity. The browser combat test changes reduced motion in the same tab and checks the battle artwork. The full CI suite uses disposable PostgreSQL and Chromium. Device FPS and production load are separate measurements.
