import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'test-secret-which-is-at-least-32-characters';
const token = jwt.sign({}, secret, { subject: 'user-1' });
const payload = { patientName: 'Patient', hospitalName: 'City Hospital', hospitalCoordinates: [77.2, 28.6], hospitalWardBed: 'ICU 4', bloodGroup: 'B+', unitsNeeded: 2, urgency: 'IMMEDIATE_2HR' };
function appForTests({ showDebugOtp = true } = {}) {
  const saved = [];
  return createApp({ jwtSecret: secret, clientOrigin: 'http://localhost:5173', showDebugOtp, checkHealth: async () => ({ mongodb: true, redis: true }),
    authService: { sendOtp: async () => '1234', verifyOtp: async () => ({ token, user: { id: 'user-1' } }), getUser: async () => ({ id: 'user-1' }) },
    requestService: { create: async (id, input) => { const item = { id: '1', requesterId: id, ...input }; saved.push(item); return item; }, list: async (id) => saved.filter((item) => item.requesterId === id), get: async (id) => saved.find((item) => item.requesterId === id) },
  });
}

test('OTP validates phone and only exposes debug code when enabled', async () => {
  let response = await request(appForTests()).post('/api/auth/send-otp').send({ phone: '123' });
  assert.equal(response.status, 400);
  response = await request(appForTests()).post('/api/auth/send-otp').send({ phone: '+919876543210' });
  assert.equal(response.body.debugOtp, '1234');
  response = await request(appForTests({ showDebugOtp: false })).post('/api/auth/send-otp').send({ phone: '+919876543210' });
  assert.equal(response.body.debugOtp, undefined);
});

test('request endpoints require a valid JWT and reject invalid fields', async () => {
  const app = appForTests();
  assert.equal((await request(app).post('/api/requests').send(payload)).status, 401);
  assert.equal((await request(app).post('/api/requests').set('Authorization', 'Bearer invalid').send(payload)).status, 401);
  const response = await request(app).post('/api/requests').set('Authorization', `Bearer ${token}`).send({ ...payload, hospitalCoordinates: [200, 28], unitsNeeded: 0 });
  assert.equal(response.status, 400);
});

test('authenticated requester creates and retrieves their request', async () => {
  const app = appForTests();
  const auth = `Bearer ${token}`;
  const created = await request(app).post('/api/requests').set('Authorization', auth).send(payload);
  assert.equal(created.status, 201);
  assert.equal(created.body.request.requesterId, 'user-1');
  const list = await request(app).get('/api/requests/mine').set('Authorization', auth);
  assert.equal(list.body.requests.length, 1);
  const me = await request(app).get('/api/auth/me').set('Authorization', auth);
  assert.equal(me.body.user.id, 'user-1');
});
