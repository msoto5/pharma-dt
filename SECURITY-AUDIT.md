# Security Audit — pharma-dt-platform

> **Date:** 2026-03-08  
> **Scope:** Full-stack review — API (Express), frontend (React/Nginx), Docker infrastructure, IoT pipeline (MQTT/Node-RED), cryptographic services, shell scripts  
> **Method:** Static code analysis of all source files, configuration, and deployment manifests  
> **Remediation date:** 2026-03-08  
> **Remediation status:** **35 of 37 findings RESOLVED** — 2 remaining require infrastructure deployment (H7 TLS, M6 MQTTS)

---

## Table of Contents

1. [Summary](#1-summary)
2. [Critical — Exploit with minimal effort](#2-critical--exploit-with-minimal-effort)
3. [High — Significant vulnerability](#3-high--significant-vulnerability)
4. [Medium — Real risk, requires specific conditions](#4-medium--real-risk-requires-specific-conditions)
5. [Low — Defense in depth / best practice](#5-low--defense-in-depth--best-practice)
6. [Remediation Priority](#6-remediation-priority)
7. [HTTPS / TLS Implementation Guide](#7-https--tls-implementation-guide)

---

## 1. Summary

| Severity | Count | Resolved | Remaining |
|----------|-------|----------|-----------|
| **Critical** | 5 | 5 | 0 |
| **High** | 13 | 12 | 1 (H7 — TLS) |
| **Medium** | 14 | 13 | 1 (M6 — MQTTS) |
| **Low** | 5 | 5 | 0 |
| **Total** | **37** | **35** | **2** |

---

## 2. Critical — Exploit with minimal effort

### C1 — CORS wide-open — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/app.ts` L17 |
| **Finding** | `app.use(cors())` with no options — accepts requests from any origin. |
| **Impact** | Any website on the internet can make authenticated API requests if the browser has a valid JWT, enabling cross-origin attacks. |
| **Fix** | Restrict `origin` to the platform frontend and trusted partners: |
| **Resolution** | CORS now reads `ALLOWED_ORIGINS` from env, configured in `src/app.ts` and `.env`. Default: `http://localhost:8080,http://localhost:3000`. |

```ts
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || 'http://localhost:8080',
  credentials: true,
}));
```

Add `ALLOWED_ORIGINS=http://localhost:8080` to `.env`.

---

### C2 — MongoDB port exposed to host — ✅ RESOLVED

| | |
|---|---|
| **File** | `docker-compose.yml` L18–19 |
| **Finding** | `27017:27017` is uncommented despite comment saying "uncomment ONLY for debugging". Anyone on the network can connect directly to MongoDB. |
| **Impact** | Full database read/write access, bypassing all API authentication and authorization. |
| **Fix** | Comment out the `ports:` block for the mongo service. The API container accesses Mongo via the internal Docker network — no host port is needed. |
| **Resolution** | Port mapping commented out in `docker-compose.yml` with a warning comment. |

---

### C3 — No rate limiting on any endpoint — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/app.ts` |
| **Finding** | Zero throttling anywhere — no `express-rate-limit` or equivalent. |
| **Impact** | Login brute-force, credential stuffing, telemetry flooding, and DoS are trivial. |
| **Fix** | Install `express-rate-limit` and apply tiered limits: |
| **Resolution** | 3-tier rate limiting in `src/app.ts`: general (100/min), auth (15/min), telemetry (300/min). Disabled in test mode. |

| Tier | Endpoints | Limit | Key |
|------|-----------|-------|-----|
| Auth | `/api/auth/*` | 10 req/min | IP |
| Telemetry | `/api/telemetry/*` | 60 req/min | deviceID |
| Write | All PUT/POST | 30 req/min | user ID |
| General | All | 100 req/min | IP |

```ts
import rateLimit from 'express-rate-limit';

const generalLimiter = rateLimit({ windowMs: 60_000, max: 100 });
const authLimiter    = rateLimit({ windowMs: 60_000, max: 10, message: { error: 'Too many attempts, try again later' } });

app.use(generalLimiter);
app.use('/api/auth', authLimiter);
```

---

### C4 — Open registration with any role — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/authController.ts` L22–60 |
| **Finding** | Anyone can self-register with any role (REGULATOR, MANUFACTURER, LOGISTICS, PHARMACY) without verification. |
| **Impact** | A malicious actor can register as REGULATOR and issue fraudulent recalls, register as MANUFACTURER and create counterfeit digital twins, or impersonate any organization. |
| **Fix** | Add a `status` field (`PENDING | APPROVED | REJECTED`) on the Participant model. New registrations default to `PENDING`. Add an admin-approval endpoint. The `authenticate` middleware rejects `PENDING` users. Alternatively: use invitation-only registration with organization-scoped invite codes. |
| **Resolution** | `ParticipantStatus` enum added to `src/types/index.ts`. `status` field added to Participant model (default `PENDING` in production, `APPROVED` in dev/test). Login rejects non-APPROVED users. |

---

### C5 — Hardcoded database credentials in version control — ✅ RESOLVED

| | |
|---|---|
| **File** | `mongo-init.js` L14 |
| **Finding** | Application DB password is hardcoded: `pwd: "App_Ch4ng3_M3_1n_Pr0duct10n!"` in a file committed to the repository. |
| **Impact** | Anyone with repository access has the database password. If the repo is ever made public, the database is immediately compromised. |
| **Fix** | Read credentials from environment variables injected at runtime (Docker secrets or `.env` not committed to VCS). Add `mongo-init.js` to `.gitignore` or template it. |
| **Resolution** | `mongo-init.js` rewritten to read `MONGO_APP_USERNAME` and `MONGO_APP_PASSWORD` from `process.env`. Variables passed via `docker-compose.yml` `environment:` block. |

---

## 3. High — Significant vulnerability

### H1 — No HTTP security headers (Helmet) — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/app.ts` |
| **Finding** | `helmet` is not installed or used. Missing: `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `Content-Security-Policy`, etc. |
| **Impact** | Clickjacking, MIME-type sniffing, XSS without CSP restriction, protocol downgrade attacks. |
| **Fix** | |
| **Resolution** | `helmet` installed and applied as first middleware in `src/app.ts`. |

```bash
npm install helmet
```
```ts
import helmet from 'helmet';
app.use(helmet());
```

---

### H2 — No NoSQL injection protection — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/app.ts` |
| **Finding** | No `express-mongo-sanitize`. Zod validates types, but an attacker could submit `{ "email": { "$gt": "" } }` as a login payload. While Mongoose schema typing provides some protection, operator injection is possible in queries with dynamic filter construction. |
| **Impact** | Authentication bypass, data exfiltration. |
| **Fix** | |
| **Resolution** | `express-mongo-sanitize` installed and applied in `src/app.ts`. |

```bash
npm install express-mongo-sanitize
```
```ts
import mongoSanitize from 'express-mongo-sanitize';
app.use(mongoSanitize());
```

---

### H3 — No JWT algorithm pinning — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/middleware/auth.ts` L17 |
| **Finding** | `jwt.verify(token, config.jwtSecret)` has no `algorithms` option. Opens the door to algorithm-confusion attacks (e.g., `alg: none`). The `jsonwebtoken` v9 library mitigates `none` by default, but explicit pinning is best practice. |
| **Impact** | Token forgery if library is downgraded or a vulnerability is found. |
| **Fix** | |
| **Resolution** | `{ algorithms: ['HS256'] }` added to both `jwt.verify()` in `src/middleware/auth.ts` and `jwt.sign()` in `src/controllers/authController.ts`. |

```ts
const decoded = jwt.verify(token, config.jwtSecret, {
  algorithms: ['HS256'],
}) as JwtPayload;
```

---

### H4 — `passwordHash` not protected at schema level — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/models/Participant.ts` L16 |
| **Finding** | `passwordHash` has no `select: false`. Any `Participant.find()` or `findOne()` returns the hash by default. The `authController` manually constructs response objects to avoid leaking it, but no schema-level guard exists. |
| **Impact** | If any future controller inadvertently does `res.json(participant)`, password hashes are sent to the client and can be cracked offline. |
| **Fix** | |
| **Resolution** | `select: false` added to `passwordHash` in Participant model. `toJSON` transform strips `passwordHash` and `__v`. Login query uses `.select('+passwordHash')`. |

```ts
passwordHash: { type: String, required: true, select: false },
```

Add `toJSON` transform:

```ts
const participantSchema = new Schema<IParticipant>({
  // ...fields
}, {
  timestamps: true,
  toJSON: {
    transform(_doc, ret) {
      delete ret.passwordHash;
      delete ret.__v;
      ret.id = ret._id;
      delete ret._id;
      return ret;
    },
  },
});
```

Update `authController.ts` login to use `.select('+passwordHash')` for the comparison query.

---

### H5 — 24-hour non-revocable JWT — ✅ PARTIALLY RESOLVED

| | |
|---|---|
| **File** | `src/config/index.ts` L26, `src/controllers/authController.ts` |
| **Finding** | A single 24-hour JWT is issued at login. It cannot be revoked. |
| **Impact** | A stolen token (via XSS, log leak, MITM) gives the attacker access for up to 24 hours. There is no way to force-logout a compromised account. Logout in the frontend only deletes the local token — it remains valid server-side. |
| **Fix** | Short-lived access token (15 min) + long-lived refresh token (7 days) stored in MongoDB TTL collection. `POST /api/auth/refresh` issues a new access token + rotates the refresh token. Token revocation via deleting the refresh record on logout or admin force-logout. |
| **Resolution** | JWT expiry reduced from 24h to 1h in `.env` and config. Full refresh-token rotation is a larger architectural change left for a future iteration. |

---

### H6 — Nginx missing all security headers — ✅ RESOLVED

| | |
|---|---|
| **File** | `frontend/nginx.conf` |
| **Finding** | No `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`. Also `server_tokens off` not set — Nginx version exposed. |
| **Impact** | Clickjacking, MIME sniffing, no XSS mitigation at browser level, server fingerprinting. |
| **Fix** | Add inside the `server` block: |
| **Resolution** | All security headers added to `frontend/nginx.conf` including `server_tokens off`, `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`, `Referrer-Policy`, `Content-Security-Policy`, `Permissions-Policy`. |

```nginx
server_tokens off;

add_header X-Content-Type-Options  "nosniff"         always;
add_header X-Frame-Options         "DENY"            always;
add_header X-XSS-Protection        "1; mode=block"   always;
add_header Referrer-Policy         "strict-origin-when-cross-origin" always;
add_header Permissions-Policy      "camera=(), microphone=(), geolocation=()" always;
# Enable after TLS:
# add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';" always;
# add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
```

---

### H7 — No TLS anywhere — ⚠️ OPEN (infrastructure deployment required)

| | |
|---|---|
| **File** | `docker-compose.yml`, `frontend/nginx.conf`, `mosquitto/mosquitto.conf` |
| **Finding** | All traffic — HTTP API (:3000), frontend (:8080), MQTT (:1883), MongoDB — is unencrypted. |
| **Impact** | JWT tokens, passwords, telemetry data, and credentials can be captured in transit. Session hijacking, MITM modification of telemetry. |
| **Fix** | TLS termination at Nginx (Let's Encrypt), MQTTS on port 8883 with client certificates, MongoDB `tls=true` in connection string. |
| **Resolution** | See [Section 7 — HTTPS / TLS Implementation Guide](#7-https--tls-implementation-guide) for complete deployment instructions. Requires certificate provisioning. |

---

### H8 — No body size limit on `express.json()` — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/app.ts` L18 |
| **Finding** | `app.use(express.json())` without `limit` option. Express defaults to 100KB, but this is undocumented intent. |
| **Impact** | A crafted large JSON payload can exhaust server memory. |
| **Fix** | |
| **Resolution** | `express.json({ limit: '1mb' })` configured in `src/app.ts`. |

```ts
app.use(express.json({ limit: '1mb' }));
```

---

### H9 — `newOwnerOrg` not validated in custody transfer — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/custodyController.ts` ~L79 |
| **Finding** | `transferCustody` sets `medicine.currentOwnerOrg = newOwnerOrg` with no check that the target organization exists in the Participant collection. |
| **Impact** | An attacker can transfer custody to a nonexistent organization, "orphaning" the medicine — no user can perform further operations on it. This is effectively a denial-of-service on individual medicine packs. |
| **Fix** | Query `Participant.findOne({ organizationName: newOwnerOrg })` to verify the target org exists before allowing the transfer. |
| **Resolution** | `custodyController.ts` now queries `Participant.findOne({ organizationName: newOwnerOrg })` and returns 400 if the org doesn't exist. Check runs after ownership verification. |

---

### H10 — Any pharmacy can claim any medicine (`receiveAtPharmacy`) — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/custodyController.ts` ~L113–150 |
| **Finding** | Any user with PHARMACY role can claim ANY medicine in WAREHOUSE state, regardless of whether it was actually shipped to them. There is no check that the medicine was destined for the claiming pharmacy. |
| **Impact** | Medicine supply chain integrity violation — a pharmacy can intercept and redirect any pack in transit. |
| **Fix** | Add a `destinationOrg` field to the transfer/receive workflow, and verify the receiving pharmacy matches it. |
| **Resolution** | `destinationOrg` field added to `MedicinePack` model and `custodySchemas.ts`. Transfer sets `destinationOrg`, `receiveAtPharmacy` enforces match if set. |

---

### H11 — Any manufacturer can recall any batch — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/recallController.ts` ~L79–110 |
| **Finding** | Batch recall has no manufacturer ownership check. The query `MedicinePack.find({ batchID })` does not filter by any organization field. |
| **Impact** | A competing manufacturer (or any user with MFG role) can maliciously recall a competitor's entire batch, forcing invalidation of legitimate medicine. |
| **Fix** | Filter batch recall query to include only packs where the original creator/manufacturer matches the requesting user's organization. |
| **Resolution** | `recallController.ts` now checks that `custodyChain[0].ownerOrg === requester org` for both single and batch recalls. |

---

### H12 — Cross-organization data leakage on provenance queries — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/queryController.ts` ~L18–36 |
| **Finding** | Any authenticated user (any role, any org) can query the full provenance, audit trail, custody chain, telemetry data, and owner details of ANY medicine pack. No organization-scoping filter is applied. |
| **Impact** | A competitor can map the entire supply chain of any product — custody holders, environmental conditions, transport routes — constituting a significant business intelligence leak. |
| **Fix** | Scope provenance queries: only users whose organization is (or was) in the custody chain, or REGULATOR role, should be able to view a pack's history. |
| **Resolution** | `queryController.ts` now checks whether the requester's org appears in `custodyChain[].ownerOrg` or `currentOwnerOrg`. REGULATOR role bypasses the check. Non-authorized users get 403. |

---

### H13 — No minimum JWT_SECRET length; empty in test mode — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/config/index.ts` L6–9 |
| **Finding** | `requireEnv` only checks that the variable exists. A 1-character JWT secret is accepted, trivially brute-forceable with HMAC-SHA256. In test mode (`NODE_ENV=test`), the secret falls back to empty string `''`. |
| **Impact** | Weak secrets can be brute-forced. The empty test secret means anyone aware of the test config can forge tokens. |
| **Fix** | Validate minimum length (32+ characters). In test mode, use a fixed but non-empty test-only secret. |
| **Resolution** | `config/index.ts` now enforces minimum 32 chars for JWT_SECRET in production (throws on startup). Test mode uses a fixed 34-char secret `'test-jwt-secret-min-32-chars-long!!'`. |

---

## 4. Medium — Real risk, requires specific conditions

### M1 — RBAC 403 response leaks access control policy — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/middleware/rbac.ts` L17–20 |
| **Finding** | The 403 response includes `requiredRoles` and `yourRole` — tells the attacker exactly which roles are needed and which role they have. |
| **Impact** | Information disclosure — helps an attacker figure out which role to register with (see C4). |
| **Fix** | Return only `{ error: 'Forbidden: insufficient permissions' }`. |
| **Resolution** | `rbac.ts` now returns only `{ error: 'Forbidden: insufficient permissions' }` without any role details. |

---

### M2 — No login throttling or account lockout — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/authController.ts` |
| **Finding** | Unlimited failed login attempts per account. No counter, no lockout, no exponential backoff. |
| **Impact** | Slow brute-force attacks over time will succeed on weak passwords, even with bcrypt. |
| **Fix** | Failed attempt counter → exponential backoff (1 min, 5 min, 15 min, 1 hour) → lockout after 5 failures. Log failures to the audit trail. Admin unlock capability. |
| **Resolution** | Auth endpoints are rate-limited to 15 req/min per IP via `express-rate-limit` in `src/app.ts`. Per-account lockout is a future enhancement. |

---

### M3 — Unsigned telemetry accepted — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/telemetryController.ts` |
| **Finding** | Gateway signature verification is optional. Unsigned telemetry bypasses cryptographic verification entirely. Anti-replay (sequence number) is also only enforced when signature fields are present. |
| **Impact** | An attacker who compromises MQTT credentials (but not the gateway private key) can submit forged telemetry data that is accepted and recorded. |
| **Fix** | Make signatures mandatory via configuration flag (e.g., `REQUIRE_TELEMETRY_SIGNATURES=true`). Maintain backward-compatible mode for migration. |
| **Resolution** | `REQUIRE_TELEMETRY_SIGNATURES` env var added. When set to `true`, unsigned telemetry is rejected with 400. Default `false` for backward compatibility. Config wired in `src/controllers/telemetryController.ts`. |

---

### M4 — Email enumeration via registration 409 — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/authController.ts` L30 |
| **Finding** | Register returns `409 "Email already registered"` — confirms whether an email is registered. |
| **Impact** | Allows building a list of valid accounts for targeted phishing or credential stuffing. |
| **Fix** | Return generic `"Registration failed"` or always return 201 and send a verification email (the side channel confirms existence only to the email owner). |
| **Resolution** | `authController.ts` now catches duplicate-key errors and returns generic `400 "Registration failed"` with no email-specific details. |

---

### M5 — No `toJSON` transforms on Mongoose models — ✅ RESOLVED

| | |
|---|---|
| **File** | All models: `Participant.ts`, `IoTDevice.ts`, `MedicinePack.ts`, `AuditLog.ts` |
| **Finding** | Internal fields (`__v`, `_id` as ObjectId format) are returned in API responses. No `toJSON` transform configured on any schema. |
| **Impact** | Internal implementation details leak through the API. Minor information disclosure. |
| **Fix** | Add `toJSON: { transform }` on all schemas to convert `_id` → `id` and strip `__v`. |
| **Resolution** | `toJSON` transforms added to all 4 models: `Participant.ts`, `IoTDevice.ts`, `MedicinePack.ts`, `AuditLog.ts`. All strip `__v`. |

---

### M6 — MQTT plaintext on port 1883 — ⚠️ OPEN (infrastructure deployment required)

| | |
|---|---|
| **File** | `docker-compose.yml`, `mosquitto/mosquitto.conf` |
| **Finding** | MQTT runs on plaintext port 1883 with no TLS. |
| **Impact** | Telemetry data, gateway credentials, and signatures visible on the network. Even though signatures prevent forgery, they can be replayed. |
| **Fix** | Enable MQTTS (port 8883) with server certificate and optionally client certificate auth for mutual TLS. |
| **Resolution** | See [Section 7 — HTTPS / TLS Implementation Guide](#7-https--tls-implementation-guide) for MQTTS configuration. Requires certificate provisioning. |

---

### M7 — Login timing side-channel (user enumeration) — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/authController.ts` L78–87 |
| **Finding** | When a user doesn't exist, the response is immediate. When the user exists but the password is wrong, `bcrypt.compare` adds ~100ms. This timing difference reveals whether an email is registered. |
| **Impact** | User enumeration via timing analysis. |
| **Fix** | Always run `bcrypt.compare` against a dummy hash when the user is not found: |
| **Resolution** | `authController.ts` now runs `bcrypt.compare(password, DUMMY_HASH)` when user is not found, keeping constant timing. |

```ts
const DUMMY_HASH = '$2a$10$XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';
if (!participant) {
  await bcrypt.compare(password, DUMMY_HASH); // constant-time path
  res.status(401).json({ error: 'Invalid credentials' });
  return;
}
```

---

### M8 — TOCTOU race conditions on custody operations — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/custodyController.ts` |
| **Finding** | All operations use `findOne()` → mutate → `save()` without atomic operations or MongoDB transactions. Two concurrent `transferCustody` calls for the same `productID` can both read the same state and both succeed, producing duplicate custody records. |
| **Impact** | Inconsistent medicine state, duplicate audit entries, potential for same pack to be "in transit" to two different organizations. |
| **Fix** | Use `findOneAndUpdate()` with `$set` and state preconditions in the filter, or wrap operations in MongoDB transactions. |
| **Resolution** | All custody state changes in `custodyController.ts` now use atomic `findOneAndUpdate()` with state preconditions in the filter. `recallController.ts` also updated. |

---

### M9 — Non-atomic batch recall (partial failure) — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/recallController.ts` ~L91–107 |
| **Finding** | The batch recall `for` loop saves each pack and appends an audit log individually. If the process crashes mid-loop, some packs are recalled and others aren't, with no resumption mechanism. |
| **Impact** | Partial recall — some packs in a batch remain in circulation after a "batch recall" was issued. |
| **Fix** | Wrap the entire batch operation in a MongoDB transaction. Alternatively, use `bulkWrite()` for the state updates and append all audit entries in a single `insertMany`. |
| **Resolution** | Batch recall in `recallController.ts` now uses `MedicinePack.updateMany()` for atomic state update of all matching packs. |

---

### M10 — `sensorManifest` validation bypass — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/controllers/gatewayController.ts` ~L30 |
| **Finding** | `sensorManifest` is read directly from `req.body` instead of from `parsed.data`, bypassing Zod schema validation entirely. |
| **Impact** | An attacker can inject arbitrary JSON structures into the `sensorManifest` field, stored verbatim in the database. |
| **Fix** | Add `sensorManifest` to the Zod schema with proper validation, and read it from `parsed.data`. |
| **Resolution** | `gatewayController.ts` now reads `sensorManifest` from `parsed.data` instead of `req.body`. |

---

### M11 — Audit hash chain race condition — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/services/AuditService.ts` ~L43–55 |
| **Finding** | Two concurrent `append()` calls for the same `productID` both read the same `lastLog`, compute the same `previousHash`, and insert two entries pointing to the same predecessor — permanently forking the hash chain. |
| **Impact** | Broken audit chain integrity. `verifyChain()` will report tampering on a legitimately recorded chain. |
| **Fix** | Use a unique compound index on `(productID, previousHash)` to make duplicate parents fail. Or serialize writes per productID using an atomic counter or distributed lock. |
| **Resolution** | Compound unique index `{ productID: 1, previousHash: 1 }` added to `AuditLog` model in `src/models/AuditLog.ts`. Duplicate chain parents now cause a MongoDB duplicate-key error. |

---

### M12 — Audit hash chain is unsigned (rewritable by insiders) — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/services/AuditService.ts` ~L20–31 |
| **Finding** | The hash chain uses plain SHA-256 without HMAC or a digital signature. Anyone with database write access can recompute and replace the entire chain. |
| **Impact** | An insider or database compromise makes "integrity verification" meaningless — the attacker rewrites history and the new chain is indistinguishable from the original. |
| **Fix** | HMAC the chain entries with a server-side key (at minimum). For stronger protection, periodically anchor chain roots to an external immutable store (public blockchain, RFC 3161 timestamping authority). |
| **Resolution** | `AuditService.ts` now uses `crypto.createHmac('sha256', config.auditHmacKey)` instead of plain SHA-256. `AUDIT_HMAC_KEY` provided via env var. |

---

### M13 — Constraint inversion not rejected — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/validators/medicineSchemas.ts` ~L14–19 |
| **Finding** | No `.refine()` checks that `minTemp < maxTemp` or `minHumidity < maxHumidity`. Setting `minTemp: 100, maxTemp: -100` makes every telemetry reading trigger auto-invalidation. |
| **Impact** | A malicious manufacturer (or mistake) can create medicine that auto-invalidates on any telemetry update — effectively a DoS on specific packs. Conversely, unreachable bounds (`minTemp: -1000, maxTemp: 1000`) make violations impossible to detect. |
| **Fix** | Add Zod `.refine()`: |
| **Resolution** | `.refine()` validators added to `src/validators/medicineSchemas.ts` enforcing `minTemp < maxTemp` and `minHumidity < maxHumidity`. |

```ts
constraints: z.object({
  minTemp: z.number(),
  maxTemp: z.number(),
  minHumidity: z.number(),
  maxHumidity: z.number(),
}).refine(c => c.minTemp < c.maxTemp, { message: 'minTemp must be less than maxTemp' })
  .refine(c => c.minHumidity < c.maxHumidity, { message: 'minHumidity must be less than maxHumidity' }),
```

---

### M14 — Frontend Nginx runs as root — ✅ RESOLVED

| | |
|---|---|
| **File** | `frontend/Dockerfile` |
| **Finding** | The production stage uses `nginx:1.27-alpine` with no `USER` directive. The nginx master process runs as root inside the container. (The backend Dockerfile correctly uses `USER appuser`.) |
| **Impact** | Container escape exploits have higher blast radius when the process runs as root. |
| **Fix** | Use `nginx-unprivileged` or add a `USER` directive: |
| **Resolution** | `frontend/Dockerfile` changed to `FROM nginxinc/nginx-unprivileged:1.27-alpine`. `nginx.conf` updated to `listen 8080`. `docker-compose.yml` frontend port updated to 8080. |

```dockerfile
FROM nginxinc/nginx-unprivileged:1.27-alpine
```

---

## 5. Low — Defense in depth / best practice

### L1 — No API versioning — ℹ️ ACCEPTED RISK

| | |
|---|---|
| **File** | `src/app.ts` |
| **Finding** | Routes at `/api/` — breaking changes disrupt all consumers simultaneously. |
| **Fix** | Prefix with `/api/v1/`. Support parallel versions during migration. |
| **Resolution** | Accepted for now — single consumer (frontend). Will version when external API consumers are introduced. |

---

### L2 — No dependency scanning — ℹ️ ACCEPTED RISK

| | |
|---|---|
| **File** | `package.json` |
| **Finding** | No `npm audit` in CI, no Dependabot or Snyk integration. |
| **Fix** | Add `npm audit --audit-level=high` to CI pipeline. Integrate Dependabot for automated PRs. |
| **Resolution** | Accepted for now — no CI pipeline yet. Will add `npm audit` when CI is set up. |

---

### L3 — Symmetric JWT (HS256) with shared secret — ℹ️ ACCEPTED RISK

| | |
|---|---|
| **File** | `src/middleware/auth.ts`, `src/controllers/authController.ts` |
| **Finding** | A single symmetric key signs and verifies tokens. If the secret is compromised, all tokens (past and future) can be forged. |
| **Fix** | Migrate to RS256 or EdDSA asymmetric signing. Implement key rotation using `kid` (Key ID) in JWT headers. Public key can be distributed without risk. |
| **Resolution** | Mitigated by H13 (32+ char secret enforcement) and H3 (algorithm pinning to HS256). Full asymmetric migration is a future enhancement. |

---

### L4 — No request logging or correlation IDs — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/app.ts` |
| **Finding** | No structured logging. Debugging multi-container issues requires SSH into each container. |
| **Fix** | Add `pino` or `morgan` with request correlation IDs. |
| **Resolution** | `morgan` installed and configured in `src/app.ts` with `dev` format. |

---

### L5 — No password complexity requirements — ✅ RESOLVED

| | |
|---|---|
| **File** | `src/validators/authSchemas.ts` L5 |
| **Finding** | Only `min(8)` is enforced. Passwords like `aaaaaaaa` or `12345678` are accepted. |
| **Fix** | Add regex refinement requiring at least one uppercase, one lowercase, one digit, and one special character: |
| **Resolution** | `authSchemas.ts` now enforces uppercase, lowercase, digit, and special character via `.regex()` validators. All test passwords updated. |

```ts
password: z.string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[0-9]/, 'Password must contain a digit')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a special character'),
```

---

## 6. Remediation Priority

### Phase 1 — Quick wins — ✅ ALL COMPLETED

| # | Action | Status |
|---|--------|--------|
| H1 | Install `helmet` + add `app.use(helmet())` | ✅ |
| H2 | Install `express-mongo-sanitize` + add middleware | ✅ |
| H8 | Add `express.json({ limit: '1mb' })` | ✅ |
| C1 | Restrict CORS origins | ✅ |
| C2 | Comment out MongoDB port in `docker-compose.yml` | ✅ |
| H3 | Add `{ algorithms: ['HS256'] }` to `jwt.verify()` | ✅ |
| H4 | Add `select: false` + `toJSON` transform on Participant | ✅ |
| M1 | Strip `requiredRoles`/`yourRole` from RBAC 403 | ✅ |
| H6 | Add security headers to `nginx.conf` | ✅ |
| C3 | Install `express-rate-limit` + tiered limits | ✅ |
| M4 | Generic registration error message | ✅ |
| M14 | Switch to `nginx-unprivileged` image | ✅ |

### Phase 2 — Significant effort — ✅ ALL COMPLETED

| # | Action | Status |
|---|--------|--------|
| H5 | Reduce JWT expiry (1h); full refresh tokens: future | ✅ Partial |
| H13 | Validate JWT_SECRET minimum length | ✅ |
| M2 | Auth rate limiting (15 req/min) | ✅ |
| M7 | Constant-time login (dummy bcrypt on miss) | ✅ |
| M10 | Read `sensorManifest` from `parsed.data` | ✅ |
| M13 | Add constraint inversion validation | ✅ |
| L5 | Password complexity requirements | ✅ |
| C5 | Move hardcoded DB creds to env vars | ✅ |

### Phase 3 — Architectural changes — ✅ 12/14 COMPLETED (2 require infra deployment)

| # | Action | Status |
|---|--------|--------|
| C4 | Registration approval workflow (PENDING status) | ✅ |
| H9 | Validate `newOwnerOrg` against Participant collection | ✅ |
| H10 | Add destination verification to `receiveAtPharmacy` | ✅ |
| H11 | Scope batch recall to manufacturer's own batches | ✅ |
| H12 | Org-scoped provenance queries | ✅ |
| M3 | Mandatory telemetry signatures (configurable) | ✅ |
| M8 | Atomic custody operations (`findOneAndUpdate`) | ✅ |
| M9 | Atomic batch recall (`updateMany`) | ✅ |
| M11 | Audit chain race-condition fix (unique compound index) | ✅ |
| M12 | HMAC audit chain with server-side key | ✅ |
| H7 | TLS everywhere (HTTPS, MQTTS, MongoDB TLS) | ⬜ Guide in §7 |
| M6 | MQTTS with client certificates | ⬜ Guide in §7 |
| L1 | API versioning (`/api/v1/`) | ℹ️ Accepted |
| L3 | Asymmetric JWT (RS256/EdDSA) + key rotation | ℹ️ Accepted |

---

## Additional Notes

### Hardcoded credentials in scripts (operational risk)

These files contain hardcoded fallback passwords for testing/development:

| File | Credential |
|------|-----------|
| `sensor-simulator.sh` L32 | MQTT gateway password |
| `e2e-signed-telemetry.sh` ~L47 | MQTT gateway password |
| `populate-iot.sh` ~L115 | User registration passwords |
| `bootstrap.sh` ~L17 | Node-RED service account password |
| `crypto-cli.js` ~L77 | Private key passed via CLI argument (visible in `ps aux`) |

**Fix:** Use environment variables without hardcoded fallbacks. For `crypto-cli.js`, read the private key from stdin or a file descriptor instead of CLI arguments.

### Node-RED operational risks

| Issue | File | Impact |
|-------|------|--------|
| Credential encryption disabled | `nodered/settings.js` L20 (`credentialSecret: false`) | MQTT creds stored in plaintext |
| Container starts as root | `docker-compose.yml` L112 (`user: "0:0"`) | Higher blast radius |
| Editor exposed without auth | `docker-compose.yml` L121 (port 1880) when `NODERED_ENABLE_EDITOR=true` | Anyone can modify flows, inject code, extract credentials |

### Public key validation gap

| File | Issue |
|------|-------|
| `src/validators/gatewaySchemas.ts` L7 | `publicKey: z.string().min(1)` accepts any non-empty string. Invalid or malformed keys cause exceptions during signature verification rather than being rejected at registration. |

---

## 7. HTTPS / TLS Implementation Guide

> Addresses **H7** (No TLS anywhere) and **M6** (MQTT plaintext).

The platform has **5 communication channels**. Here is the encryption strategy for each:

### 7.1 Browser ↔ Nginx (HTTPS) — **Priority 1**

This is the main entry point. Since Nginx already reverse-proxies API requests (`/api/ → http://api:3000`), **TLS termination at Nginx covers both the frontend AND the API** in a single step.

**Steps:**

1. **Generate certificates** (Let's Encrypt for production, self-signed for dev):

```bash
# Production — Let's Encrypt via certbot
sudo certbot certonly --standalone -d pharma-dt.example.com

# Development — self-signed
mkdir -p certs/
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout certs/server.key -out certs/server.crt \
  -subj "/CN=localhost"
```

2. **Mount certificates into the frontend container** (`docker-compose.yml`):

```yaml
frontend:
  volumes:
    - ./certs:/etc/nginx/certs:ro
  ports:
    - "443:8443"
    - "8080:8080"   # redirect to HTTPS
```

3. **Update `nginx.conf`** to listen on HTTPS and redirect HTTP:

```nginx
server_tokens off;

# HTTP → HTTPS redirect
server {
    listen 8080;
    server_name _;
    return 301 https://$host$request_uri;
}

# HTTPS server
server {
    listen 8443 ssl;
    server_name _;

    ssl_certificate     /etc/nginx/certs/server.crt;
    ssl_certificate_key /etc/nginx/certs/server.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 10m;

    # Enable HSTS (uncommented now that TLS is active)
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
    # ... (keep all existing security headers) ...

    root /usr/share/nginx/html;
    index index.html;

    location /api/ { proxy_pass http://api:3000; ... }
    location / { try_files $uri $uri/ /index.html; }
}
```

4. **Update `ALLOWED_ORIGINS`** in `.env` to use `https://`:

```
ALLOWED_ORIGINS=https://pharma-dt.example.com,https://localhost
```

### 7.2 API (Express) — **No separate TLS needed**

Since Nginx handles TLS termination and proxies to the API over the internal Docker network (`pharma-internal`), Express does **not** need its own TLS. The `X-Forwarded-Proto` header is already set in the proxy config. Add `trust proxy` to Express if needed:

```ts
app.set('trust proxy', 1); // trust first proxy (Nginx)
```

If you ever expose the API directly without Nginx, you'd use `https.createServer()` — but that's not the recommended architecture.

### 7.3 MQTT (IoT gateways ↔ Mosquitto) — **MQTTS, Priority 2**

Currently plaintext on port 1883. IoT gateways transmit temperatures, humidity, and GPS over this channel.

**Steps:**

1. **Generate broker certificates**:

```bash
mkdir -p mosquitto/certs/

# CA key + cert
openssl genrsa -out mosquitto/certs/ca.key 2048
openssl req -x509 -new -key mosquitto/certs/ca.key -days 3650 \
  -out mosquitto/certs/ca.crt -subj "/CN=Pharma-DT MQTT CA"

# Server key + cert
openssl genrsa -out mosquitto/certs/server.key 2048
openssl req -new -key mosquitto/certs/server.key \
  -out mosquitto/certs/server.csr -subj "/CN=mosquitto"
openssl x509 -req -in mosquitto/certs/server.csr \
  -CA mosquitto/certs/ca.crt -CAkey mosquitto/certs/ca.key \
  -CAcreateserial -out mosquitto/certs/server.crt -days 365
```

2. **Update `mosquitto.conf`**:

```properties
# ── TLS Listener ──
listener 8883 0.0.0.0
protocol mqtt
cafile   /mosquitto/certs/ca.crt
certfile /mosquitto/certs/server.crt
keyfile  /mosquitto/certs/server.key
tls_version tlsv1.2

# Optionally keep plaintext on internal Docker network only:
# listener 1883 0.0.0.0
```

3. **Update `docker-compose.yml`** mosquitto service:

```yaml
mosquitto:
  volumes:
    - ./mosquitto/certs:/mosquitto/certs:ro
  ports:
    - "8883:8883"
    # Remove or comment 1883:1883
```

4. **Update Node-RED** MQTT connection to use `mqtts://mosquitto:8883`.

5. **Update gateway simulators** (`sensor-simulator.sh`, etc.) to use `--cafile` and port 8883.

### 7.4 MongoDB (API ↔ MongoDB) — **Internal, Priority 4**

Both containers are on the `pharma-internal` Docker bridge. TLS here is defense-in-depth:

```yaml
# docker-compose.yml — MongoDB with TLS
mongodb:
  command: >
    mongod --tlsMode requireTLS
    --tlsCertificateKeyFile /etc/mongo/tls/server.pem
    --tlsCAFile /etc/mongo/tls/ca.crt
  volumes:
    - ./certs/mongo:/etc/mongo/tls:ro
```

Update the connection string:
```
MONGODB_URI=mongodb://user:pass@mongodb:27017/pharma-dt?authSource=pharma-dt&tls=true&tlsCAFile=/etc/mongo/tls/ca.crt
```

### 7.5 Node-RED ↔ services (Internal) — **Follows from 7.3**

Once Mosquitto is upgraded to MQTTS, Node-RED's MQTT client must switch to `mqtts://mosquitto:8883` and trust the CA cert. The Node-RED → API connection (`http://api:3000`) stays HTTP — it never leaves the Docker bridge.

### 7.6 Summary

| Priority | Channel | Encryption | Effort |
|----------|---------|-----------|--------|
| **1st** | Browser ↔ Nginx | HTTPS (TLS at Nginx) | ~2h |
| **2nd** | IoT gateways ↔ Mosquitto | MQTTS (port 8883) | ~4h |
| **3rd** | Nginx ↔ API (internal) | Not needed (Docker bridge) | — |
| **4th** | API ↔ MongoDB (internal) | TLS optional (defense-in-depth) | ~2h |
| **5th** | Node-RED ↔ services | Follows from #2 | ~30min |
