import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  isPhoneVerified: { type: Boolean, default: true },
  roles: { type: [String], default: ['requester'] },
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
