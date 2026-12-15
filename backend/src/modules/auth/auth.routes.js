const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { env } = require('../../config/env');
const { authenticate } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const {
  passwordLoginSchema,
  refreshTokenSchema,
  requestOtpSchema,
  verifyOtpSchema,
} = require('./auth.schema');
const authService = require('./auth.service');

const router = Router();

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 200 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many OTP requests. Please wait before trying again.',
  },
});

const authAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 500 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many authentication attempts. Please try again later.',
  },
});

router.post('/otp/request', otpLimiter, validate({ body: requestOtpSchema }), async (req, res, next) => {
  try {
    const result = await authService.requestOtp(req.body.phone, req.body.purpose);
    sendSuccess(res, result, 'OTP sent successfully');
  } catch (err) {
    next(err);
  }
});

router.post('/otp/verify', authAttemptLimiter, validate({ body: verifyOtpSchema }), async (req, res, next) => {
  try {
    const result = await authService.verifyOtpAndAuthenticate({
      ...req.body,
      ipAddress: req.ip,
    });
    sendSuccess(res, result, 'Authentication successful');
  } catch (err) {
    next(err);
  }
});

router.post('/login', authAttemptLimiter, validate({ body: passwordLoginSchema }), async (req, res, next) => {
  try {
    const result = await authService.loginWithPassword({
      ...req.body,
      ipAddress: req.ip,
    });
    sendSuccess(res, result, 'Login successful');
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', validate({ body: refreshTokenSchema }), async (req, res, next) => {
  try {
    const result = await authService.refreshAccessToken(req.body.refreshToken);
    sendSuccess(res, result, 'Token refreshed');
  } catch (err) {
    next(err);
  }
});

router.post('/logout', validate({ body: refreshTokenSchema }), async (req, res, next) => {
  try {
    await authService.logoutUser(req.body.refreshToken);
    sendSuccess(res, null, 'Logged out successfully');
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const profile = await authService.getCurrentUserProfile(req.user.id);
    sendSuccess(res, profile, 'Profile fetched');
  } catch (err) {
    next(err);
  }
});

module.exports = router;
