const crypto = require('crypto');
const { env } = require('../config/env');

function generateOtp(length = env.OTP_LENGTH) {
  const digits = '0123456789';
  let otp = '';
  for (let i = 0; i < length; i++) {
    otp += digits[crypto.randomInt(0, digits.length)];
  }
  return otp;
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(otp).digest('hex');
}

async function dispatchOtpSms(phone, otp, purpose) {
  if (env.OTP_PROVIDER === 'mock' || env.NODE_ENV !== 'production') {
    console.info(`[OTP:${env.OTP_PROVIDER}] To=${phone} Purpose=${purpose} Code=${otp}`);
    return;
  }

  throw new Error(`SMS provider "${env.OTP_PROVIDER}" is not configured yet`);
}

module.exports = {
  generateOtp,
  hashOtp,
  dispatchOtpSms,
};
