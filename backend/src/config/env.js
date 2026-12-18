
const dotenv = require('dotenv');
const path = require('path');
const { z } = require('zod');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const envSchema = z
    .object({
        NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
        PORT: z.coerce.number().int().positive().default(5001),
        APP_NAME: z.string().min(1).default('THE HELPER'),
        CORS_ORIGIN: z.string().default('http://localhost:5180'),
        DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
        JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
        JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),

        JWT_ACCESS_EXPIRES_IN: z.string().min(1).default('15m'),
        JWT_REFRESH_EXPIRES_IN: z.string().min(1).default('7d'),

        OTP_PROVIDER: z.enum(['mock', 'msg91', 'twilio']).default('mock'),
        OTP_EXPIRY_MINUTES: z.coerce.number().int().positive().default(5),
        OTP_LENGTH: z.coerce.number().int().min(4).max(8).default(6),

        LOCAL_UPLOAD_DIR: z.string().min(1).default('./uploads'),
        STORAGE_PROVIDER: z.enum(['local', 's3', 'r2']).default('local'),
        STORAGE_BUCKET: z.string().optional(),
        STORAGE_REGION: z.string().optional(),
        STORAGE_ENDPOINT: z.string().optional(),
        STORAGE_ACCESS_KEY_ID: z.string().optional(),
        STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
    })
    .superRefine((data, ctx) => {
        if (data.STORAGE_PROVIDER === 's3' || data.STORAGE_PROVIDER === 'r2') {
            if (!data.STORAGE_BUCKET) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['STORAGE_BUCKET'],
                    message: 'STORAGE_BUCKET is required for cloud storage',
                });
            }

            if (!data.STORAGE_ACCESS_KEY_ID) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['STORAGE_ACCESS_KEY_ID'],
                    message: 'STORAGE_ACCESS_KEY_ID is required for cloud storage',
                });
            }

            if (!data.STORAGE_SECRET_ACCESS_KEY) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['STORAGE_SECRET_ACCESS_KEY'],
                    message: 'STORAGE_SECRET_ACCESS_KEY is required for cloud storage',
                });
            }

            if (data.STORAGE_PROVIDER === 'r2' && !data.STORAGE_ENDPOINT) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['STORAGE_ENDPOINT'],
                    message: 'STORAGE_ENDPOINT is required for Cloudflare R2',
                });
            }

            if (data.STORAGE_PROVIDER === 's3' && !data.STORAGE_REGION) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ['STORAGE_REGION'],
                    message: 'STORAGE_REGION is required for AWS S3',
                });
            }
        }

        if (data.NODE_ENV !== 'production') return;

        if (data.OTP_PROVIDER === 'mock') {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['OTP_PROVIDER'],
                message: 'OTP_PROVIDER=mock is not allowed in production; configure msg91 or twilio',
            });
        }

        if (data.JWT_ACCESS_SECRET.length < 32) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['JWT_ACCESS_SECRET'],
                message: 'Production requires a strong JWT_ACCESS_SECRET (>= 32 chars)',
            });
        }

        if (data.JWT_REFRESH_SECRET.length < 32) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['JWT_REFRESH_SECRET'],
                message: 'Production requires a strong JWT_REFRESH_SECRET (>= 32 chars)',
            });
        }

        if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['JWT_REFRESH_SECRET'],
                message: 'JWT_REFRESH_SECRET must be distinct from JWT_ACCESS_SECRET',
            });
        }

        if (
            !data.DATABASE_URL.startsWith('postgresql://') &&
            !data.DATABASE_URL.startsWith('postgres://')
        ) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['DATABASE_URL'],
                message: 'Production requires an explicit postgresql:// DATABASE_URL',
            });
        }

        const origins = data.CORS_ORIGIN.split(',')
            .map((o) => o.trim())
            .filter(Boolean);

        if (origins.length === 0 || origins.some((o) => o.includes('*'))) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['CORS_ORIGIN'],
                message: 'Production requires explicit CORS_ORIGIN without wildcards (*)',
            });
        }
    });

function parseEnv(sourceEnv = process.env) {
    return envSchema.safeParse(sourceEnv);
}

const parsed = parseEnv(process.env);

if (!parsed.success) {
    console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    process.exit(1);
}

module.exports = { env: parsed.data, parseEnv, envSchema };
