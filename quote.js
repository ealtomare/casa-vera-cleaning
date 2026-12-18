import { normalizeSelections, makeQuoteState, QUOTE_STORAGE_KEY, createLatestRequestGate } from './lib/domain.mjs';
import { postJson } from './lib/request.mjs';
import { QUOTE_ENDPOINT, ONLINE_BOOKING_ENABLED } from './site-config.mjs';

const form = document.querySelector('#quote-form');
const service = form.elements.service;
const frequency = form.elements.frequency;
const button = document.querySelector('#quote-button');
const status = document.querySelector('#form-status');
const result = document.querySelector('#quote-result');
const continueButton = document.querySelector('#continue-button');
const gate = createLatestRequestGate();
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
let controller;
let canContinue = false;

function forgetEstimate() {
  gate.next();
  controller?.abort();
  canContinue = false;
  result.hidden = true;
  status.textContent = '';
  button.disabled = false;
  button.textContent = 'Get my estimate';
  try { sessionStorage.removeItem(QUOTE_STORAGE_KEY); } catch { /* The fallback form needs no storage. */ }
}

service.addEventListener('change', () => {
  frequency.disabled = service.value === 'move_in_out';
  if (frequency.disabled) frequency.value = 'one_time';
  forgetEstimate();
});
form.addEventListener('input', forgetEstimate);
form.addEventListener('change', forgetEstimate);

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  forgetEstimate();
  const token = gate.next();
  controller = new AbortController();
  button.disabled = true;
  button.textContent = 'Calculating…';
  status.textContent = 'Checking your estimate…';
  try {
    const fields = Object.fromEntries(new FormData(form));
    if (service.value === 'move_in_out') fields.frequency = 'one_time';
    const selections = normalizeSelections(fields);
    const data = await postJson(QUOTE_ENDPOINT, selections, { signal: controller.signal });
    if (!gate.isCurrent(token)) return;
    if (data?.status === 'manual_review') {
      status.textContent = 'This home needs a customized quote. Please use the request form or call our team.';
      return;
    }
    const state = makeQuoteState(data, selections);
    document.querySelector('#initial-price').textContent = money.format(state.quote.initialPrice);
    const recurring = document.querySelector('#recurring-price-block');
    recurring.hidden = state.quote.recurringPrice === null;
    if (!recurring.hidden) {
      document.querySelector('#recurring-price').textContent = money.format(state.quote.recurringPrice);
      const labels = { weekly: 'Future weekly cleanings', biweekly: 'Future cleanings every two weeks', monthly: 'Future monthly cleanings' };
      document.querySelector('#recurring-label').textContent = labels[state.quote.recurringFrequency];
    }
    document.querySelector('#quote-message').textContent = 'Estimate only. Applicable sales tax is additional. We will confirm the scope, final price, and appointment separately.';
    try {
      sessionStorage.setItem(QUOTE_STORAGE_KEY, JSON.stringify(state));
      canContinue = true;
    } catch {
      canContinue = false;
    }
    continueButton.textContent = ONLINE_BOOKING_ENABLED && canContinue ? 'Choose a time' : 'Request this cleaning';
    status.textContent = '';
    result.hidden = false;
    result.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  } catch (error) {
    if (gate.isCurrent(token)) status.textContent = error.name === 'AbortError'
      ? 'The estimate service did not respond in time. You can request a quote from our team below.'
      : error.message;
  } finally {
    if (gate.isCurrent(token)) { button.disabled = false; button.textContent = 'Get my estimate'; }
  }
});
continueButton.addEventListener('click', () => {
  location.href = ONLINE_BOOKING_ENABLED && canContinue ? '/booking' : (canContinue ? '/?from=estimate#quote' : '/#quote');
});

// Enable submission only after the estimate handler is ready.
button.disabled = false;
