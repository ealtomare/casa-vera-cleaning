# Casa Vera Cleaning

The existing Casa Vera website, prepared for a careful launch with a native Netlify inquiry form and the existing instant-estimate integration.

## Run locally

Use Node 20 or later. There are no npm package dependencies.

```bash
npm test
npm run build
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000`. The local static server does not process Netlify submissions or proxy the estimate route. Use a Netlify preview for both integrations. The native form is processed only after deployment to a Netlify project with form detection enabled.

## What is included

- Responsive homepage, services, service areas, FAQ, contact links and expanded quote intake.
- One accessible, named Netlify form (`quote-request`) and a honeypot.
- Request acknowledgment, privacy notice, missing-page fallback, canonical metadata and sitemap.
- Existing anonymous quote endpoint with validated price/input handling and manual inquiry fallback.
- Booking UI with stale-response protection, Austin-local date handling, storage recovery and verified-receipt requirements.
- An allowlisted `dist/` build. Planning notes, source tests and operations documents are not deployed.

## Deliberate release boundary

`ONLINE_BOOKING_ENABLED` in `site-config.mjs` stays `false` until the actual n8n/Postgres booking insert, capacity rules, idempotency, calendar changes and delivery effects are verified. A quote request continues to use Netlify and remains a request until Casa Vera confirms it.

## Release checks

Netlify runs the tests and builds the public files into `dist/`. Open the PR preview before merging into `main`.

1. Check the home page at desktop and phone widths. Pick a move clean and confirm the one-time frequency.
2. Open the estimator from the quote section. Confirm a valid price and that “Request this cleaning” carries the selections into the form.
3. Confirm the booking page offers a manual inquiry. It must not write to a calendar or accept payment.
4. Send a clearly labeled internal test through the native form. Verify the acknowledgment, one matching submission in Netlify Forms and the corresponding email notification.
5. After the production deploy, verify the published revision, navigation and quote flow on https://casaveratx.com. Avoid double submissions on a slow connection.
