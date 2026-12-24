# EduQuest — Phase 8.5 Monitoring, Logging & Operational Security

## 1. Health Checks
- **Liveness (`GET /api/v1/health`):** Confirms PHP/Laravel process responds (`200 { data: { status: "ok", service: "eduquest-api" } }`).
- **Readiness (`GET /api/v1/health/ready`):** Executes `SELECT 1` on the configured database. Returns `200` when ready or `503 SERVICE_UNAVAILABLE` on failure—never exposing DB hostnames, credentials, or stack traces.

---

## 2. Logging & PII/Secret Hygiene
- **Production Channel:** `LOG_CHANNEL=daily`, `LOG_LEVEL=info`, `LOG_DAILY_DAYS=14`.
- **Prohibited in Logs:** Passwords, `Authorization: Bearer` tokens, password reset tokens, `Challenge.secret_config`, and student answer payloads.

---

## 3. Recommended Operational Alerts
- **Availability:** `/api/v1/health` or `/api/v1/health/ready` non-200 for > 2 consecutive checks.
- **Error Spike:** HTTP `5xx` rate > 1% over 5 minutes.
- **Auth & Gameplay Abuse:** Spike in `429` responses from `throttle:auth-login` (`5/min`) or `throttle:gameplay` (`60/min`).
- **Storage & DB:** Disk usage > 80% on `storage/logs` or MySQL volume; InnoDB lock wait timeouts.
