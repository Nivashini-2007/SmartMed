# SmartMed Security Review & Verification

# Security Summary

**Reviewed Files**: 48
**Issues Resolved**: 3

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Disabled Account JWT Access | `backend/src/main/java/com/smartmed/security/JwtAuthenticationFilter.java` | 53 | Spring Boot JWT filter loaded `UserDetails` with `.disabled(...)` set by `CustomUserDetailsService`, but did not check `userDetails.isEnabled()` before populating `SecurityContextHolder`. | Medium | Fixed | Added an explicit `userDetails.isEnabled()` check before authenticating the request context so deactivated accounts are rejected immediately. |
| Race Condition on First-Run Admin Claim | `server/routes.ts` | 458 | `POST /api/auth/admin-claim` checked the existing `ADMIN` count outside a transaction before inserting, leaving a brief concurrent window where two simultaneous requests could race. | Medium | Fixed | Moved the `ADMIN` existence check, duplicate email check, and user insertion into an atomic `withTransaction(...)` block. |
| Unvalidated Numeric Route Parameters | `server/routes.ts` | 67 | Route handlers coerced `:id`, `:patientId`, and `:linkId` path segments with `Number(...)`, allowing `NaN` or negative inputs to reach queries instead of failing validation cleanly. | Low | Fixed | Added `parsePositiveId(...)` enforcing strict positive integer regex and safe integer bounds across all entity routes, returning `400 Bad Request` on malformed IDs. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Secrets & Credentials | `.env.example`, `server/auth.ts`, `backend/src/main/resources/application.yml` | Database credentials, JWT signing secrets, SMTP passwords, Twilio tokens, and admin setup passcodes are read exclusively from server environment variables; never exposed in browser code or audit logs. |
| Password & Token Security | `server/auth.ts`, `src/services/apiClient.ts` | Passwords are hashed with BCrypt; JWTs are held strictly in JavaScript memory (no `localStorage`/`sessionStorage`) and invalidated on logout via `revoked_tokens`. |
| Caregiver Consent & IDOR Isolation | `server/routes.ts`, `server/alerts.ts`, `backend/src/main/java/com/smartmed/service/MissedDoseAndAlertService.java` | Patient queries filter by authenticated `patientId`. Caregiver monitoring, analytics, risk, alerts, inventory, and report endpoints strictly verify an `ACTIVE` row in `caregiver_patients` and deny access (`403`) once revoked. |
| SQL & CSV Formula Injection | `server/db.ts`, `server/routes.ts` | All SQL statements use parameterized placeholders (`?`) or Spring Data JPA bindings. CSV report cells escape quotes and neutralize leading formula characters (`=`, `+`, `-`, `@`, tab, CR). |
| Audit Log Sanitization | `server/audit.ts`, `backend/src/main/java/com/smartmed/audit/AuditLogService.java` | Audit metadata strips sensitive keys (`password`, `passwordHash`, `token`, `jwt`, `secret`, `authorization`, `apiKey`) before persisting append-only entries. |
| Dependency Audit | `bun.lock`, `package.json` | Ran `bun audit` across 426 resolved packages with 0 reported vulnerabilities. |

## PoC Verification

### Disabled User Blocked in Spring Boot JWT Filter

#### Summary
| Field | Value |
|---|---|
| Issue Type | Stale JWT Accepted After Account Deactivation |
| Impact | Medium |
| Affected File | `backend/src/main/java/com/smartmed/security/JwtAuthenticationFilter.java:54` |
| Test Scenario | `GET /api/patients/me` with a valid Bearer JWT belonging to a user whose `active` flag was set to `false` by an admin. |

#### How It Was Fixed
Added an `if (userDetails.isEnabled())` guard after `CustomUserDetailsService.loadUserByUsername(email)` so Spring Security only establishes an authenticated `SecurityContext` when the account remains active.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request with unexpired Bearer token enters `JwtAuthenticationFilter.doFilterInternal` | Token signature and revocation table are checked |
| 2 | `CustomUserDetailsService.loadUserByUsername` maps `user.getActive() == false` to `.disabled(true)` | `userDetails.isEnabled()` returns `false` |
| 3 | Guard `if (userDetails.isEnabled())` at line 54 evaluates `false` | **Handled Safely** — `SecurityContext` remains unauthenticated and Spring Security returns `401/403` |

#### Conclusion
**Fix Verified** - Deactivated accounts lose API access immediately even if a previously issued JWT has not yet expired.

---

### Atomic First-Run Admin Claim

#### Summary
| Field | Value |
|---|---|
| Issue Type | Concurrent Initialization Race Condition (TOCTOU) |
| Impact | Medium |
| Affected File | `server/routes.ts:478` |
| Test Scenario | Two simultaneous `POST /api/auth/admin-claim` requests issued before an administrator exists. |

#### How It Was Fixed
Moved the `SELECT COUNT(*) ... WHERE role = 'ADMIN'` check and `INSERT INTO users` statement inside `withTransaction(...)`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Concurrent `POST /api/auth/admin-claim` requests pass schema and optional timing-safe passcode check | Enter `withTransaction` |
| 2 | First transaction commits `role = 'ADMIN'`; second transaction sees `cnt > 0` | Second request throws `HttpError(403, ...)` |
| 3 | Final result | **Handled Safely** — Only one initial admin can be claimed; public admin creation remains blocked afterward |

#### Conclusion
**Fix Verified** - Concurrent claim attempts cannot create duplicate initial administrators.

---

### Strict Positive Integer Validation for Path Parameters

#### Summary
| Field | Value |
|---|---|
| Issue Type | Malformed Path Identifier Coercion |
| Impact | Low |
| Affected File | `server/routes.ts:67` |
| Test Scenario | `POST /api/doses/not-a-number/taken` or `GET /api/caregivers/patients/-5/overview` |

#### How It Was Fixed
Introduced `parsePositiveId(raw, label)` requiring `/^\d+$/` and `Number.isSafeInteger(num) && num > 0` across all entity routes.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request with non-numeric or negative `:id` / `:patientId` enters route handler | `parsePositiveId` inspects raw string |
| 2 | Regex `/^\d+$/` or `num <= 0` fails at line 69 | Throws `HttpError(400, 'Invalid ...')` before DB query runs |
| 3 | Global error handler serializes clean `400 Bad Request` JSON | **Handled Safely** |

#### Conclusion
**Fix Verified** - Malformed path IDs are rejected deterministically with HTTP 400 before reaching database queries.
