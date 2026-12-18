import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSelections, validateQuoteResponse, makeQuoteState, readQuoteState,
  dateInAustin, tomorrowInAustin, validCalendarDate, validateSlots,
  validateBookingReceipt, createLatestRequestGate,
} from '../lib/domain.mjs';
import { postJson } from '../lib/request.mjs';
import { ONLINE_BOOKING_ENABLED } from '../site-config.mjs';

const home = {
  service: 'deep_clean', frequency: 'biweekly', bedrooms: '3', bathrooms: '2',
  squareFootageBand: '1500_1999', condition: 'extra_attention', zipCode: '78745',
};
const price = { initialPrice: 329, recurringPrice: 178, recurringFrequency: 'biweekly' };
const now = Date.parse('2027-01-01T04:00:00Z');
const slot = { slotId: 'A', start: '2027-01-01T15:00:00Z', end: '2027-01-01T17:00:00Z' };

test('a studio and a half bath are valid, and unrelated fields stay out of estimates', () => {
  const result = normalizeSelections({ ...home, bedrooms: '0', bathrooms: '1.5', name: 'Test' });
  assert.deepEqual(result, { ...home, bedrooms: 0, bathrooms: 1.5 });
});

test('incomplete or unsupported selections are rejected', () => {
  for (const patch of [{ bedrooms: '' }, { bathrooms: '0' }, { zipCode: '787' },
    { service: 'unknown' }, { frequency: 'daily' }, { condition: null }]) {
    assert.throws(() => normalizeSelections({ ...home, ...patch }));
  }
});

test('move-out requests produce one-time estimates even after a recurring selection', () => {
  const move = { ...home, service: 'move_in_out' };
  assert.equal(normalizeSelections(move).frequency, 'one_time');
  assert.equal(validateQuoteResponse({ initialPrice: 250 }, move).recurringPrice, null);
  assert.throws(() => validateQuoteResponse(price, move));
});

test('matching recurring prices are accepted and unrelated data is discarded', () => {
  assert.deepEqual(validateQuoteResponse({ ...price, inputs: home, status: 'quoted' }, home), price);
});

test('manual review, invalid prices and mismatched answers cannot become estimates', () => {
  for (const patch of [{ status: 'manual_review' }, { inputs: { ...home, bedrooms: '4' } },
    { initialPrice: '329' }, { initialPrice: Infinity }, { recurringPrice: 0 },
    { recurringPrice: null }, { recurringFrequency: 'monthly' }]) {
    assert.throws(() => validateQuoteResponse({ ...price, ...patch }, home));
  }
});

test('stored estimates are revalidated and expire after 24 hours', () => {
  const state = makeQuoteState(price, home, now);
  const storage = { getItem: () => JSON.stringify(state) };
  assert.deepEqual(readQuoteState(storage, now + 1000), state);
  assert.equal(readQuoteState(storage, now + 86400001), null);
  assert.equal(readQuoteState(storage, now - 1), null);
  state.quote.initialPrice = -1;
  assert.equal(readQuoteState(storage, now), null);
});

test('missing, corrupt or disabled storage does not block the inquiry fallback', () => {
  for (const getItem of [() => null, () => '{', () => { throw new Error('disabled'); }]) {
    assert.equal(readQuoteState({ getItem }), null);
  }
});

test('Austin dates handle UTC year rollover and daylight saving transitions', () => {
  assert.equal(dateInAustin(now), '2026-12-31');
  assert.equal(tomorrowInAustin(now), '2027-01-01');
  assert.equal(tomorrowInAustin(new Date('2027-03-14T06:30:00Z')), '2027-03-15');
  assert.equal(tomorrowInAustin(new Date('2027-11-07T05:30:00Z')), '2027-11-08');
});

test('invalid dates cannot silently roll over', () => {
  assert.equal(validCalendarDate('2027-02-29'), false);
  assert.equal(validCalendarDate('2028-02-29'), true);
});

test('availability requires unique future slots with an offset on the requested Austin day', () => {
  const check = slots => validateSlots({ slots }, '2027-01-01', now);
  assert.equal(check([slot])[0].slotId, 'A');
  assert.deepEqual(check([]), []);
  assert.throws(() => check([slot, slot]));
  for (const start of [slot.end, '2027-01-01T15:00:00', '2027-01-01T05:00:00Z']) {
    assert.throws(() => check([{ ...slot, start }]));
  }
  assert.throws(() => validateSlots({ slots: [slot] }, '2027-01-01', Date.parse(slot.start)));
});

test('older requests cannot overwrite the latest result', () => {
  const gate = createLatestRequestGate();
  const first = gate.next(), second = gate.next();
  assert.equal(gate.isCurrent(first), false);
  assert.equal(gate.isCurrent(second), true);
});

test('a booking needs a saved reference and an explicit state', () => {
  const receipt = { status: 'pending', bookingReference: 'DEMO-1' };
  assert.deepEqual(validateBookingReceipt(receipt), receipt);
  assert.throws(() => validateBookingReceipt({ ...receipt, status: 'ok' }));
  assert.throws(() => validateBookingReceipt({ ...receipt, bookingReference: ' ' }));
});

test('phase one keeps online appointment writes disabled', () => {
  assert.equal(ONLINE_BOOKING_ENABLED, false);
});

// All network behavior is simulated locally.
const request = (fetchImpl, options) => postJson('/estimate', home, { ...options, fetchImpl });
test('the estimate is posted as JSON', async () => {
  let sent;
  const response = await request((url, init) => { sent = init; return Response.json(price); });
  assert.equal(sent.method, 'POST');
  assert.equal(sent.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(sent.body), home);
  assert.deepEqual(response, price);
});

test('service-area errors and non-JSON responses offer safe recovery', async () => {
  await assert.rejects(request(() => Response.json({ status: 'outside_service_area' }, { status: 422 })), /ZIP/);
  await assert.rejects(request(() => new Response('offline', { status: 503 })), /quote request form/);
});

test('a network failure is not retried automatically', async () => {
  let calls = 0;
  await assert.rejects(request(() => { calls++; throw new TypeError('offline'); }), /could not reach/);
  assert.equal(calls, 1);
});

test('cancellation and timeouts propagate as aborts', async () => {
  const wait = (url, { signal }) => new Promise((resolve, reject) => {
    signal.throwIfAborted();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  await assert.rejects(request(wait, { signal: AbortSignal.abort() }), { name: 'AbortError' });
  await assert.rejects(request(wait, { timeoutMs: 5 }), { name: 'AbortError' });
});

import { readFileSync } from 'node:fs';
const page = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
test('the single Netlify inquiry form preserves its fields, honeypot and acknowledgment', () => {
  const html = page('index.html');
  const forms = html.match(/<form\b[^>]*>[\s\S]*?<\/form>/gi);
  assert.equal(forms.length, 1);
  const [form] = forms;
  assert.match(form, /name="quote-request"/);
  assert.match(form, /data-netlify="true"/);
  assert.match(form, /method="post"/i);
  assert.match(form, /action="\/thank-you"/);
  assert.match(form, /netlify-honeypot="bot-field"/);
  assert.match(form, /name="form-name" value="quote-request"/);
  for (const field of ['bot-field','name','email','phone','zip','service','home-size','frequency',
    'bathrooms','square-footage','preferred-date','condition','pets','message']) {
    assert.ok(form.includes('name="' + field + '"'), field);
  }
  assert.match(page('thank-you.html'), /separate booking confirmation/i);
});

test('a customer can always reach the manual request form', () => {
  assert.match(page('index.html'), /id="quote"/);
  for (const file of ['booking.html','quote.html']) assert.ok(page(file).includes('href="/#quote"'));
  assert.match(page('booking.html'), /id="booking-form" hidden/);
});
