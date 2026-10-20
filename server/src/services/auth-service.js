import jwt from 'jsonwebtoken';
import { httpError } from '../utils/http-error.js';

export function createAuthService({ otpService, users, secret }) {
  return {
    sendOtp: (phone) => otpService.send(phone),
    async verifyOtp(phone, otp) {
      await otpService.verify(phone, otp);
      const user = await users.findOneAndUpdate(
        { phone },
        { $set: { isPhoneVerified: true }, $setOnInsert: { roles: ['requester'] } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      );
      const token = jwt.sign({}, secret, {
        algorithm: 'HS256',
        subject: String(user._id),
        expiresIn: '7d',
      });
      return { token, user: serializeUser(user) };
    },
    async getUser(userId) {
      const user = await users.findById(userId).lean();
      if (!user) throw httpError(401, 'Authentication required');
      return serializeUser(user);
    },
  };
}

function serializeUser(user) {
  return {
    id: String(user._id),
    phone: user.phone,
    roles: user.roles,
    isPhoneVerified: user.isPhoneVerified,
  };
}
