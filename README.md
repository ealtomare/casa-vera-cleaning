# Casa Vera Cleaning

The existing Casa Vera website, prepared for a careful launch with a native Netlify inquiry form and the existing instant-estimate integration.

## Run locally

Use Node 20 or later. There are no npm package dependencies.

```bash
npm test
npm run build
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000`. The local static server does not process Netlify submissions. The native form is processed only after deployment to a Netlify project with form detection enabled.

## What is included

- Responsive homepage, services, service areas, FAQ, contact links and expanded quote intake.
- One accessible, named Netlify form (`quote-request`) and a honeypot.
- Request acknowledgment, privacy notice, missing-page fallback, canonical metadata and sitemap.
- Existing anonymous quote endpoint with validated price/input handling and manual inquiry fallback.
- Booking UI with stale-response protection, Austin-local date handling, storage recovery and verified-receipt requirements.
- An allowlisted `dist/` build. Planning notes, source tests and operations documents are not deployed.

## Deliberate release boundary

`ONLINE_BOOKING_ENABLED` in `site-config.mjs` stays `false` until the actual n8n/Postgres booking insert, capacity rules, idempotency, calendar changes and delivery effects are verified. This preserves the prior instruction to leave the unfinished `Create Pending Website Booking` node disconnected. A quote request continues to use Netlify and remains a request until Casa Vera confirms it.

The quote page is kept available at `/quote.html` for integration review. The homepage's primary action remains the native inquiry form. The anonymous pricing endpoint returned a valid quote during the December 15, 2026 review; its financial viability and current staffing are separate business decisions.

See [deployment](docs/DEPLOYMENT.md), [backend contract](docs/BACKEND_CONTRACT.md), [project specification](planning/PROJECT_SPEC.md), and [stack evidence](planning/STACK_USAGE.md).

## Origin

Repository: https://github.com/ealtomare/casa-vera-cleaning

Implementation baseline: `865a58c15d50479a165e50d036d4532fb6fb2b2c`. The baseline quote JavaScript, booking JavaScript and CSS matched the public site on December 15, 2026. Changes were developed on `work/casa-vera-launch-completion`.
