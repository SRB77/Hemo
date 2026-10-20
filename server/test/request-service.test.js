import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestService } from '../src/services/request-service.js';

test('request creation stores hospital coordinates and initializes remaining units', async () => {
  const service = createRequestService({ requests: { create: async (record) => record } });
  const result = await service.create('requester', { hospitalCoordinates: [77.2, 28.6], unitsNeeded: 2 });
  assert.deepEqual(result.hospitalLocation, { type: 'Point', coordinates: [77.2, 28.6] });
  assert.equal(result.unitsRemaining, 2);
  assert.equal(result.requesterId, 'requester');
});

test('request retrieval is scoped to its owner', async () => {
  let filter;
  const service = createRequestService({ requests: { findOne: (value) => { filter = value; return { lean: async () => null }; } } });
  await assert.rejects(service.get('owner', '507f1f77bcf86cd799439011'), { status: 404 });
  assert.deepEqual(filter, { _id: '507f1f77bcf86cd799439011', requesterId: 'owner' });
});
