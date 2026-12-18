import { readQuoteState, tomorrowInAustin } from './lib/domain.mjs';

const form = document.querySelector('form[name="quote-request"]');
const service = form.elements.service;
const frequency = form.elements.frequency;
form.elements['preferred-date'].min = tomorrowInAustin();

function alignFrequency() {
  // Keep this enabled so native form submission still includes its value.
  for (const option of frequency.options) {
    option.disabled = (service.value === 'move' && !['', 'one_time'].includes(option.value))
      || (service.value === 'recurring' && option.value === 'one_time');
  }
  if (service.value === 'move') frequency.value = 'one_time';
  if (service.value === 'recurring' && frequency.value === 'one_time') frequency.value = '';
}
alignFrequency();
window.addEventListener('pageshow', alignFrequency);
service.addEventListener('change', alignFrequency);
for (const link of document.querySelectorAll('[data-service]')) {
  link.addEventListener('click', () => { service.value = link.dataset.service; alignFrequency(); });
}
if (new URLSearchParams(location.search).get('from') === 'estimate') {
  let state;
  try { state = readQuoteState(sessionStorage); } catch { /* Native intake still works. */ }
  if (state) {
    const s = state.customerSelections;
    service.value = { standard_clean: 'standard', deep_clean: 'deep', move_in_out: 'move' }[s.service];
    frequency.value = s.frequency;
    form.elements.zip.value = s.zipCode;
    form.elements['home-size'].value = s.bedrooms <= 1 ? 'studio-1-bed' : s.bedrooms >= 4 ? '4-plus-bed' : `${s.bedrooms}-bed`;
    form.elements.bathrooms.value = s.bathrooms >= 4 ? '4-plus' : String(s.bathrooms);
    form.elements['square-footage'].value = s.squareFootageBand;
    form.elements.condition.value = s.condition;
    alignFrequency();
  }
}
