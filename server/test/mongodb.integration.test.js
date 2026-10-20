import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/user.js';
import { EmergencyRequest } from '../src/models/emergency-request.js';
import { createAuthService } from '../src/services/auth-service.js';
import { createRequestService } from '../src/services/request-service.js';

const mongoUri = process.env.TEST_MONGO_URI;
test('MongoDB persists requester and scopes request retrieval (OTP provider is mocked)', { skip: !mongoUri }, async () => {
  await mongoose.connect(mongoUri);
  if (!mongoose.connection.name.startsWith('raktsetu_test_')) {
    await mongoose.disconnect();
    throw new Error('TEST_MONGO_URI must select a database beginning with raktsetu_test_');
  }
  try {
    await mongoose.connection.dropDatabase();
    const secret = 'integration-test-secret-at-least-32-characters';
    const otpService = { send: async () => '1234', verify: async (_phone, otp) => { if (otp !== '1234') throw Object.assign(new Error('Invalid or expired code'), { status: 400 }); } };
    const app = createApp({ authService: createAuthService({ otpService, users: User, secret }), requestService: createRequestService({ requests: EmergencyRequest }), jwtSecret: secret, clientOrigin: 'http://localhost:5173', showDebugOtp: true, checkHealth: async () => ({ mongodb: true, redis: true }) });
    const login = await request(app).post('/api/auth/verify-otp').send({ phone: '+919876543210', otp: '1234' });
    assert.equal(login.status, 200);
    const auth = `Bearer ${login.body.token}`;
    const payload = { patientName: 'Patient', hospitalName: 'City Hospital', hospitalCoordinates: [77.2, 28.6], hospitalWardBed: 'ICU 4', bloodGroup: 'B+', unitsNeeded: 2, urgency: 'IMMEDIATE_2HR' };
    const created = await request(app).post('/api/requests').set('Authorization', auth).send(payload);
    assert.equal(created.status, 201);
    assert.equal(created.body.request.unitsRemaining, 2);
    const fetched = await request(app).get(`/api/requests/${created.body.request._id}`).set('Authorization', auth);
    assert.equal(fetched.body.request.hospitalLocation.coordinates[0], 77.2);
    const other = await request(app).post('/api/auth/verify-otp').send({ phone: '+919876543211', otp: '1234' });
    assert.equal((await request(app).get(`/api/requests/${created.body.request._id}`).set('Authorization', `Bearer ${other.body.token}`)).status, 404);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
