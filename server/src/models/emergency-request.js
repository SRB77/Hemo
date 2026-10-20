import mongoose from 'mongoose';

const emergencyRequestSchema = new mongoose.Schema({
  requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  patientName: { type: String, required: true },
  hospitalName: { type: String, required: true },
  hospitalLocation: {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: { type: [Number], required: true },
  },
  hospitalWardBed: { type: String, required: true },
  bloodGroup: { type: String, required: true },
  unitsNeeded: { type: Number, required: true },
  unitsRemaining: { type: Number, required: true },
  unitsFulfilled: { type: Number, default: 0 },
  urgency: { type: String, required: true },
  status: { type: String, enum: ['ACTIVE', 'FULFILLED', 'CANCELLED', 'EXPIRED'], default: 'ACTIVE' },
  verificationStatus: { type: String, enum: ['PROVISIONAL'], default: 'PROVISIONAL' },
}, { timestamps: true });

export const EmergencyRequest = mongoose.model('EmergencyRequest', emergencyRequestSchema);
