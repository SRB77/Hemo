import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error-handler.js';

const phoneSchema = z.string().regex(/^\+[1-9]\d{1,14}$/, 'Use E.164 format, e.g. +919876543210');
const sendSchema = z.object({ phone: phoneSchema }).strict();
const verifySchema = sendSchema.extend({ otp: z.string().regex(/^\d{4}$/) });

export function createAuthRoutes({ authService, authenticate, showDebugOtp }) {
  const router = Router();
  router.post('/send-otp', asyncHandler(async (req, res) => {
    const { phone } = sendSchema.parse(req.body);
    const otp = await authService.sendOtp(phone);
    res.json({ success: true, message: 'Development OTP generated (valid for 5 minutes)', ...(showDebugOtp ? { debugOtp: otp } : {}) });
  }));
  router.post('/verify-otp', asyncHandler(async (req, res) => {
    const { phone, otp } = verifySchema.parse(req.body);
    res.json({ success: true, ...await authService.verifyOtp(phone, otp) });
  }));
  router.get('/me', authenticate, asyncHandler(async (req, res) => res.json({ success: true, user: await authService.getUser(req.userId) })));
  return router;
}
