import { createHash, randomInt } from 'node:crypto';
import { httpError } from '../utils/http-error.js';

const OTP_TTL_SECONDS = 300;
const MAX_VERIFICATION_ATTEMPTS = 5;

const verifyScript = `
local data = redis.call('GET', KEYS[1])
if not data then return 0 end
local otp = cjson.decode(data)
if otp.digest == ARGV[1] then redis.call('DEL', KEYS[1]); return 1 end
otp.attempts = otp.attempts + 1
if otp.attempts >= tonumber(ARGV[2]) then redis.call('DEL', KEYS[1]) else redis.call('SET', KEYS[1], cjson.encode(otp), 'KEEPTTL') end
return 0`;

export function createOtpService({ redis, secret }) {
  const digest = (phone, otp) => createHash('sha256').update(`${secret}:${phone}:${otp}`).digest('hex');
  return {
    async send(phone) {
      const otp = String(randomInt(0, 10000)).padStart(4, '0');
      await redis.set(`otp:${phone}`, JSON.stringify({ digest: digest(phone, otp), attempts: 0 }), 'EX', OTP_TTL_SECONDS);
      return otp;
    },
    async verify(phone, otp) {
      const result = await redis.eval(verifyScript, 1, `otp:${phone}`, digest(phone, otp), MAX_VERIFICATION_ATTEMPTS);
      if (result !== 1) throw httpError(400, 'Invalid or expired code');
    },
  };
}
