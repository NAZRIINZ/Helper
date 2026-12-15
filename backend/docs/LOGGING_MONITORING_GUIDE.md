# THE HELPER — Logging, Monitoring & Operational Error Handling Guide

## 1. Structured Logging Format & Levels
- **Implementation**: `backend/src/utils/logger.js` (`createLogger`, `logger`)
- **Format**: Single-line JSON written to `stdout` (`info`, `warn`, `debug`) and `stderr` (`error`).
- **Standard Fields**:
  - `timestamp` (ISO-8601 UTC)
  - `level` (`error` | `warn` | `info` | `debug`)
  - `message`
  - `requestId` (when scoped to an HTTP request)
  - `method`, `route` (query string stripped), `status`, `durationMs` (for HTTP request logs)
- **Log Level Configuration**: Controlled via `LOG_LEVEL` (`error`, `warn`, `info`, `debug`). Defaults to `info` in development/production and `error` in `test`.

---

## 2. Request ID Tracking
- **Middleware**: `backend/src/middleware/requestId.js` (`requestIdMiddleware`)
- Generates a UUID v4 per request unless a safe `X-Request-Id` header matching `^[a-zA-Z0-9_-]{8,64}$` is provided by an upstream proxy.
- Sets `req.requestId` and returns `X-Request-Id` in every HTTP response header.
- Included in HTTP request logs (`requestLogger.js`) and JSON error responses (`errorHandler.js`).

---

## 3. Sensitive-Data Redaction
- `redactSensitive` and `sanitizeString` in `logger.js` automatically mask:
  - Passwords, OTPs (`otp`, `devOtp`, `otpHash`), JWTs (`accessToken`, `refreshToken`, `token`), `Authorization` headers (`Bearer [REDACTED]`), and `Cookie` / `Set-Cookie` headers.
  - Database connection strings (`postgresql://[REDACTED]@...`), cloud storage credentials (`STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`), `Buffer` payloads, and personal identifiers (`phone`, `email`, `documentNumber`).
- `errorHandler.js` omits stack traces and internal error details from HTTP `500` responses when `NODE_ENV=production`.

---

## 4. Health & Readiness Endpoints
| Endpoint | Purpose | Checks | Healthy | Unhealthy |
| :--- | :--- | :--- | :--- | :--- |
| `GET /health/live` | Liveness probe | Node.js process responsive | `200` | — |
| `GET /health/ready` | Readiness probe | `SELECT 1` (read-only) + `storageService.assertReady()` | `200` | `503` |
| `GET /health` | Combined health check | DB connectivity + storage readiness | `200` | `503` |

Health endpoints never expose environment variables, connection strings, or internal exception messages, and never report `r2`/`s3` as ready without an initialized cloud client.

---

## 5. Graceful Shutdown
- **Implementation**: `backend/src/utils/shutdown.js` (`createShutdownHandler`) wired in `backend/src/server.js`.
- Handles `SIGINT`, `SIGTERM`, `unhandledRejection`, and `uncaughtException`.
- Ignores duplicate shutdown signals (`isShuttingDown` guard), stops accepting new HTTP connections via `server.close(...)`, waits for in-flight requests to complete, calls `prisma.$disconnect()`, and enforces a 10-second force-exit timeout.

---

## 6. Production Log Collection & Monitoring Recommendations
- **Log Collection**: Capture `stdout`/`stderr` JSON streams directly from the container/process manager (Render, Railway, Fly.io, or Docker) into a log aggregator (e.g., Better Stack, Datadog, or CloudWatch) without writing local log files.
- **Monitoring & Alerts**:
  - Point platform health checks to `GET /health/ready` (or `/health`) and process liveness checks to `GET /health/live`.
  - Alert on sustained `5xx` error rates, `503` readiness failures, or `Graceful shutdown initiated` / `Forced shutdown after timeout` events.
- **Deployment**: Run `NODE_ENV=production LOG_LEVEL=info node src/server.js`.
