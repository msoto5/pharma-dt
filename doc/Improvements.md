

## 7. Requirements That Should Be Added

### 7.1 Security Hardening

Other production security recommendations:

- Use a proper secrets manager (e.g. Docker Secrets, Vault) instead of `.env` files
- Enable TLS on the API (reverse proxy with nginx/Caddy) and MongoDB
- Set `JWT_EXPIRES_IN` to a shorter duration (e.g. `1h`) and implement refresh tokens
- Add rate limiting (e.g. `express-rate-limit`)
- Enable MongoDB replica set for high availability
- Rotate `JWT_SECRET` periodically
- Add request logging with correlation IDs (e.g. `morgan` or `pino`)
- Set up monitoring and alerting (e.g. Prometheus + Grafana)
- Enable MQTT TLS (port 8883) with client certificate authentication
- Use Mosquitto `max_connections` and `max_queued_messages` for DoS protection

#### 7.1.1 HTTP Security Headers (Helmet)

**Current state:** The API does not set security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `Content-Security-Policy`, etc.).

**Vulnerability without it:**
- **Clickjacking** — The application can be embedded in a malicious iframe
- **MIME-type sniffing** — Browsers may interpret uploads as executable content
- **Cross-site scripting (XSS)** — No Content-Security-Policy to restrict script sources
- **Protocol downgrade** — Without HSTS, users can be forced onto HTTP

**Recommendation:** Add `helmet` middleware to Express. This sets secure defaults for ~15 HTTP headers in a single line of code.

---

#### 7.1.2 Rate Limiting

**Current state:** No rate limiting is applied to any endpoint.

**Vulnerability without it:**
- **Brute-force login attacks** — Unlimited attempts against `/api/auth/login`
- **Credential stuffing** — Automated tools testing leaked passwords
- **Denial of Service (DoS)** — Flooding any endpoint to exhaust server resources
- **Telemetry flooding** — A compromised device or script could submit unlimited telemetry entries, filling the database and overwhelming the audit chain

**Recommendation:** Apply tiered rate limiting:

| Tier | Endpoints | Limit | Key |
|------|-----------|-------|-----|
| Auth | `/api/auth/*` | 10 req/min | IP |
| Telemetry | `/api/telemetry/*` | 60 req/min | deviceID |
| Write | All PUT/POST | 30 req/min | user ID |
| General | All | 100 req/min | IP |

Use `express-rate-limit` with a Redis store for distributed deployments.

---

#### 7.1.3 CORS Policy Restriction

**Current state:** CORS is configured as `cors()` with no options, accepting requests from any origin.

**Vulnerability without it:** Any website on the internet can make authenticated API requests if the browser has a valid JWT stored, enabling cross-site request forgery from malicious sites.

**Recommendation:** Restrict to the platform's own frontend origin and any trusted integration partners:
```ts
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || 'http://localhost:8080',
  credentials: true
}));
```

---

#### 7.1.4 Refresh Tokens and Token Revocation

**Current state:** A single 24-hour JWT is issued at login. It cannot be revoked.

**Vulnerability without it:**
- If a token is stolen (e.g., via XSS, log leak, or man-in-the-middle), the attacker has access for up to 24 hours
- There is no way to force-logout a compromised account
- Logout in the frontend only deletes the local token; the token remains valid server-side

**Recommendation:**
- Short-lived access token (15 min) + long-lived refresh token (7 days) in `httpOnly` secure cookie
- Token revocation list (Redis or MongoDB TTL collection)
- Forced logout capability for administrators
- Refresh token rotation (new refresh token on each use, invalidate the old one)

---

#### 7.1.5 Account Lockout and Login Throttling

**Current state:** There is no limit or lockout on failed login attempts.

**Vulnerability without it:** Attackers can make unlimited password guesses per account. Even with bcrypt, slow brute-force attacks over time will succeed on weak passwords.

**Recommendation:**
- Lock accounts after 5 consecutive failed attempts
- Exponential backoff (1 min, 5 min, 15 min, 1 hour)
- Log failed attempts in the audit trail
- Email notification on lockout
- Admin unlock capability

---

#### 7.1.6 Registration Approval Workflow

**Current state:** Anyone can self-register with any role (REGULATOR, MANUFACTURER, etc.) without verification.

**Vulnerability without it:** A malicious actor could:
- Register as REGULATOR and issue fraudulent recalls, invalidating legitimate medicine
- Register as MANUFACTURER and create counterfeit digital twins
- Register as any organization name and submit telemetry on behalf of a legitimate company

**Recommendation:**
- Registration creates a `PENDING` account that cannot authenticate
- A platform administrator (new ADMIN role) reviews and approves/rejects registrations
- Verify organization identity through license numbers against an external registry
- Alternatively: invitation-only registration with organization-scoped invite codes

---

#### 7.1.7 TLS/HTTPS Enforcement

**Current state:** All traffic (HTTP API, MQTT, database connections) is unencrypted.

**Vulnerability without it:**
- **Man-in-the-middle (MITM):** JWT tokens, credentials, and telemetry data can be captured in transit
- **Telemetry tampering:** MQTT messages can be modified between sensor and broker
- **Session hijacking:** Bearer tokens visible on the network
- **Credential theft:** Login passwords transmitted in plaintext

**Recommendation:**
- **HTTPS:** TLS termination at Nginx with Let's Encrypt certificates; HTTP→HTTPS redirect; HSTS header
- **MQTTS:** Mosquitto TLS on port 8883; client certificate authentication for IoT devices for mutual authentication
- **MongoDB TLS:** Enable TLS for MongoDB connections (`ssl: true` in connection string)
- **Internal mTLS:** For highly sensitive deployments, mutual TLS between all containers

---

#### 7.1.8 NoSQL Injection Prevention

**Current state:** Zod validates input types, but there is no explicit MongoDB operator sanitization.

**Vulnerability without it:** An attacker could submit `{ "email": { "$gt": "" } }` in a login request. While Mongoose provides some protection through schema typing, complex queries or aggregation pipelines may be vulnerable to operator injection.

**Recommendation:** Add `express-mongo-sanitize` middleware to strip `$` and `.` prefixes from request bodies and query strings. This provides defense in depth alongside Zod's type validation.

---

#### 7.1.9 JWT Secret Management and Key Rotation

**Current state:** The JWT signing secret is a static symmetric key loaded from an environment variable. If compromised, all tokens (past and future) can be forged.

**Vulnerability without it:** A single key compromise (via log leak, config exposure, container escape) permanently breaks authentication until the key is manually rotated and all users re-authenticate.

**Recommendation:**
- Switch to asymmetric JWT signing (RS256 or EdDSA) — the public key can be distributed without risk
- Implement key rotation using `kid` (Key ID) in JWT headers
- Maintain a key registry: active key for signing, retired keys for verification during rotation window
- Automated rotation schedule (e.g., quarterly)

---

#### 7.1.10 Sensitive Data Exposure Prevention

**Current state:** API error responses may leak internal details (stack traces in development, Mongoose error messages). The Participant model does not explicitly exclude `passwordHash` from query results.

**Vulnerability without it:**
- Stack traces reveal internal file paths, library versions, and logic
- Detailed Mongoose errors reveal field names and validation rules
- Password hashes returned in responses can be attacked offline

**Recommendation:**
- Add `select: false` on the `passwordHash` field in the schema, or always use `.select('-passwordHash')`
- Add `toJSON` transforms on Mongoose models to strip sensitive fields
- Use generic error messages in production; detailed errors only when `NODE_ENV=development`
- Never log JWTs, passwords, or private keys

---

#### 7.1.11 HSM/TPM Integration for Production Key Management

**Current state:** All cryptographic operations are software-based. Private keys are stored as plaintext Base64 strings in environment variables, CLI arguments, and `.sensor-keys/` files.

**Vulnerability without it:** A server or device compromise exposes all signing keys, allowing an attacker to forge device signatures and entity countersignatures — defeating the entire hybrid signing security model.

**Recommendation:**
- **Server side:** Integrate entity signing keys with an HSM (AWS CloudHSM, Azure Key Vault, HashiCorp Vault) — keys never leave the secure enclave
- **Device side:** Use TPM (Trusted Platform Module) on IoT devices for device key storage and signing operations
- **Key wrapping:** If HSM is not available, encrypt private keys at rest with a master key and decrypt only in memory

---

#### 7.1.12 Audit Log Immutability Enforcement

**Current state:** The audit trail is hash-chained (tamper-evident via `verifyChain()`), but stored in a standard MongoDB collection. A database administrator could modify entries and recompute all subsequent hashes, making the tampering undetectable.

**Vulnerability without it:** The tamper-detection model relies on the database being honest. An insider with database access could:
- Delete audit entries and recompute the chain
- Modify telemetry values retroactively
- Erase evidence of environmental breaches

**Recommendation:**
- **External anchoring:** Periodically publish hash chain roots (Merkle roots) to an external immutable system (public blockchain, timestamping authority like RFC 3161)
- **Independent verification:** The REGULATOR stores periodic chain snapshots in a separate system — comparing snapshots detects retroactive modifications
- **Write-once storage:** Store audit logs in an append-only medium (AWS QLDB, Azure Immutable Blob Storage)
- **Multi-party verification:** At least two organizations must hold copies of the chain for cross-verification

---

#### 7.1.13 Request Payload Size Limits

**Current state:** `express.json()` is used without a body size limit.

**Vulnerability without it:** An attacker can send a multi-gigabyte JSON payload to exhaust server memory, causing a denial of service. A 1GB JSON body would be parsed into memory before any validation occurs.

**Recommendation:**
```ts
app.use(express.json({ limit: '1mb' }));
```

---

#### 7.1.14 API Versioning

**Current state:** No API versioning. All routes use `/api/` prefix.

**Vulnerability without it:** Breaking changes to endpoints will disrupt all consumers simultaneously (frontend, Node-RED, external integrations). In a pharmaceutical supply chain, API downtime can halt medicine distribution.

**Recommendation:** Version all routes: `/api/v1/auth/login`. Support parallel versions during migration periods with deprecation notices.

---

#### 7.1.15 Dependency Vulnerability Scanning

**Current state:** No automated dependency scanning or security auditing is configured.

**Vulnerability without it:** Known CVEs in transitive dependencies can introduce vulnerabilities that remain undetected until exploited.

**Recommendation:**
- Run `npm audit` in CI/CD pipeline, fail on critical/high vulnerabilities
- Integrate Dependabot or Snyk for automated vulnerability PRs
- Pin all dependency versions (lock files are already committed)
- Periodic review of dependency health and maintenance status

---

#### 7.1.16 CSRF Protection

**Current state:** No CSRF tokens are used. Authentication relies on the `Authorization` header with Bearer tokens.

**Vulnerability without it:** While Bearer tokens in headers are not automatically sent by browsers (unlike cookies), if the platform ever adopts cookie-based auth for refresh tokens, CSRF becomes critical. Additionally, any pre-flight CORS configuration error could expose the API.

**Recommendation:** If cookies are used for refresh tokens, implement CSRF tokens (double-submit cookie pattern or synchronizer token). Even with header-based auth, add CSRF protection as defense in depth.

---

### 7.2 Usability Improvements

#### 7.2.1 Frontend Signature Verification Display

**Current state:** The backend sends `signatureVerified` in telemetry responses and every `UpdateTelemetry` audit entry, but the frontend does not display this information anywhere. Users cannot see whether telemetry data was cryptographically verified.

**Why it matters:** The entire hybrid signing system is invisible to users. A REGULATOR auditing provenance cannot distinguish between verified and unverified telemetry, defeating the purpose of cryptographic signing from a trust perspective.

**Recommendation:**
- Signature verification badge (✓ verified / ✗ failed / — unsigned) in telemetry results
- Per-entry signature status in the AuditTimeline component
- Filter audit entries by signature status on the provenance page
- Visual indicator on TelemetryChart data points (e.g., different marker for signed readings)
- Add `signatureVerified` to the `TelemetryResponse` type in the frontend

---

#### 7.2.2 Real-Time Telemetry Dashboard

**Current state:** Telemetry data can only be viewed historically through the provenance page. There is no live view.

**Why it matters:** Logistics managers and warehouse operators need real-time visibility into cold chain conditions. By the time a breach shows up in the audit trail, the medicine is already invalidated.

**Recommendation:**
- WebSocket or Server-Sent Events (SSE) endpoint for real-time telemetry push
- Live dashboard with current temperature/humidity gauges per medicine pack
- Alert feed showing recent violations and auto-invalidations as they happen
- Device health overview (last seen, online/offline status)

---

#### 7.2.3 Search, Filtering, and Pagination

**Current state:** Medicine and device lists have no server-side pagination, filtering, or sorting. All records are returned in a single response.

**Why it matters:** A pharmaceutical company may track tens of thousands of medicine packs and hundreds of devices. Without pagination, list endpoints will become unusably slow and memory-intensive.

**Recommendation:**
- Server-side pagination: `?page=1&limit=20` with total count in response headers
- Filter by: state, organization, batch ID, date range, device type, device status
- Full-text search on productID, batchID, name
- Sortable columns (creation date, state, owner, last seen)
- Frontend table with pagination controls and filter dropdowns

---

#### 7.2.4 Export and Reporting

**Current state:** The provenance page has an Export button, but comprehensive reporting is limited.

**Why it matters:** Regulators require formal compliance reports. Logistics operators need manifests. Manufacturers need batch quality reports. PDF and CSV exports enable integration with existing pharmaceutical compliance workflows.

**Recommendation:**
- PDF export of provenance history with chain integrity attestation (regulatory audit)
- CSV export of telemetry readings for analysis in Lab Information Management Systems
- Batch compliance reports (all packs in a batch with status summary)
- Custody chain reports (per-organization inventory movements)
- Scheduled email reports for organization administrators

---

#### 7.2.5 Multi-Language Support (i18n)

**Current state:** All UI text is hardcoded in English.

**Why it matters:** Pharmaceutical supply chains are international. EU Falsified Medicines Directive applies across 27 member states with 24 official languages. Local regulatory bodies may require interfaces and reports in their official language.

**Recommendation:** Integrate `react-i18next` with JSON translation files. Priority languages: English, Spanish, French, German, Chinese. Use ICU message format for pluralization and date/number formatting.

---

#### 7.2.6 Accessibility (a11y)

**Current state:** No explicit accessibility testing or WCAG compliance verification has been performed.

**Why it matters:** Pharmaceutical platforms must be usable by all personnel. Accessibility is also a legal requirement in many jurisdictions (EU EAA, US ADA/Section 508).

**Recommendation:**
- Audit with `axe-core` and fix critical/serious issues
- WCAG 2.1 AA compliance as minimum target
- `aria-label` attributes on all interactive elements
- Keyboard navigation for all features
- Sufficient color contrast (not relying on color alone for status)
- Screen reader testing (NVDA, VoiceOver)

---

#### 7.2.7 Mobile Responsiveness and PWA

**Current state:** Tailwind CSS provides responsive utilities, but the application has not been specifically optimized or tested for mobile devices.

**Why it matters:** Warehouse and logistics personnel use tablets and phones for scanning and receiving in the field. Pharmacy staff may use tablets at the counter.

**Recommendation:**
- Test and optimize all pages for mobile viewports (320px–768px)
- QR/barcode scanner integration for productID entry (camera-based)
- Progressive Web App (PWA) for offline access during delivery routes
- Touch-friendly buttons (minimum 44×44px target size)
- Pull-to-refresh on list pages

---

#### 7.2.8 Notification System

**Current state:** Users have no way to be notified of critical events except by manually checking the platform.

**Why it matters:** A temperature breach that invalidates medicine during overnight transport will not be noticed until someone logs in. Recalls affecting a pharmacy's inventory require immediate action.

**Recommendation:**
- In-app notification center with unread count badge on the Navbar
- Email notifications for critical events: breach invalidation, recall, device revocation
- Configurable notification preferences (per event type, per delivery channel)
- WebSocket push for real-time browser notifications
- Consider SMS for critical alerts (regulatory recalls)

---

#### 7.2.9 Batch Operations in UI

**Current state:** All write operations are single-record (one form per medicine, one form per device, one transfer per pack).

**Why it matters:** Real logistics involves pallets of hundreds of medicine packs transferred together. Manufacturing lines produce thousands of packs per batch. Single-record operations make the platform impractical at scale.

**Recommendation:**
- Bulk transfer: select multiple packs from a list and transfer in one operation
- CSV upload for batch medicine initialization
- Bulk device registration for fleet provisioning
- Select-all and bulk status changes on the device list
- Progress indicators for long-running batch operations

---

#### 7.2.10 User Profile and Organization Management

**Current state:** Users cannot change their password, update their profile, or manage organization settings. There is no organization-level dashboard.

**Why it matters:** Password changes are essential for security hygiene. Organizations need visibility into their fleet, inventory, and team members.

**Recommendation:**
- Password change endpoint and UI
- User profile page (view/edit email, org info)
- Organization dashboard: device count, active medicines, recent violations, team members
- Team management (invite members, view roles)
- Organization-level settings (default environmental thresholds, notification preferences)

---

### 7.3 Operational Requirements

#### 7.3.1 Centralized Logging and Observability

**Current state:** Logs are scattered across 5 containers with no aggregation or correlation.

**Why it matters:** Debugging production issues requires SSH into each container. In a pharmaceutical supply chain, audit requirements may demand centralized, searchable, and retainable logs.

**Recommendation:**
- ELK stack (Elasticsearch + Logstash + Kibana) or Loki + Grafana for log aggregation
- Structured JSON logging from the API with correlation IDs for request tracing
- Log retention policy aligned with pharmaceutical regulations (often 5+ years)
- Dashboard for log search, filtering, and alerting

---

#### 7.3.2 Monitoring, Metrics, and Alerting

**Current state:** Health checks exist, but there is no metrics collection, performance monitoring, or automated alerting.

**Why it matters:** Without monitoring, performance degradation, error rate spikes, and resource exhaustion go undetected until they cause downtime.

**Recommendation:**
- Prometheus `/metrics` endpoint on the API (request latency, error rates, active connections)
- Grafana dashboards for API performance, MongoDB query times, MQTT throughput
- Alertmanager rules: API errors > 5%, response time > 2s, disk > 80%, container restarts
- Uptime monitoring for all 5 containers with PagerDuty/Opsgenie integration

---

#### 7.3.3 Database Backups and Recovery

**Current state:** MongoDB data is stored in a Docker named volume with no backup strategy.

**Why it matters:** Volume corruption, accidental deletion, or hardware failure results in total data loss — including the entire audit trail which is the core regulatory artifact.

**Recommendation:**
- Automated daily `mongodump` to external storage (S3-compatible, NFS)
- Point-in-time recovery capability with MongoDB oplog backup
- Automated backup verification: periodic restore-and-check
- Retention: 30 days daily, 12 months weekly, 5 years monthly (for regulatory compliance)
- Documented and tested restore procedure

---

#### 7.3.4 CI/CD Pipeline

**Current state:** No continuous integration or deployment pipeline. Tests must be run manually.

**Why it matters:** Manual testing is error-prone. Without CI, broken code can be deployed without running the test suite. Without CD, deployments are manual and inconsistent.

**Recommendation:** GitHub Actions / GitLab CI pipeline:
1. **Lint** — ESLint (backend + frontend)
2. **Type check** — `tsc --noEmit` (backend + frontend)
3. **Unit tests** — Jest (`npm test`)
4. **Docker build** — Build all images
5. **E2E tests** — Docker compose + integration scripts
6. **Security scan** — `npm audit`, container image scan (Trivy)
7. **Deploy** — Staging (automatic on merge to main), production (manual approval)

---

#### 7.3.5 Horizontal Scalability

**Current state:** The API is a single container with no horizontal scaling strategy.

**Why it matters:** Under load (batch operations, multiple logistics companies reporting telemetry simultaneously), a single API container becomes a bottleneck.

**Recommendation:**
- The stateless API design already allows horizontal scaling behind a load balancer
- MongoDB replica set for read scaling and high availability
- Redis for shared rate limiting state and distributed session data
- Mosquitto bridge mode or EMQX cluster for MQTT horizontal scaling
- Container orchestration with Kubernetes for auto-scaling based on load

---

#### 7.3.6 Disaster Recovery Plan

**Current state:** No documented disaster recovery procedure.

**Why it matters:** In a regulated pharmaceutical supply chain, unplanned downtime blocks medicine distribution. Regulatory bodies may require documented recovery procedures and defined SLAs.

**Recommendation:**
- Define RTO (Recovery Time Objective): < 1 hour
- Define RPO (Recovery Point Objective): < 15 minutes
- MongoDB replica set with automated failover
- Infrastructure as Code (Terraform/Pulumi) for reproducible environments
- Documented runbook for each failure scenario
- Regular disaster recovery drills (quarterly)

---

#### 7.3.7 Compliance and Regulatory Documentation

**Current state:** The platform enforces pharmaceutical supply chain rules, but there is no formal compliance mapping to regulatory standards.

**Why it matters:** For the platform to be used in production, it must demonstrate compliance with applicable regulations. Without formal mapping, regulatory auditors cannot verify coverage.

**Recommendation:**
- Map features to **EU Falsified Medicines Directive (FMD)** articles
- Map features to **Drug Supply Chain Security Act (DSCSA)** requirements (US market)
- **Good Distribution Practice (GDP)** compliance checklist
- **GxP** validation documentation (IQ/OQ/PQ)
- On-demand compliance report generation with current system status
- Traceability matrix linking requirements → features → tests

---

#### 7.3.8 Data Retention and Archival Policy

**Current state:** All data is retained indefinitely in MongoDB with no archival strategy.

**Why it matters:** As the platform scales, the database will grow unboundedly. Pharmaceutical regulations require specific retention periods, and old data should be archived to maintain query performance.

**Recommendation:**
- Define retention periods per data type (audit logs: 10+ years, telemetry: 5 years, device metadata: 3 years after revocation)
- Automated archival to cold storage (S3 Glacier, Azure Cool Blob)
- Maintain audit trail accessibility: archived data must remain queryable for regulatory requests
- Database compaction and index optimization for active data

---