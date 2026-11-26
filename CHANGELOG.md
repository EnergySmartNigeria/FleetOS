# FleetOS Changelog

All notable releases of **Energy Smart Nigeria — FleetOS** (`EsnBackend`, `EsnClient-Portal`, `esnAdmin Portal`, and `EsnMlService`) are documented here.

---

## [v1.6.0] — 2026-11-26 *(Staging)*
### Maintenance Service Provider Portal & Automated Maintenance Due Alerts
- **Vendor Portal (`/vendor/login` & `/vendor`):**
  - Dedicated isolated `vendor_portal_accounts` authentication (`VENDOR_PORTAL` JWT) hosted inside the existing frontend bundle (zero extra VPS containers/RAM).
  - Workshop Job Queue, **Itemized Quote Builder** (Parts & Labor), **Inspection & Odometer Photo Uploads** (`CHECK_IN`, `DIAGNOSTIC`, `COMPLETED`), job status progression, invoice submission, and **Invoices & Payouts** tracker.
  - **Hybrid Settlement Model:** Supports both **Direct Client Settlement** and **ESN Managed Settlement** per work order.
- **Admin Vendor Login Provisioning:**
  - Added **Portal Login** provisioning modal on every verified workshop in Admin Portal → Maintenance Vendors + `POST /api/v1/admin/maintenance-vendors/work-orders/:workOrderId/settle`.
- **Client Quote Approval:**
  - Pending Vendor Quotes panel in Client Portal → Vehicle Maintenance with 1-click **Approve (Direct Pay)**, **Approve (ESN Managed)**, and **Request Revision**.
- **Automated Maintenance Due SMS & Email Alerts:**
  - Daily **8:00 AM WAT** (`@Cron('0 7 * * *')`) fleet scanner checking mileage (`≤ 500 km` remaining or overdue) and service date (`≥ 6 months`).
  - Routes Email (Zoho SMTP) & SMS (Termii) to HQ Fleet Admins, matching Regional Managers, and Compliance/Operations Stakeholders with 7-day anti-spam cooldown (`maintenance_alert_logs`), plus a manual **"Send Due Alerts Now"** trigger button.

---

## [v1.5.0] — 2026-11-26 *(Staging)*
### Compliance & Documents Radar
- **Dedicated Client Portal Page (`/compliance`):**
  - Tracks all **9 Nigerian statutory vehicle particulars** (`Vehicle License`, `Insurance`, `Roadworthiness`, `Hackney Permit`, `CMR`, `Proof of Ownership`, `Heavy Duty / Interstate`, `Tinted Glass Permit`, `Tracker / Speed Limiter Cert`), **Custom Documents**, and **Driver's Licenses**.
  - 4 KPI cards (`Compliant Vehicles`, `Expiring ≤ 30 Days`, `Expired`, `Missing Core Docs`), Vehicle Compliance Matrix, Driver Licenses tab, PDF/Image scan uploads (up to 5 MB), regional scoping, and Read-Only enforcement for `EXECUTIVE_VIEWER`.

---

## [v1.4.0] — 2026-11-25 *(Staging)*
### Enterprise Client Onboarding, Private Invite Links, 6-Stakeholder RBAC & Driver Profiles
- **Private Invite-Only Client Onboarding:**
  - ESN Admin Portal generates single-use expiring private onboarding links (`onboarding_invites`, `POST/GET/DELETE /api/v1/admin/onboarding/invites`) paired with the ESN Glass website form (`client-onboarding.html?invite=ESN-...`).
  - Auto-provisions Company, KYB, Regional Hubs, Regional Managers, Stakeholders, Vehicles (with Last Odometer, Last Service Date & 5 Statutory Particulars), Drivers, and Curfew/Fraud Policies in one submission (`POST /api/v1/public/onboarding/submit`).
- **Role-Based Access (Up to 6 Client Stakeholders):**
  - Added `users.accessRole` (`HQ_ADMIN`, `REGIONAL_MANAGER`, `FINANCE`, `COMPLIANCE_SAFETY`, `OPERATIONS`, `EXECUTIVE_VIEWER`) propagated through JWT & login payloads, with role-filtered Client Portal sidebar navigation.
- **Dedicated Driver Profiles (`/drivers`):**
  - Enriched `drivers` entity (`staffId`, `licenseExpiry`, `region`, `isPoolDriver`) and added Client Portal **Driver Profiles** directory with KPI cards, search/region/type filters, license expiry warning badges, profile detail modal, and CRUD management.

---

## [v1.3.0] — 2026-11-25 *(Staging)*
### Multi-Stop Trip Scheduling & Multi-Region Fleet Scoping
- **Multi-Stop Trip Scheduling:**
  - Added `trips.stops` JSONB waypoints, multi-leg distance/fuel/ETA computation, 300m GPS auto-arrival detection, `PATCH /api/v1/client/trips/:id/stops/:stopId`, and interactive `+ Add Stop` route builder & timeline in Client Portal.
- **Multi-Region Client Setup & Per-Region Reports:**
  - Added `companies.regions`, `users.region`, `vehicles.region`, and `reports.region` with automatic regional scoping for Regional Managers and per-region filtering across all 9 report templates.

---

## [v1.2.0] — 2026-11-25 *(Live on Production & Staging)*
### Admin User Management UI Upgrade
- Redesigned Add / Edit / View User modal (`UsersPage.tsx`, `UsersPage.css`) with padded scrollable body, optional Company for ESN Admins, and password visibility toggle.

---

## [v1.1.0] — 2026-11-25 *(Staging)*
### Fraud & Security Center (Phases 1–3) & Onafriq HTTP 400 Hotfix
- **Fraud & Security Center:**
  - 17-case Fuel Fraud & Governance engine (`fraud_alerts`, `fuel-fraud.service.ts`, `fraud-governance.service.ts`, `fraud.controller.ts`, `admin/fraud.controller.ts`).
  - Client **Fraud Center** (`/fraud-center`) with Governance Panels, Station/Receipt controls, Dashcam evidence viewer, and Admin **Fraud & KYB Oversight**.
  - Auth hardening: 5-attempt brute-force lockout, login audit logging, and optional Email OTP 2FA.
- **Onafriq Sync Hotfix:**
  - Added strict numeric account ID guard (`isValidNumericAccountId`) in `onafriq-sync.service.ts` and `onafriq.service.ts` to prevent HTTP 400 storms from malformed card IDs.

---

## [v1.0.0] — 2026-11-24 *(Initial Monorepo Baseline)*
- Initial ESN FleetOS monorepo commit (`EsnBackend`, `EsnClient-Portal`, `esnAdmin Portal`): Driver Camera (JC181), API Monitor / QA, 3-Level Card Loads, MapTiler upgrades, and Magic-Link Maintenance Vendor dispatch.
