import mongoose from 'mongoose';
import { httpError } from '../utils/http-error.js';

export function createRequestService({ requests }) {
  return {
    async create(userId, input) {
      const { hospitalCoordinates, ...fields } = input;
      return requests.create({ ...fields, requesterId: userId, hospitalLocation: { type: 'Point', coordinates: hospitalCoordinates }, unitsRemaining: input.unitsNeeded });
    },
    list(userId) { return requests.find({ requesterId: userId }).sort({ createdAt: -1 }).lean(); },
    async get(userId, requestId) {
      if (!mongoose.isValidObjectId(requestId)) throw httpError(404, 'Request not found');
      const request = await requests.findOne({ _id: requestId, requesterId: userId }).lean();
      if (!request) throw httpError(404, 'Request not found');
      return request;
    },
  };
}
