export async function postJson(url, body, { signal, timeoutMs = 15000, fetchImpl = fetch } = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response;
    try {
      response = await fetchImpl(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: controller.signal,
      });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new Error('We could not reach the online service. Please request a quote from our team below or call us.');
    }
    let data;
    try { data = await response.json(); }
    catch { throw new Error('Our online service is temporarily unavailable. Please use the quote request form.'); }
    if (!response.ok) {
      if (data?.status === 'outside_service_area') throw new Error('We need to check service availability for this ZIP code. Please contact us.');
      throw new Error('We could not complete the request. Please check your details or contact us.');
    }
    return data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
