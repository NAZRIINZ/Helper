const { Language, RoleName } = require('@prisma/client');
const { z } = require('zod');

const indianPhoneRegex = /^(\+91)?[6-9]\d{9}$/;

function normalizePhone(phone) {
  const cleaned = phone.replace(/[\s-]/g, '');
  return cleaned.startsWith('+91') ? cleaned : `+91${cleaned}`;
}

const requestOtpSchema = z.object({
  phone: z.string().regex(indianPhoneRegex, 'Enter a valid 10-digit Indian mobile number'),
  purpose: z.enum(['LOGIN', 'REGISTER', 'PASSWORD_RESET']).default('LOGIN'),
});

const verifyOtpSchema = z.object({
  phone: z.string().regex(indianPhoneRegex, 'Enter a valid 10-digit Indian mobile number'),
  otp: z.string().min(4).max(8),
  purpose: z.enum(['LOGIN', 'REGISTER', 'PASSWORD_RESET']).default('LOGIN'),
  fullName: z.string().min(2).max(150).optional(),
  role: z.enum([RoleName.CUSTOMER, RoleName.WORKER]).optional(),
  preferredLanguage: z.nativeEnum(Language).optional(),
  deviceInfo: z.string().max(255).optional(),
});

const passwordLoginSchema = z.object({
  identifier: z.string().min(3, 'Phone or email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  deviceInfo: z.string().max(255).optional(),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string().min(10),
});

module.exports = {
  normalizePhone,
  requestOtpSchema,
  verifyOtpSchema,
  passwordLoginSchema,
  refreshTokenSchema,
};
