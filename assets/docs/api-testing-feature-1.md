# Feature 1: Manual API Testing

This guide tests the development API in a browser without installing Postman. It covers phone OTP and creating and retrieving a request. Donor dispatch is a later feature.

## Start the services

From the project root, run:

```sh
docker compose up --build
```

Open [http://localhost:5000/api/health](http://localhost:5000/api/health). A healthy response has `status: "HEALTHY"` and both dependencies set to `true`. Leave this tab open and open the browser's developer tools **Console**. Run the JavaScript snippets below in order, in that same tab. This uses the local API's own origin, so a separate online API client and cross-origin configuration are unnecessary.

These examples use fictitious patient details and a test phone number. The development OTP shown in the response is a mock; it is not sent by SMS.

If you need to repeat a snippet, reload the tab first and rerun the sequence: the browser console retains the `const` variables declared below.

## 1. Request a code

```js
const phone = '+919876543210';
const otpResponse = await fetch('/api/auth/send-otp', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ phone }),
});
const otpResult = await otpResponse.json();
console.log(otpResponse.status, otpResult);
```

Expected: `200`, `success: true`, and `debugOtp` containing a four-digit code in development mode. The code expires after five minutes.

## 2. Verify the code and get a token

```js
const verifyResponse = await fetch('/api/auth/verify-otp', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ phone, otp: otpResult.debugOtp }),
});
const verifyResult = await verifyResponse.json();
console.log(verifyResponse.status, verifyResult);
const token = verifyResult.token;
```

Expected: `200`, `success: true`, a `token` and a user with the supplied phone number. The code is consumed after a successful verification. Treat the token as private; do not share it in screenshots or messages.

## 3. Check the signed-in user

```js
const meResponse = await fetch('/api/auth/me', {
  headers: { Authorization: `Bearer ${token}` },
});
console.log(meResponse.status, await meResponse.json());
```

Expected: `200` and the authenticated user's details.

## 4. Create an emergency request

```js
const createResponse = await fetch('/api/requests', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify({
    patientName: 'Demo Patient',
    hospitalName: 'Demo Hospital',
    hospitalCoordinates: [77.209, 28.6139],
    hospitalWardBed: 'ICU 4',
    bloodGroup: 'B+',
    unitsNeeded: 2,
    urgency: 'IMMEDIATE_2HR',
  }),
});
const createResult = await createResponse.json();
console.log(createResponse.status, createResult);
const requestId = createResult.request._id;
```

Expected: `201`, `success: true`, a request with `status: "ACTIVE"`, `unitsNeeded: 2`, `unitsRemaining: 2`, and `unitsFulfilled: 0`. Coordinates are `[longitude, latitude]`. At this stage `ACTIVE` means the request was saved; matching and notifications are not implemented yet.

## 5. List and retrieve requests

```js
const listResponse = await fetch('/api/requests/mine', {
  headers: { Authorization: `Bearer ${token}` },
});
console.log(listResponse.status, await listResponse.json());

const getResponse = await fetch(`/api/requests/${requestId}`, {
  headers: { Authorization: `Bearer ${token}` },
});
console.log(getResponse.status, await getResponse.json());
```

Expected: both return `200`; the list and detail contain the request just created. Request details are limited to their owner.

## 6. Check failure responses

```js
const missingAuth = await fetch('/api/requests/mine');
console.log(missingAuth.status, await missingAuth.json());

const invalidInput = await fetch('/api/requests', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify({ unitsNeeded: 0 }),
});
console.log(invalidInput.status, await invalidInput.json());
```

Expected: missing authorization returns `401`; invalid input returns `400` with field-level details. To check isolation, repeat authentication with a different test phone and use its token to fetch the first user's request: it should return `404`.

When reporting a problem, share the endpoint, HTTP status and sanitized response. Remove the bearer token, OTP, phone number and any real patient information first.
