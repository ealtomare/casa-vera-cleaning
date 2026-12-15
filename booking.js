import { readQuoteState, SERVICE_LABELS, FREQUENCY_LABELS, tomorrowInAustin,
  validateSlots, validateBookingReceipt, createLatestRequestGate, QUOTE_STORAGE_KEY } from './lib/domain.mjs';
import { postJson } from './lib/request.mjs';
import { ONLINE_BOOKING_ENABLED, AVAILABILITY_ENDPOINT, BOOKING_ENDPOINT } from './site-config.mjs';

const form = document.querySelector('#booking-form');
const status = document.querySelector('#booking-status');
const fallback = document.querySelector('#booking-fallback');
const summary = document.querySelector('#booking-summary');
let state = null;
try { state = readQuoteState(sessionStorage); } catch { /* Use the contact fallback. */ }

// The unfinished database insert must remain disconnected until its contract passes.
if (!ONLINE_BOOKING_ENABLED || !state) {
  form.hidden = true;
  summary.hidden = true;
  fallback.hidden = false;
} else {
  initialize();
}

function initialize() {
  form.hidden = false;
  summary.hidden = false;
  fallback.hidden = true;
  const selections = state.customerSelections;
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  document.querySelector('#booking-initial-price').textContent = money.format(state.quote.initialPrice);
  document.querySelector('#booking-service-summary').textContent =
    `${SERVICE_LABELS[selections.service]} · ${FREQUENCY_LABELS[selections.frequency]} · ${selections.bedrooms} bedrooms · ${selections.bathrooms} bathrooms`;
  if (state.quote.recurringPrice !== null) {
    document.querySelector('#booking-recurring-price').textContent = money.format(state.quote.recurringPrice);
    document.querySelector('#booking-recurring-label').textContent = `${FREQUENCY_LABELS[state.quote.recurringFrequency]} afterward`;
    document.querySelector('#booking-recurring-block').hidden = false;
  }
  document.querySelector('#bookingZipCode').value = selections.zipCode;
  const date = form.elements.requestedDate;
  const slots = form.elements.selectedSlot;
  const availabilityStatus = document.querySelector('#availability-status');
  const gate = createLatestRequestGate();
  let availabilityController;
  let loadedDate = '';
  let offeredSlots = [];
  let submitting = false;
  let uncertain = false;
  const submit = form.querySelector('button[type="submit"]');
  date.min = tomorrowInAustin();
  submit.disabled = true;

  function resetSlots(message) {
    offeredSlots = [];
    loadedDate = '';
    slots.replaceChildren(new Option(message, ''));
    slots.disabled = true;
    submit.disabled = true;
  }
  date.addEventListener('change', async () => {
    const token = gate.next();
    availabilityController?.abort();
    availabilityController = new AbortController();
    resetSlots('Choose a date first');
    availabilityStatus.textContent = '';
    date.min = tomorrowInAustin();
    if (!date.value || !date.checkValidity()) return;
    const requestedDate = date.value;
    resetSlots('Checking availability…');
    availabilityStatus.textContent = 'Checking appointment times…';
    try {
      const data = await postJson(AVAILABILITY_ENDPOINT, {
        requestedDate, service: selections.service, squareFootageBand: selections.squareFootageBand,
      }, { signal: availabilityController.signal });
      if (!gate.isCurrent(token) || date.value !== requestedDate) return;
      offeredSlots = validateSlots(data, requestedDate);
      loadedDate = requestedDate;
      slots.replaceChildren(new Option(offeredSlots.length ? 'Choose an available time' : 'No times available', ''));
      for (const slot of offeredSlots) slots.add(new Option(slot.label, slot.slotId));
      slots.disabled = offeredSlots.length === 0;
      availabilityStatus.textContent = offeredSlots.length
        ? 'Times shown in Austin local time. Availability is checked again when you submit.'
        : 'No times are available on this date. Please choose another date or contact us.';
    } catch (error) {
      if (!gate.isCurrent(token)) return;
      resetSlots('Unable to load times');
      availabilityStatus.textContent = 'We could not check times. Please call or use the quote request form.';
    }
  });
  slots.addEventListener('change', () => {
    submit.disabled = uncertain || submitting || !slots.value || loadedDate !== date.value;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting || uncertain || !form.reportValidity()) return;
    const chosen = offeredSlots.find(slot => slot.slotId === slots.value);
    if (!chosen || loadedDate !== date.value) {
      status.textContent = 'Please choose a current appointment time.';
      return;
    }
    submitting = true;
    submit.disabled = true;
    submit.textContent = 'Submitting…';
    status.textContent = 'Saving your request…';
    const fields = Object.fromEntries(new FormData(form));
    const body = {
      firstName: String(fields.firstName).trim(), lastName: String(fields.lastName).trim(),
      email: String(fields.email).trim(), phone: String(fields.phone).trim(),
      address: String(fields.address).trim(), city: String(fields.city).trim(),
      zipCode: selections.zipCode, requestedDate: loadedDate,
      selectedSlotId: chosen.slotId, slotLabel: chosen.label, slotStart: chosen.start, slotEnd: chosen.end,
      notes: String(fields.bookingNotes ?? '').trim(), ...selections,
      idempotencyKey: crypto.randomUUID(),
    };
    // Prevent edits while a write is in flight; no automatic write retries.
    for (const control of form.elements) control.disabled = true;
    try {
      const data = await postJson(BOOKING_ENDPOINT, body);
      const receipt = validateBookingReceipt(data);
      try { sessionStorage.removeItem(QUOTE_STORAGE_KEY); } catch { /* No receipt depends on browser storage. */ }
      location.assign(`/thank-you.html?booking=${encodeURIComponent(receipt.bookingReference)}`);
    } catch (error) {
      uncertain = true;
      status.textContent = 'We could not verify receipt of your request. Please call (512) 553-6367 before submitting again so we can check it.';
    } finally {
      submitting = false;
      // A timeout could follow a successful server write. Keep repeat submits blocked.
      submit.textContent = uncertain ? 'Contact us to check your request' : 'Request appointment';
    }
  });
}
