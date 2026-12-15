// Keep checkout/booking writes off until the existing database workflow is verified.
// This does not disable the Netlify quote-request form on the homepage.
export const ONLINE_BOOKING_ENABLED = false;
export const QUOTE_ENDPOINT = 'https://hooks.casaveratx.com/webhook/casavera-quote';
export const AVAILABILITY_ENDPOINT = 'https://hooks.casaveratx.com/webhook/casavera-availability';
export const BOOKING_ENDPOINT = 'https://hooks.casaveratx.com/webhook/casavera-booking';
