'use strict';
/* OTP delivery.
   OTP_MODE=demo  -> fixed code 123456, shown on screen (client demos only, NOT secure)
   OTP_MODE=log   -> random code printed to the server log (staging / testing)
   OTP_MODE=sms   -> calls sendSms() below. Wire in your provider (MSG91, Twilio, Gupshup...). */
async function sendSms(phone, message) {
  // Example (Twilio-style) — replace with your provider's real API call:
  //   await fetch('https://api.example-sms.com/send', { method: 'POST', headers: {...}, body: JSON.stringify({ to: '+91' + phone, text: message }) });
  throw new Error('SMS provider is not configured. Implement sendSms() in sms.js or set OTP_MODE=log.');
}
module.exports = { sendSms };
