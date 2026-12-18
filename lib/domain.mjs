// Shared browser rules. These improve the UI; the server must validate again.
export const SERVICE_LABELS = Object.freeze({
  standard_clean: 'Standard cleaning',
  deep_clean: 'Deep cleaning',
  move_in_out: 'Move-in / move-out cleaning',
});
export const FREQUENCY_LABELS = Object.freeze({
  one_time: 'One time', weekly: 'Weekly', biweekly: 'Every two weeks', monthly: 'Monthly',
});
const SIZE_BANDS = ['under_1000', '1000_1499', '1500_1999', '2000_2499', '2500_2999', '3000_3499'];
const CONDITIONS = ['maintained', 'extra_attention', 'significant_buildup'];
export const QUOTE_STORAGE_KEY = 'casaVeraQuote';

export function normalizeSelections(value) {
  if (!value || typeof value !== 'object') throw new Error('Please check your home details.');
  const result = {
    service: value.service,
    frequency: value.service === 'move_in_out' ? 'one_time' : value.frequency,
    bedrooms: Number(value.bedrooms),
    bathrooms: Number(value.bathrooms),
    squareFootageBand: value.squareFootageBand,
    condition: value.condition,
    zipCode: String(value.zipCode ?? '').trim(),
  };
  const bedroomMissing = value.bedrooms === '' || value.bedrooms == null;
  const bathroomMissing = value.bathrooms === '' || value.bathrooms == null;
  if (!Object.hasOwn(SERVICE_LABELS, result.service) || !Object.hasOwn(FREQUENCY_LABELS, result.frequency)
    || bedroomMissing || !Number.isInteger(result.bedrooms) || result.bedrooms < 0 || result.bedrooms > 6
    || bathroomMissing || ![1, 1.5, 2, 2.5, 3, 3.5, 4, 5].includes(result.bathrooms)
    || !SIZE_BANDS.includes(result.squareFootageBand) || !CONDITIONS.includes(result.condition)
    || !/^\d{5}$/.test(result.zipCode)) {
    throw new Error('Please complete all home details with valid values.');
  }
  return result;
}

function validPrice(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function validateQuoteResponse(data, requestedSelections) {
  const selections = normalizeSelections(requestedSelections);
  if (!data || typeof data !== 'object' || !validPrice(data.initialPrice)) {
    throw new Error('We could not verify this estimate. Please request a quote from our team.');
  }
  if (data.status && !['ok', 'success', 'quoted', 'quote_ready'].includes(data.status)) {
    throw new Error('This request needs a quote from our team.');
  }
  if (data.inputs) {
    const returned = normalizeSelections(data.inputs);
    if (JSON.stringify(returned) !== JSON.stringify(selections)) {
      throw new Error('The estimate does not match your latest answers. Please try again.');
    }
  }
  const recurringPrice = data.recurringPrice ?? null;
  const recurringFrequency = data.recurringFrequency ?? null;
  if (recurringPrice !== null && (!validPrice(recurringPrice)
    || !['weekly', 'biweekly', 'monthly'].includes(recurringFrequency)
    || recurringFrequency !== selections.frequency)) {
    throw new Error('We could not verify the recurring estimate. Please contact our team.');
  }
  if (selections.frequency !== 'one_time' && recurringPrice === null) {
    throw new Error('We need to confirm your recurring price. Please request a quote from our team.');
  }
  return { initialPrice: data.initialPrice, recurringPrice, recurringFrequency };
}

export function makeQuoteState(data, selections, now = Date.now()) {
  const customerSelections = normalizeSelections(selections);
  return { version: 1, createdAt: now, quote: validateQuoteResponse(data, customerSelections), customerSelections };
}

export function readQuoteState(storage, now = Date.now()) {
  // Treat disabled browser storage, old formats, corrupt JSON, and stale estimates alike.
  try {
    const value = JSON.parse(storage.getItem(QUOTE_STORAGE_KEY));
    if (value?.version !== 1 || !Number.isFinite(value.createdAt)
      || value.createdAt > now || now - value.createdAt > 24 * 60 * 60 * 1000) return null;
    return makeQuoteState(value.quote, value.customerSelections, value.createdAt);
  } catch { return null; }
}

export function dateInAustin(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value);
  const part = type => parts.find(p => p.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function tomorrowInAustin(value = new Date()) {
  const [year, month, day] = dateInAustin(value).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1, 12)).toISOString().slice(0, 10);
}

export function validCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateSlots(data, requestedDate, now = Date.now()) {
  if (!validCalendarDate(requestedDate) || !Array.isArray(data?.slots)) {
    throw new Error('We could not verify availability. Please contact us to arrange a time.');
  }
  const seen = new Set();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });
  return data.slots.map(slot => {
    const start = Date.parse(slot.start), end = Date.parse(slot.end);
    const offset = /(?:Z|[+-]\d{2}:\d{2})$/;
    if (typeof slot.slotId !== 'string' || !slot.slotId.trim() || seen.has(slot.slotId)
      || !offset.test(String(slot.start)) || !offset.test(String(slot.end))
      || !Number.isFinite(start) || !Number.isFinite(end) || end <= start || start <= now
      || dateInAustin(new Date(start)) !== requestedDate) {
      throw new Error('We could not verify these appointment times. Please request help scheduling.');
    }
    seen.add(slot.slotId);
    return { slotId: slot.slotId, start: slot.start, end: slot.end,
      label: `${formatter.format(start)} – ${formatter.format(end)}` };
  });
}

export function validateBookingReceipt(data) {
  // A validation response or generic HTTP 200 is not evidence of a saved booking.
  if (!data || !['pending', 'pending_confirmation', 'confirmed'].includes(data.status)
    || typeof data.bookingReference !== 'string' || !data.bookingReference.trim()
    || data.bookingReference.length > 120) {
    throw new Error('We could not verify that your request was saved. Please contact us before trying again.');
  }
  return { status: data.status, bookingReference: data.bookingReference.trim() };
}

export function createLatestRequestGate() {
  let current = 0;
  return { next: () => ++current, isCurrent: token => token === current };
}
