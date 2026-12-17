# FleetOS Changelog

All notable releases of **Energy Smart Nigeria — FleetOS** (`EsnBackend`, `EsnClient-Portal`, `esnAdmin Portal`, and `EsnMlService`) are documented here.

---

## [v1.22.0] — 2026-12-17 *(Production & Staging)*
### FleetOS Driver Native App (Phase 1 — Expo React Native) + Driver Loyalty & Verification APIs
- **Backend (`EsnBackend/src/driver-app/`):**
  - Added `DriverAppModule`, `DriverAppController`, and `DriverAppService` (`/api/v1/driver/*`) with auto-provisioned PostgreSQL tables (`driver_receipt_verifications`, `driver_station_price_reports`, `driver_loyalty_ledger`, `driver_pretrip_inspections`, `driver_sos_incidents`).
  - Implemented Driver Login (`POST /api/v1/driver/auth/login`), Home Dashboard (`GET /api/v1/driver/home`), Fuel Receipt + Odometer Verification (`POST /api/v1/driver/receipts`, `+20 pts` with 30-min cooldown), Station Pump Price Reporting (`POST /api/v1/driver/station-prices`, `+15 pts` with daily per-station cooldown), Year-End Rewards & Leaderboard (`GET /api/v1/driver/rewards`, `Bronze → Silver → Gold → Platinum`), Daily Pre-Trip Check (`POST /api/v1/driver/pre-trip`, `+10 pts`), and Breakdown/Tow SOS (`POST /api/v1/driver/sos`).
- **Native Mobile App (`EsnDriverApp/`):**
  - Scaffolded React Native + Expo TypeScript app (`Android` & `iOS`) with 6 native screens (`LoginScreen`, `HomeScreen`, `ReceiptVerifyScreen`, `StationPriceScreen`, `RewardsScreen`, `SafetyAndDocsScreen`), native camera + GPS integration, secure JWT persistence, and automatic FleetOS vs. FleetOS Lite theming.

## [v1.21.63] — 2026-12-16 *(Production & Staging)*
### Excel-Proof Card Load CSV Matching (Leading Zeros, Currency & Formula Normalization)
- **Backend (`card-load.service.ts`):** Fixed CSV card-load batch matching when spreadsheets are opened/edited in Microsoft Excel (which automatically strips leading zeros like `0027037112` → `27037112` or `0412` → `412`, or wraps text in `'...` / `="..."`, or adds `NGN` / `.0`). CID and Last4 matching now normalize leading zeros while preserving the full leading-zero `cardReference` on the approved MerchantLite CSV.

## [v1.21.59] — 2026-12-16 *(Production & Staging)*
### Admin Login Editorial Redesign (Matching Client Portal), Zero-Pill Typography & True Empty FleetOS Lite Admin Workspace
- **Admin Login (`AuthPage.tsx`, `AuthPage.css`):** Mirrored the Client Portal's warm-stone (`#f6f5f2`) left editorial panel + crisp white right sign-in workspace, hairline feature dividers, and 2-box `Choose Platform` selector (`FleetOS Admin` vs. `FleetOS Lite Admin` + plain-text `All Products` toggle).
- **Zero-Pill Cleanup (`Sidebar.tsx`, `Dashboard.tsx`, `AdminDeviceHealthPanel.tsx`, `CompanyPage.tsx`):** Replaced all rounded pill badges/tabs with clean text & minimal underline tabs.
- **Strict FleetOS Lite Isolation & Card Stripping (`Dashboard.tsx`, `VehicleManagementPage.tsx`, `CompanyPage.tsx`, `ApiMonitorPage.tsx`):**
  - Stripped all card-related KPIs, `TransactionTable`, card columns, card dropdowns, and low-balance card thresholds from **FleetOS Lite** mode in Admin Portal.
  - Strictly scoped **Overview**, **Companies**, **Vehicles & Devices**, and **API & Device Health** to `FLEETOS_LITE` companies only (showing clean empty/0 state until Lite clients are onboarded).

## [v1.21.58] — 2026-12-16 *(Production & Staging)*
### Calendar Dates Alongside 24h Times on Overview Heatmap & Tank Curve
- **Client Portal (`FleetActivityHeatmapCard.tsx`, `SensorPipelineAndCurveCard.tsx`):** Added explicit calendar date range badges (`Dec 10 – Dec 16, 2026` in `7D`, `Nov 17 – Dec 16, 2026` in `30D`), per-row dates in `7D` mode, and real local Date + 24h Time X-axis labels on the Smoothed Tank Curve.

## [v1.21.56] — 2026-12-16 *(Production & Staging)*
### Strict FleetOS Full Suite vs. FleetOS Lite Onboarding & Login Isolation
- **Backend (`auth.service.ts`, `login.dto.ts`, `companies.service.ts`, `create-company.dto.ts`):**
  - Added strict server-side cross-tier login enforcement in `AuthService.login()`: accounts registered for **`FLEETOS_LITE`** are blocked (`403 Forbidden`) from signing into **FleetOS Full Suite**, and accounts registered for **`FLEETOS`** (Full Suite) are blocked (`403 Forbidden`) from signing into **FleetOS Lite**, with full audit logging.
  - Wired `productTier` (`FLEETOS` | `FLEETOS_LITE`) into `POST /admin/companies` (`CompaniesService.create()`) so newly created companies always persist their tier and `fuelTrackingMode` (`VIRTUAL_CARD` vs. `HARDWARE_SENSOR`).
- **Admin Portal (`CompanyPage.tsx`, `services/api.ts`):** Added the 2-option **FleetOS Full Suite** vs. **FleetOS Lite** selector to the **Add New Company** modal (matching the existing selector in **Client Onboarding**).
- **Client Portal (`AuthLayout.tsx`, `authService.ts`, `authSlice.ts`):** Sends `portalTier` (`FLEETOS` | `FLEETOS_LITE`) on login and locks `fleetos_platform_mode` to the authenticated company's true registered tier.

## [v1.21.55] — 2026-12-15 *(Production & Staging)*
### ESN Admin Portal Product Switcher (`All Products` | `FleetOS Full Suite` | `FleetOS Lite`)
- **Admin Login & Persistent Sidebar (`AdminProductContext.tsx`, `AuthPage.tsx`, `Sidebar.tsx`, `Dashboard.tsx`):**
  - Added the **All Products | FleetOS | FleetOS Lite** pill switcher on the **Admin Login Page** (dynamically adapting brand copy, feature list, and Emerald vs. ESN Orange styling) and persisted the active workspace inside the **Admin Sidebar** so HQ admins can switch tiers in 1 click without signing out.
  - In **FleetOS Lite** mode, card-only admin menus (`Card Management`, `Card Activity`, `Regional Fuel Prices`) are automatically hidden and active styling shifts to Emerald.
  - Added **`API & Device Health`** directly into the Admin sidebar under **System**, giving 1-click access to Live API Traffic, Automated QA Health Checks, and the new **Device & Data Quality** dashboard.

## [v1.21.54] — 2026-12-15 *(Production & Staging)*
### Telemetry & Sensor Pipeline Health in FleetOS Full Suite (Fuel Activity) & ESN Admin Portal
- **FleetOS Full Suite (`FuelActivityPage.tsx`):** Mounted `<SensorPipelineAndCurveCard />` (Data Engineering: **Telemetry Pipeline Health** + Data Science: **Smoothed Tank Curve & Anomaly Detection**) directly inside **Fuel Activity** (`/fuel-activity` → Live Fuel Status tab).
- **ESN Admin Portal (`AdminDeviceHealthPanel.tsx`, `VehicleManagementPage.tsx`, `ApiMonitorPage.tsx`, `services/api.ts`):** Added **Fleet-Wide Device & Telemetry Data Quality** monitor across all clients (Data Quality Score `%`, Fresh `<24h` vs. Silent `>24h` vs. Unbound IMEI stacked bar chart per client company, Fuel Telemetry coverage, Low Voltage `<11.8V` alerts, and filterable watchlist) in both **Vehicle Management** and **API & System Monitor → Device & Data Quality**.

## [v1.21.53] — 2026-12-15 *(Production & Staging)*
### Data Engineering & Data Science Analytics Suite (5 Interactive Charts across FleetOS & FleetOS Lite)
- **Data Engineering (`SensorPipelineAndCurveCard.tsx`, `FuelSensorMonitorPage.tsx`):** Added **Telemetry & Sensor Pipeline Health** chart tracking live ingestion coverage (active GPS/OBD trackers, hardware fuel probes, stale/silent devices >24h, and overall Data Quality Score `%`).
- **Data Science — Fuel Anomaly Detection (`SensorPipelineAndCurveCard.tsx`, `FuelSensorMonitorPage.tsx`):** Added **Smoothed Tank Level Curve & Anomaly Detection** separating genuine refuel spikes from sudden siphoning drops and sensor slosh noise.
- **Data Science — Predictive Maintenance (`PredictiveBreakdownRiskCard.tsx`, `VehicleMaintenancePage.tsx`):** Added **Predictive Breakdown Risk (14–30 Days)** horizontal risk-ranking bar chart scoring vehicles by overdue mileage, service aging, and breakdown history.
- **Data Science — Driver Intelligence (`DriverEfficiencyQuadrantCard.tsx`, `DriverIntelligencePage.tsx`):** Added **Driver Safety vs. Eco-Efficiency Quadrant** scatter plot segmenting drivers into *Star Drivers*, *Safe but Wasteful*, *Efficient but Risky*, and *High Priority Coaching*.
- **Data Science — Forecast Uncertainty (`FuelForecastPage.tsx`):** Upgraded the **Fuel Forecast** chart to a `ComposedChart` with a shaded **±10% Confidence Band** (`Area`) around ML predictions.

## [v1.21.52] — 2026-12-15 *(Production & Staging)*
### FleetOS & FleetOS Lite <-> ESN Support Portal Full Sync (1-Click SSO, Tier Tagging & Notifications Center)
- **ESN Support Portal (`C:\xampp\htdocs\ESN-support\sso.php`, `api/tickets.php`, `submit-ticket.php`):**
  - Added 1-click POST SSO (`sso.php`) validating FleetOS JWTs against `/api/v1/client/auth/me` with real name/company JIT provisioning and `FLEETOS` / `FLEETOS_LITE` session tier awareness.
  - Added JWT-authenticated JSON API (`api/tickets.php`) for live ticket sync + in-app ticket creation, auto-tagging `[FleetOS]` / `[FleetOS Lite]` and hiding card-only categories for Lite clients.
- **Client Portal (`supportSso.ts`, `NotificationsDrawer.tsx`, `DashboardLayout.tsx`):**
  - Sidebar **Client Support** button now performs seamless 1-click SSO into `support.energysmartng.com` (zero re-login).
  - **Notifications Center** now syncs live ESN Support ticket updates under a dedicated **`Support`** filter pill + includes an inline **New Ticket** composer right inside FleetOS & FleetOS Lite.

## [v1.21.51] — 2026-12-15 *(Production & Staging)*
### Fleet Operations Heatmap (7d × 24h) Replacing Overview Nigeria Map on Both Full Suite & Lite
- **Client Portal (`FleetActivityHeatmapCard.tsx`, `DashboardPage.tsx`, `FleetOsLiteOverview.tsx`):** Replaced the Overview Nigeria Map with an interactive **7d × 24h Fleet Operations Heatmap** (`Mon–Sun` × 4-hour blocks with after-hours/weekend indicators, **Activity / Refuels / Alerts** layer tabs, hover shift details, and **Peak Window / After-Hours / Busiest Day** takeaways) on both **FleetOS Full Suite** and **FleetOS Lite**.

## [v1.21.50] — 2026-12-15 *(Production & Staging)*
### Unified Hover-to-Expand Sidebar, Notifications Center, Official Nigeria Map & Status Donut for Both FleetOS Full Suite & FleetOS Lite
- **Client Portal (`DashboardLayout.tsx`, `PageHeader.tsx`, `DashboardPage.tsx`):**
  - Rolled out the unified **Hover-to-Expand Sidebar** (`70px` icon rail → smooth `252px` expand on hover, optional Pin toggle, zero horizontal scrollbar, Light ↔ Dark/Emerald theme pill) to **both FleetOS Full Suite** (ESN Orange + Dark Navy accents) and **FleetOS Lite** (Emerald/Teal accents).
  - Enabled the **Notifications Center** bell + slide-over drawer across both Full Suite and Lite.
  - Added the official **Nigeria 36 States + FCT Choropleth Map** and **Fleet Status / Tank Health Donut Chart** to **FleetOS Full Suite Overview** (`DashboardPage.tsx`) alongside **FleetOS Lite Overview** (`FleetOsLiteOverview.tsx`).

## [v1.21.49] — 2026-12-15 *(Staging Preview)*
### FleetOS Lite Hover-to-Expand Sidebar (Zero Horizontal Scrollbar)
- **Client Portal (`DashboardLayout.tsx`):** Converted the **FleetOS Lite** sidebar to auto-collapse to a crisp `70px` icon rail and smoothly expand to `252px` whenever you hover over any icon (with an optional Pin toggle to lock open), and eliminated horizontal scrollbars via `overflow-x-hidden`.

## [v1.21.48] — 2026-12-15 *(Staging Preview)*
### FleetOS Lite Single Unified Collapsible Sidebar (Option B)
- **Client Portal (`DashboardLayout.tsx`):** Replaced the dual-rail sidebar in **FleetOS Lite** with a clean single unified collapsible sidebar (`252px` expanded ↔ `70px` icon-only rail with floating hover tooltips), single logo header, rounded pill active items, and a compact bottom utility dock (`Light / Emerald` toggle, Notifications bell, Client Support) — eliminating all duplicate nav icons and logos.

## [v1.21.47] — 2026-12-15 *(Staging Preview)*
### Official Nigeria 36 States + FCT Choropleth Map
- **Client Portal (`nigeriaStatesPaths.ts`, `NigeriaFleetMapCard.tsx`):** Replaced simplified outline with official geoBoundaries ADM1 administrative polygons for all **36 Nigerian states + FCT**, with per-state choropleth shading, hover highlighting, live count badges, and interactive state tooltips.

## [v1.21.46] — 2026-12-15 *(Staging Preview)*
### FleetOS Lite Dual-Rail Collapsible Sidebar, Notifications Center, Nigeria Fleet Map & Status Donut
- **Client Portal (`DashboardLayout.tsx`, `PageHeader.tsx`, `NotificationsDrawer.tsx`, `NigeriaFleetMapCard.tsx`, `FleetStatusDonutCard.tsx`, `FleetOsLiteOverview.tsx`):**
  - Upgraded **FleetOS Lite** to a dual-rail collapsible sidebar (slim icon rail with hover tooltips, rounded pill active items, one-click Collapse/Expand, and Light White ↔ Deep Emerald theme switch).
  - Added **Notifications Center** (bell icon in sidebar rail & top header with unread badge + slide-over drawer with category filters, mark-read persistence, and vehicle/alert drilldowns).
  - Added interactive **Nigeria Fleet Distribution Map** (36 States + FCT SVG map with Vehicles / Moving / Alerts layers and ranked top states) and **Fleet Status / Tank Health Donut Chart** to the **FleetOS Lite** Overview page.
  - Full Suite sidebar & overview remain untouched pending user sign-off on Staging.

## [v1.21.45] — 2026-12-15 *(Production & Staging)*
### FleetOS Lite Reports Filtering (Hide Onafriq / Card-Only Templates)
- **Client Portal (`ReportsPage.tsx`, `api.ts`):** Filtered out Onafriq/card-only report templates (`Transaction History`, `Fuel Forecast`, `Fuel Cards`) in **FleetOS Lite**, leaving the 6 telemetry & operations reports (`Fleet Overview`, `Fuel Consumption` updated for hardware sensors, `Vehicle Performance`, `Trip Management`, `Maintenance`, and `Driver Behaviour & Alerts`) while preserving strict report-history isolation. Full Suite keeps all 9 reports.

## [v1.21.44] — 2026-12-15 *(Production & Staging)*
### FleetOS Lite Fraud Center (Physical Theft & Tracksolid Dashcam Mode)
- **Client Portal (`EsnClient-Portal/src/pages/FraudCenterPage.tsx`):** Adapted **Fraud Center** for **FleetOS Lite** by stripping out card freezing, filling stations & receipts, card audit checklists, and Naira card-spend KPIs, leaving only physical theft cases (fuel siphoning / parked tank drains, tracker power-cut / tamper, unauthorized movement), physical theft playbooks, and **Tracksolid dashcam evidence clips**. Full Suite Fraud Center remains unchanged.

## [v1.21.43] — 2026-12-14 *(Production & Staging)*
### FleetOS Lite Telemetry Modules: Fuel Sensor Monitor, Utilization & Idling, and Live Alerts
- **Client Portal (`FuelSensorMonitorPage.tsx`, `UtilizationIdlingPage.tsx`, `LiveAlertsFeedPage.tsx`):**
  - Removed **Fuel Forecast** (card-spend ML) alongside **Fuel Activity** from **FleetOS Lite** and relabeled the Lite sidebar section to **Fleet & Telemetry**.
  - Added **Fuel Sensor Monitor** (`/fuel-sensor-monitor`) for live wired JimiIoT tank levels (Litres & `%`), sensor-detected refuels, parked siphoning / drain alerts, and CSV export.
  - Added **Utilization & Idling** (`/utilization-idling`) for engine-on idling waste (hours & estimated litres burned), configurable after-hours / weekend movement detection, and fleet utilization rate.
  - Added **Live Alerts & Telemetry Feed** (`/live-alerts`) unifying 6 JimiIoT hardware channels (Fuel Drain, Tamper/Power-Cut, Overspeeding, Geofence Breach, SOS, Harsh Driving).
  - Updated **PageHeader** subtitle in Lite mode and pointed **FleetOsLiteOverview** low-fuel links to `/fuel-sensor-monitor`. Full Suite sidebar & pages remain unchanged.

## [v1.21.42] — 2026-12-14 *(Production & Staging)*
### Remove Fuel Activity from FleetOS Lite
- **Client Portal (`DashboardLayout.tsx`, `FleetOsLiteOverview.tsx`):** Removed **Fuel Activity** from the **FleetOS Lite** sidebar and redirected Overview low-fuel drilldowns to `/vehicles`.

## [v1.21.41] — 2026-12-14 *(Production & Staging)*
### FleetOS Lite `/vehicles` Table Columns (Tracker IMEI & Tank/Rate)
- **Client Portal (`EsnClient-Portal/src/pages/VehiclesPage.tsx`):** Replaced `CARD REF / ID`, `BALANCE`, and `(CARD)` status pills on `/vehicles` with **`TRACKER IMEI`** and **`TANK / RATE`** (and telemetry-only Online/ACC status) when in **FleetOS Lite** mode, plus updated CSV export headers.

## [v1.21.40] — 2026-12-14 *(Production & Staging)*
### Strict FleetOS Lite Data Isolation (Zero Full-Suite Vehicle Bleed)
- **Client Portal (`api.ts`, `authSlice.ts`):** Isolated **FleetOS Lite** so vehicles, command center markers, trips, fuel activity, and driver telemetry from `FLEETOS` Full Suite companies never bleed into **FleetOS Lite**. FleetOS Lite stays cleanly empty (`0` vehicles across Overview, Command Center, Vehicles, etc.) until a company/vehicle is explicitly onboarded under the `FLEETOS_LITE` tier in Admin Portal.

## [v1.21.39] — 2026-12-14 *(Production & Staging)*
### FleetOS Product Tiers (Full Suite vs. Lite), Hardware Fuel Sensor Support & Lite Sidebar Polish
- **Backend (`jimi-sync.service.ts`, `client-onboarding.service.ts`, `companies.service.ts`, `auth.service.ts`):**
  - Upgraded JimiIoT hardware fuel sensor parsing (`trackerOil` & `trackerOils`) to handle **Litres (`"45.50L"`, `"180L"`)** from RS485/analog capacitive & ultrasonic fuel probes, **Percentage (`"85.00%"`)**, and **multi-tank `trackerOils` arrays** — automatically disabling virtual fuel tracking when live hardware sensor readings arrive.
  - Added company-level `productTier` (`FLEETOS` | `FLEETOS_LITE`) and `fuelTrackingMode` (`VIRTUAL_CARD` | `HARDWARE_SENSOR`) in Onboarding, Company Edit, and Auth payloads.
- **Admin Portal (`ClientOnboardingPage.tsx`, `CompanyPage.tsx`):**
  - Added **Product Tier** selector (`FleetOS Full Suite` vs. `FleetOS Lite`) during Client Onboarding and inside Company Edit, plus a live tier badge on the Company 360 header.
- **Client Portal (`platformMode.ts`, `DashboardLayout.tsx`, `DashboardPage.tsx`):**
  - Removed **Filling Stations** from the **FleetOS Lite** sidebar (alongside Cards & Transactions).
  - Auto-routed any `FLEETOS_LITE` company directly into the FleetOS Lite interface on login.

## [v1.21.38] — 2026-12-14 *(Production & Staging)*
### Open Fleet Intelligence OS Lite on Production
- **Client Portal (`AuthLayout.tsx`, `platformMode.ts`):** Unlocked **Fleet Intelligence OS Lite** sign-in and Overview on Production alongside Staging so users can sign into the non-Onafriq FleetOS Lite experience directly on `client.energysmartng.com`.

## [v1.21.37] — 2026-12-14 *(Staging)*
### FleetOS Lite Overview Page & Non-Onafriq Sidebar (Staging)
- **Client Portal (`platformMode.ts`, `DashboardLayout.tsx`, `FleetOsLiteOverview.tsx`, `DashboardPage.tsx`):**
  - Scoped **FleetOS Lite** sidebar to exclude Onafriq card modules (`Cards`, `Transactions`) and keep all fleet, telemetry, fuel, driver safety, compliance, maintenance, AI Agents, and reports features.
  - Built the dedicated **FleetOS Lite Overview** page (`FleetOsLiteOverview.tsx`) with zero Onafriq/card widgets: 4 pure fleet & telemetry KPIs (`Total Fleet Vehicles`, `Online / Active Fleet`, `Low Fuel Alerts`, `Avg Driver Safety Score`), physical fuel consumption trend (Litres), prioritized vehicle fuel-level bars, and a clean non-card fleet status table with CSV export.

## [v1.21.36] — 2026-12-14 *(Production & Staging)*
### Unify Root `/` and `/auth` Login Experience
- **Client Portal (`EsnClient-Portal/src/App.tsx`):** Updated root route `/` (`client.energysmartng.com`) to render the unified `AuthLayout` (**Fleet Intelligence OS** / **Fleet Intelligence OS Lite**) instead of the legacy `HomePage`, so both `client.energysmartng.com` and `client.energysmartng.com/auth` serve the exact same login screen.

## [v1.21.35] — 2026-12-14 *(Production & Staging)*
### Pure Odometer-Based Virtual Fuel Tracking
- **Backend (`jimi-sync.service.ts`):** Replaced multi-method virtual fuel deductions (MAF `airFlow`, stationary idling, congestion multiplier, and `trackerOil` delta) with deterministic **pure odometer-based deduction**: `consumedFuel = (distanceTraveledKm × baselineLPer100km) / 100` with an 80 km single-poll spike guard. Virtual fuel now reduces strictly when the vehicle moves, with zero stationary drift.

## [v1.21.34] — 2026-12-14 *(Production & Staging)*
### Prevent Virtual Fuel Over-Deduction on Wake-Up Polls
- **Backend (`jimi-sync.service.ts`):** Capped virtual fuel MAF and idling integration `elapsedHours` to the 10-minute sync window (`0.18h`) and bounded stationary MAF burn rates so vehicles waking from overnight parking never get charged phantom fuel burn.

## [v1.21.33] — 2026-12-14 *(Production & Staging)*
### 3-Level Card Load Authorization: Initiator MerchantLite Circle-Back, 2-Per-Stage Logins, Client Logo & Email Correspondence Download
- **Backend (`card-load.service.ts`, `card-load.controller.ts`):**
  - Circled approved schedules back to **Level 1 Initiators** (Primary & Backup) with the **MerchantLite Card Load Portal** link in both email and `/cards`; Level 3 Approvers receive a clean confirmation receipt without the MerchantLite link.
  - Enforced up to **2 active logins per approval stage** (Primary + Backup for Initiators, Reviewers, and Approvers — 6 total) so the alternate can step in if the primary is not on seat, with both receiving identical stage email notifications.
  - Embedded each client company's **logo & legal name** in all 3-level email notifications and returned company branding in `GET /api/v1/client/card-loads`.
  - Added `GET /api/v1/client/card-loads/:id/correspondence` to download a branded, print/PDF-ready HTML copy of the authorization email and full 3-level audit trail for filing and reference.
- **Client Portal (`CardLoadApprovalPanel.tsx`, `cardLoadApi.ts`):**
  - Displayed the client's company logo in the `/cards` Card Load header.
  - Updated **Manage 3-Level Logins** to display `X/2` capacity per stage (`Primary` / `Backup` badges, `6` total seats).
  - Routed the **Open MerchantLite Portal** execution link to **Initiators** (and HQ Admin) upon final approval, and added a 1-click **Email Copy** download button on every batch.

## [v1.21.32] — 2026-12-14 *(Production & Staging)*
### Accessible Fleet Intelligence OS Lite Login Preview on Production (Sign-In Gated)
- **Client Portal (`EsnClient-Portal/src/layouts/AuthLayout.tsx`):**
  - Enabled the **Fleet Intelligence OS Lite** tab on the Production login page so visitors can view the full Lite showcase and login screen.
  - Blocked sign-in into **Fleet Intelligence OS Lite** on Production (`Coming Soon — Sign-in Unavailable`, disabled inputs & guarded submit handler with a 1-click switch back to **Fleet Intelligence OS**), while keeping Lite login fully active on **Staging** for incremental development.

## [v1.21.31] — 2026-12-14 *(Production & Staging)*
### Render Styled Tables in AI Agents Briefings & Ask Your Fleet
- **Client Portal (`EsnClient-Portal/src/pages/AiAgentsPage.tsx`):** Added Markdown table rendering to `FormattedAiText` so AI responses containing pipe tables (`| Metric | Value |`) render as crisp, rounded, styled HTML tables.

## [v1.21.30] — 2026-12-14 *(Production & Staging)*
### Clean Rich Formatting for AI Agents Briefings & Ask Your Fleet
- **Client Portal (`EsnClient-Portal/src/pages/AiAgentsPage.tsx`):** Added rich formatting (`FormattedAiText`) so Daily Ops Briefings, Approval Queue summaries, and Ask Your Fleet responses render styled headings, bold emphasis, and clean bullet/numbered lists without raw markdown `#` or `*` characters.

## [v1.21.29] — 2026-12-14 *(Production & Staging)*
### Upgrade AI Agents Claude Model (`claude-sonnet-4-6`) & Auto-Enable BYOK on Key Save
- **Backend (`ai-claude.service.ts`):** Updated the default SMART tier model from retired `claude-sonnet-4-5` to `claude-sonnet-4-6` so Daily Ops Briefing, Ask Your Fleet, and AI Agents work without 404 model retirement errors.
- **Client Portal (`SettingsPage.tsx`):** Automatically enable Enterprise BYOK when a user saves a new Anthropic API key.

## [v1.21.28] — 2026-12-14 *(Production & Staging)*
### Move Unassigned Cards & Allocation Chart to Admin Portal + Remove Self-Signup from Login
- **Client Portal (`EsnClient-Portal/src/pages/CardsPage.tsx`, `EsnClient-Portal/src/layouts/AuthLayout.tsx`):**
  - Removed all unassigned-card UI, fetches, KPIs, tabs, modals, and chart slices from `/cards`.
  - Scoped `/cards` KPIs, portfolio metrics, CSV export, `CardLoadApprovalPanel`, and charts strictly to assigned fleet cards, replacing the Assigned vs. Unassigned pie chart with **Card Status Breakdown** (Active vs. Blocked / Inactive).
  - Removed the **Sign Up** tab and self-registration form from the FleetOS login screen; clients sign in exclusively with the account email provisioned by Energy Smart Nigeria during onboarding.
- **Admin Portal (`esnAdmin Portal/src/components/pages/CardManagementPage.tsx`):**
  - Added a **Card Allocation** overview panel with an interactive Donut Chart (Assigned vs. Unassigned counts & percentages) and one-click filter tabs (`All Cards`, `Assigned`, `Unassigned`, `Requested Cards`).
  - Added a direct **`Unassigned • Assign`** pill action on unassigned rows to open the card assignment modal immediately, plus plate-number and company-name search support.

## [v1.21.27] — 2026-12-14 *(Production & Staging)*
### Flexible Base Speed Limits (Onboarding, Settings & Trip Scheduling) & Post-Trip Driver Intelligence
- **Backend (`vehicle.entity.ts`, `client-onboarding.service.ts`, `jimi-sync.service.ts`, `fleet.service.ts`):**
  - Added company-level `speedLimitMode` (`UNIFORM` | `PER_VEHICLE`) and `baseSpeedLimit` plus per-vehicle `vehicle.speedLimit` during onboarding (with safe `ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS "speedLimit"` migration).
  - Updated live overspeeding detection in `jimi-sync.service.ts` to enforce `activeTrip.maxSpeed || vehicle.speedLimit || company.baseSpeedLimit` even on unscheduled trips.
  - Upgraded `getDriverIntelligence` to evaluate the last 30 days of completed **post-trip telemetry** for every driver assigned to a vehicle (comparing `trip.maxSpeed` against the vehicle/company base speed limit and aggregating real post-trip idling minutes) — eliminating the need to schedule every trip manually.
- **Client Portal (`TripManagementPage.tsx`, `SettingsPage.tsx`, `settingsApi.ts`):**
  - Added the **`Use Base Speed Limit`** checkbox (checked by default) to Trip Scheduling, auto-resolving the vehicle's assigned limit or company base limit from onboarding, and unlocking a custom speed limit input when unchecked.
  - Added **Fleet Speed Limit Policy** (`Uniform` vs `Per-Vehicle` + `Base Speed Limit km/h`) in **Settings → Company**.

## [v1.21.25] — 2026-12-14 *(Production & Staging)*
### 3-Level Card Load Authorization, Breakdown & Tow Truck Dispatch, shadcn/ui Refresh, Fleet Intelligence OS Login & Trip Report Fuel Markers
- **3-Level Card Load Authorization (`card-load.service.ts`, `card-load.controller.ts`, `CardLoadApprovalPanel.tsx`, `DashboardLayout.tsx`, `ProfilePage.tsx`):**
  - Distinct `CARD_LOAD_INITIATOR`, `CARD_LOAD_REVIEWER`, and `CARD_LOAD_APPROVER` logins manageable inline by HQ Admin (`Manage 3-Level Logins`), strict backend + UI stage isolation, auto-expanded on-site Schedule Viewer + Radix Dialog modal, and stage-by-stage email notifications routing the approved Onafriq execution link exclusively to the Initiator.
- **Vehicle Breakdown & Tow Truck Dispatch (`work-order.entity.ts`, `work-order.dto.ts`, `fleet.service.ts`, `maintenance-vendors.service.ts`, `ReportBreakdownModal.tsx`, `VehicleMaintenancePage.tsx`, `VendorJobCardPage.tsx`):**
  - Added `BREAKDOWN` work-order type with automatic live JimiIoT GPS coordinates, towing partner selection, 1-click WhatsApp magic-link tow dispatch, zero-login tow driver job card (`TOW_EN_ROUTE → TOW_ARRIVED → TOW_LOADED → TOW_DELIVERED`) with Google Maps navigation & Call Driver button, and automatic linked `CORRECTIVE` workshop repair handoff on delivery.
- **shadcn/ui Refresh & Fleet Intelligence OS Login (`AuthLayout.tsx`, `DashboardLayout.tsx`, `PageHeader.tsx`, `AppUpdateBanner.tsx`, `components/ui/*`):**
  - Installed shadcn/ui foundation (`clsx`, `tailwind-merge`, `cva`, `lucide-react`, Radix Dialog/Tabs/Slot), upgraded the portal to a grouped light shadcn sidebar, sticky frosted top bar, and clean pill-free **Fleet Intelligence OS** / **Fleet Intelligence OS Lite** split editorial login screen.
- **Trip Management Report Fuel Markers (`reports.service.ts`):**
  - Reconstructed trip odometers backwards from `vehicle.currentMileage` for `VL863` trips with null `startMileage`/`endMileage`, matched fuel purchase markers by timestamp & odometer, prepended standalone fuel-purchase marker rows for in-window refuels prior to subsequent trips, and formatted timestamps in `Africa/Lagos` (`WAT`).

## [v1.21.24] — 2026-12-13 *(Staging & Production)*
### 3-Level Card Load Authentication: Distinct Logins, Stage Isolation, On-Site Schedule Viewer & Stage Email Notifications
- **Backend (`card-load.service.ts`, `card-load.controller.ts`, `client-onboarding.service.ts`):**
  - Added 3 dedicated `accessRole` values (`CARD_LOAD_INITIATOR`, `CARD_LOAD_REVIEWER`, `CARD_LOAD_APPROVER`) plus HQ Admin team-login endpoints (`GET/POST/DELETE /api/v1/client/card-loads/team`) that create distinct logins and email credentials automatically.
  - Enforced strict role-based guards on every stage (`submitOneCard`/`submitBatchCsv` → Initiator, `reviewBatch` → Reviewer, `approveAndExecuteBatch` → Approver) and stage-isolated `getOverview()` so each person sees ONLY their own stage.
  - Added stage-by-stage HTML email notifications: Initiator submits → emails Reviewer(s) with deep link `/cards?batch=<id>`; Reviewer approves → emails Approver(s); Approver gives Final Approval → emails the **Initiator** (not the Approver) with the direct link to open the approved schedule and Onafriq Card Load Portal; rejections email the Initiator with the reason.
- **Client Portal (`CardLoadApprovalPanel.tsx`, `cardLoadApi.ts`, `DashboardLayout.tsx`, `ProfilePage.tsx`):**
  - Scoped sidebar & auto-routing for `CARD_LOAD_INITIATOR`, `CARD_LOAD_REVIEWER`, and `CARD_LOAD_APPROVER` logins straight to `/cards`, and updated `ProfilePage` to display the user's actual role badge.
  - Built strict stage-isolated UI: Initiator sees submission form + their own schedules + exclusive Approved Onafriq execution link; Reviewer sees only `PENDING_REVIEW` queue; Approver sees only `PENDING_APPROVAL` queue (no Onafriq link); HQ Admin gets an inline **Manage 3-Level Logins** panel.
  - Added an **On-Site Schedule Viewer** (auto-expanded searchable inline table + full-screen Schedule Modal + `?batch=<id>` email deep-link highlight) so Reviewers and Approvers can inspect every row and decide immediately without downloading CSV files.

## [v1.21.23] — 2026-12-10 *(Production & Staging)*
### Fix Newly Installed Device Odometer Leaking Into Weekly & Monthly Mileage
- **Backend (`fleet.service.ts`):**
  - Filtered `firstLogToday`, `firstLogWeek`, and `firstLogMonth` telemetry anchors to `mileage >= max(0.01, baseOdometer)` and capped telemetry deltas to `currentMileage - baseOdometer` when `baseOdometer > 0`, preventing a newly installed tracker's initial `0 → baseOdometer` jump from inflating Today's, Weekly, and Monthly Mileage cards on Vehicle Details.

## [v1.21.22] — 2026-12-10 *(Production & Staging)*
### Replace Estimated Range with Tank Volume, Odometer & Today's Spend
- **Client Portal (`FuelActivityPage.tsx`, `FuelStatusPage.tsx`):**
  - Removed `Est. Range` from the live vehicle fuel table and fuel status cards, replacing it with 3 factual telemetry & card columns: **Tank Volume** (`remainingFuel / tankCapacity L`), **Odometer** (`currentMileage km`), and **Today's Spend** (`₦` card spend today).

## [v1.21.21] — 2026-12-10 *(Production & Staging)*
### Per-Vehicle Jimi Mileage Trip Fallback (Fix Missing `VL863` / `FKJ 244 CC` Trip Playbacks)
- **Backend (`jimi-sync.service.ts`):**
  - Changed `syncTripReports` so Jimi's `getMileageReport` fallback runs **per missing vehicle** (in batches of 10 IMEIs, filtering sub-200 m yard shuffles) instead of only when the entire 25-vehicle account batch had zero standard ACC trips — fixing missing unscheduled trips for `VL863` trackers like `FKJ 244 CC` whenever other fleet vehicles moved in the same window.

## [v1.21.20] — 2026-12-10 *(Production & Staging)*
### Trip Management Playback Fixes (Timestamp Sync, Docked Controls & Responsive Layout)
- **Client Portal (`MapPlayback.tsx`, `TripManagementPage.tsx`):**
  - Fixed the 1-hour UTC/WAT timestamp discrepancy in Trip Playback (`formatTimeSafe`) by normalizing bare Jimi `YYYY-MM-DD HH:mm:ss` UTC strings with `'Z'` so timeline and overspeed timestamps match the trip header in local Nigeria time (`WAT`).
  - Docked the Mapbox playback controls into a clean top bar above the map canvas and consolidated the floating left speed/distance HUD so buttons never clip off-screen or collide with telemetry cards.
  - Made the Trip Playbacks split view responsive (`flex-col lg:flex-row`, fixed `320–360px` desktop sidebar) so `Journey History` no longer crushes on narrower viewports.

## [v1.21.19] — 2026-12-10 *(Production & Staging)*
### Complete 36 States + FCT Regional PMS & AGO Fuel Price Benchmarks (Dec 2026)
- **Backend (`regional-fuel-price.service.ts`):**
  - Expanded `DEFAULT_NIGERIA_BENCHMARKS` from 19 states to **all 36 Nigerian states + FCT Abuja + National Default** (`76` PMS & AGO rows) with December 2026 market-aligned petrol (`₦1,195–₦1,410/L`) and diesel (`₦1,660–₦1,970/L`) benchmarks across all 6 geopolitical zones, plus full state-capital/city aliases.
  - Upgraded `seedDefaultsIfEmpty()` to idempotently insert missing states and refresh `System Default` rows on boot while preserving any manually overridden Admin benchmarks.

## [v1.21.18] — 2026-12-10 *(Production & Staging)*
### Virtual Fuel Accuracy Upgrade (Breadcrumb GPS Distance, Verified Station Pump Pricing & Traffic-Aware Model)
- **Backend (`jimi-sync.service.ts`, `onafriq.service.ts`):**
  - Replaced straight-line GPS distance fallback with segment-by-segment summation along Jimi's 10-minute `trackPoints` breadcrumb polyline (filtering `<5 m` jitter and `>5 km` glitches) so odometer-less vehicles stay accurate on curved city roads and unaffected by 10-second `live-positions` updates.
  - Credited virtual fuel card top-ups using the nearest approved filling station's verified pump price (`fuel_stations` within `250 m` of the transaction GPS location) before falling back to the regional PMS price.
  - Replaced the flat `1.5 L/h` idling burn with tank-class idling rates (`0.8–3.0 L/h`), added a `+15%` stop-and-go congestion factor when crawling below `20 km/h`, and persisted `trackerOil` delta comparison against the DB value instead of in-memory state.

## [v1.21.17] — 2026-12-10 *(Production & Staging)*
### Today's Usage Accuracy (WAT Midnight, L/100KM Unit Guard & Tank-Class Baseline)
- **Backend (`fleet.service.ts`):**
  - Anchored `todayStart` to Nigeria (`WAT`, `UTC+1`) midnight so Today's Usage resets at `00:00` Lagos time instead of `01:00 WAT`.
  - Scoped `todayFuelUsedMap` locally per request (removing the shared `_cachedTodayFuelMap` instance field), prioritized `fuelBaseline` (`L/100km`) and guarded `currentFuelConsumption` strictly to `method === 'L/100KM'`, added tank-class fallback (`≥200 L` → `30`, `≥90 L` → `20`, `70–89 L` → `15.5`, `55–69 L` → `12`, `<55 L` → `10 L/100km`), and removed the stale `card.metadata.litres` fallback.

## [v1.21.16] — 2026-12-10 *(Production & Staging)*
### Auto-Learning Burn Rate (`fuelBaseline`), Fix Parked Fake `L/h`, & Realistic Tank-Class Est. Range
- **Backend (`jimi-sync.service.ts`):**
  - Added automatic `fuelBaseline` (`L/100km`) learning from two sources: gentle long-term EMA (`0.15/0.85`) on valid moving `L/100KM` hardware tank-sensor telemetry, plus a nightly refuel-to-refuel learning job (`learnFuelBaselinesFromPurchases`) that derives real-world `L/100km` from fuel card purchases divided by actual odometer distance covered between fill-ups.
- **Client Portal (`fuelStatusSlice.ts`, `fuelConsumptionTracker.ts`, `FuelActivityPage.tsx`, `FuelStatusPage.tsx`):**
  - Removed the fabricated static `L/h` burn-rate fallback when ignition is OFF — parked vehicles now accurately display **`Engine Off`**.
  - Added tank-class fallback baselines (`≥90 L` → `20 L/100km`, `70–89 L` → `15.5 L/100km`, `55–69 L` → `12 L/100km`, `<55 L` → `10 L/100km`) in `estimateFuelRangeKm()` so unconfigured SUVs/trucks never report unrealistic sedan ranges.

## [v1.21.15] — 2026-12-10 *(Production & Staging)*
### Smoothed Burn Rate with Minimum-Distance & Rolling-Window Filtering
- **Backend (`fuel-consumption.service.ts`, `jimi-sync.service.ts`):**
  - Added a `1.0 km` minimum-distance filter for moving `L/100KM` burn rate and a `5-minute` minimum-duration filter for idling `L/Hour` burn rate, holding the prior steady value on short traffic intervals instead of spiking.
  - Added Exponential Moving Average smoothing (`alpha = 0.35`) and realistic physical clamping (`[3, 50] L/100KM` moving, `[0.3, 6] L/Hour` idling) for normal readings while preserving raw unsmoothed fuel-theft anomaly detection.
  - Updated `JimiSyncService` to look back up to 6 recent telemetry logs (~60 min, stopping before any refuel jump) to find a clean `>= 1.0 km` moving anchor or `>= 5 min` idling anchor.

## [v1.21.14] — 2026-12-10 *(Production & Staging)*
### Vehicle-Specific Est. Range Using Fuel Baseline (`L/100km`)
- **Client Portal (`fuelConsumptionTracker.ts`, `FuelActivityPage.tsx`, `FuelStatusPage.tsx`):**
  - Replaced the flat `10 km/L` (`remainingFuel * 10`) estimated range formula with `estimateFuelRangeKm()`, calculating `(remainingFuel / fuelBaseline) * 100` using each vehicle's configured `fuelBaseline` (`L/100km`), falling back to live `L/100KM` consumption or the `12 L/100km` fleet default when no baseline is configured.

## [v1.21.13] — 2026-12-09 *(Production & Staging)*
### Exact Mapbox Vehicle Marker Pin Placement (Fix Vertical Lagoon/Ocean Drift)
- **Client Portal (`CommandCenterMapbox.tsx`, `MapPlayback.tsx`, `CommandCenterPage.tsx`):**
  - Removed the inline `position: relative` override on `.mapboxgl-marker` root DOM elements (`.cc-mb-vehicle` and `.esn-car-wrap`), which previously caused Mapbox markers inside `.mapboxgl-marker-container` to stack vertically in normal document flow (+66 px downward per vehicle) and push later vehicles south into Lagos Lagoon and the Atlantic Ocean.
  - Anchored the `44x44` vehicle icon stage cleanly on `(lat, lng)` with floating plate/speed pills anchored independently via `position: absolute`, and tightened co-located depot spider separation from `0.0032°` (~355 m) to `0.00045°` (~50 m).

## [v1.21.12] — 2026-12-09 *(Production & Staging)*
### Real-Time 10-Second Command Center Vehicle Movement & Road Heading
- **Backend (`fleet.service.ts`, `fleet.controller.ts`):**
  - Added `GET /api/v1/client/vehicles/live-positions` backed by a lightweight, 9-second cached, singleflight-coalesced batched `jimi.device.location.get` call (with automatic `1006` rate-limit backoff) returning live coordinates, speed, true GPS `heading` (`direction`), ignition status, online state, and heartbeat timestamps without waiting on the heavy 10-minute `JimiSyncService` sweep, while softly persisting moved coordinates in Postgres.
- **Client Portal (`vehicleService.ts`, `CommandCenterPage.tsx`, `CommandCenterMapbox.tsx`):**
  - Polled `getLiveVehiclePositions()` every **10 seconds** (while active/visible, with immediate visibility-return refresh) and overlaid live telemetry onto the Command Center map & table.
  - Oriented vehicle icons directly from real GPS hardware `heading` on load and smoothly glided markers across `2800ms` cubic easing between updates.

## [v1.21.11] — 2026-12-09 *(Production & Staging)*
### Uber-Style Mapbox GL JS Live Fleet Monitoring, Road-Snapped Playback & Google Places Station Fallback
- **Backend (`station-refuel-detector.service.ts`):**
  - Added environment-configured **Google Places API (New)** (`GOOGLE_MAPS_API_KEY` -> `places:searchNearby`, `gas_station`) as step 4b inside `findOrDiscoverStationAt` (firing only when local `fuel_stations`, ArcGIS, and OSM Photon miss an outlet).
- **Client Portal (`package.json`, `mapTiles.ts`, `mapboxUtils.ts`, `CommandCenterMapbox.tsx`, `CommandCenterPage.tsx`, `MapPlayback.tsx`):**
  - Replaced Leaflet raster maps in **Command Center** and **Vehicle Trip Playback** with WebGL **Mapbox GL JS** (`navigation-night-v1`, `navigation-day-v1`, `satellite-streets-v12`) supporting smooth 3D camera perspective (`3D`/`2D` tilt toggle) and extruded 3D buildings (`fill-extrusion`).
  - Added smooth heading-aware vehicle glide animation between live 30-second telemetry polls on Command Center, interactive WebGL GeoJSON geofence overlays, and Mapbox **Map Matching API** road-snapping (`Road Snap` toggle) + smooth 60fps follow-cam playback in `MapPlayback`.

## [v1.21.10] — 2026-12-09 *(Production & Staging)*
### Approved Filling Stations Directory & Client Portal Release
- **Backend (`regional-fuel-price.service.ts`, `regional-fuel-price.controller.ts`, `station-refuel-detector.service.ts`):**
  - Marked filling stations linked to `APPROVED` Price Verification observations or `Admin Verified` / `Admin Directory` sources as `isApproved: true`, filtered `GET /api/v1/client/fuel-prices/stations` to strictly return `approvedOnly: true` stations (including states/brands scoped only to approved outlets), invalidated `stationCache` on station mutations and observation approvals, and cleared unverified AGO seed pricing on `Nepal Energies (Alcon Road, Woji)`.
- **Admin Portal (`api.ts`, `RegionalFuelPricesPage.tsx`):**
  - Added the **Filling Stations** directory tab (defaulting to **Approved Only** alongside **All Discovered**) displaying verified stations (`Nepal Energies (Alcon Road, Woji)` and `TotalEnergies (Toyin Street, Ikeja)`), with Add, Edit, Approve, and Delete controls.
- **Client Portal (`DashboardLayout.tsx`, `FuelStationsPage.tsx`, `StationBrandLogo.tsx`):**
  - Released the **Filling Stations** (`/fuel-stations`) sidebar navigation page revealing only Admin-approved filling stations and verified pump prices, and added the `Nepal Energies` brand badge.

## [v1.21.9] — 2026-12-09 *(Production & Staging)*
### Exact Filling Station Resolution & Station Name Editing (`Nepal Energies`)
- **Backend (`station-refuel-detector.service.ts`, `regional-fuel-price.service.ts`, `regional-fuel-price.controller.ts`):**
  - Replaced generic `"Station at ..."` / `"Unlisted Station"` fallbacks with a multi-source exact station resolver: local `fuel_stations` directory (`200 m`), fixed ArcGIS `Gas Station` POI lookup (`220 m`), OpenStreetMap Photon `amenity=fuel` fallback (`220 m`), and verified downstream-fuel POS brand extraction corroborated by JimiIoT GPS coordinates (rejecting payment aggregators and non-fuel merchants).
  - Added `Nepal Energies` brand + seeded `Nepal Energies (Alcon Road, Woji)` (`4.810684, 7.059325`), and updated `POST /api/v1/admin/fuel-prices/observations/:id/approve` to accept optional `stationName` overrides (saving unmapped stations directly into `fuel_stations`).
- **Admin Portal (`api.ts`, `RegionalFuelPricesPage.tsx`):**
  - Added inline editable **Filling Station** name input on pending Price Verification rows so Admins can confirm or rename any station before approval.

## [v1.21.8] — 2026-12-09 *(Production & Staging)*
### Restrict Price Verification to Fuel-Calibrated & Hardware-Sensed Devices
- **Backend (`station-refuel-detector.service.ts`):**
  - Updated `sweepRecentCardRefuels` so tracked devices enter **Admin Price Verification** on fuel card spend only after fuel calibration (`useVirtualFuelTracking = true`, i.e., base fuel level keyed — currently `FKJ 244 CC`) or when a hardware-float vehicle (`!useVirtualFuelTracking`) measures an actual tank increase (`>= 5 L`). Excluded all uncalibrated GPS-only devices.

## [v1.21.7] — 2026-12-09 *(Production & Staging)*
### Admin Price Verification Queue for Virtual & Delayed Card Refuels (`FKJ 244 CC`)
- **Backend (`station-refuel-detector.service.ts`, `regional-fuel-price.controller.ts`):**
  - Updated `StationRefuelDetectorService` (`sweepRecentCardRefuels` & `recordVerifiedStationRefuel`) to align card purchases by actual Onafriq WAT transaction timestamp (`transactionDate + transactionTime`) rather than deferred `createdAt` sync time, and removed the hard exclusion on `useVirtualFuelTracking = true` vehicles so tracked virtual vehicles (`FKJ 244 CC`) also enter Admin Price Verification.
  - Added JimiIoT historical track lookup (`getTrackList` at exact purchase time) + ArcGIS Gas Station POI auto-discovery (replacing banned `overpass-api.de`) and GPS reverse-geocode station naming so Admin Price Verification identifies the true filling station (e.g. `TotalEnergies (Toyin Street, Ikeja)`) rather than POS aggregator merchant strings. Plus `POST /api/v1/admin/fuel-prices/observations/sweep` and optional `pricePerLitre` override on `POST /observations/:id/approve`.
- **Admin Portal (`api.ts`, `RegionalFuelPricesPage.tsx`):**
  - Added inline pump price (`₦/L`) editing on pending Price Verification rows with live litre/variance preview and `Scan & Refresh Queue` button.

## [v1.21.6] — 2026-12-08 *(Production & Staging)*
### Clean Sweep for Uncalibrated Vehicles & Post-Top-Up Fuel Reduction Alignment (`FKJ 244 CC`)
- **Backend (`fleet.service.ts`, `jimi-sync.service.ts`, `onafriq.service.ts`, `onafriq-sync.service.ts`):**
  - Stopped `resolveDerivedFuel`, `JimiSyncService`, and `applyFuelUpdateOnSpend` from auto-synthesizing or enabling fake `useVirtualFuelTracking` / percentages on uncalibrated vehicles; vehicles without physical tank telemetry or explicit calibration now return `fuelLevel: null`, `remainingFuel: null`, `remainingFuelPercentage: null`, `isVirtualFuelTracking: false`.
  - Updated `applyFuelUpdateOnSpend` to timestamp `Card Sync Top-Up` / `Card Webhook Top-Up` events at the actual Onafriq transaction time (`watDateTime.utcDate`) and align subsequent virtual telemetry logs when a sync arrives after post-top-up driving so fuel reduction over distance is accurately reflected on the tank and chart.
- **Client Portal (`VehicleDetailsPage.tsx`, `VehiclesPage.tsx`, `DashboardPage.tsx`, `FuelStatusPage.tsx`, `FuelActivityPage.tsx`):**
  - Displays a clean `Not Calibrated` state instead of `0%`, `0.00 L`, or `critical fuel` alerts for uncalibrated vehicles, and hides uncalibrated fuel gauges/charts on vehicle details.
- **Database Clean Sweep:** Cleared synthetic fuel levels, virtual tracking flags, and test/synthetic calibration or top-up fuel logs across all uncalibrated vehicles, preserving only `EKY 48 DN` (hardware OBD fuel) and `FKJ 244 CC` (calibrated virtual tracking), and aligned `FKJ 244 CC`'s Dec 8 11:04:58 WAT top-up & post-top-up driving consumption (`9.06 km` drop from `20.4% / 14.28 L` to `18.5% / 12.95 L`).

## [v1.21.5] — 2026-12-08 *(Production & Staging)*
### Preserve Hardware OBD Fuel Tracking When Ignition Is Off (`EKY 48 DN`)
- **Backend (`jimi-sync.service.ts`, `onafriq.service.ts`):**
  - Prevented parked / ignition-off polls (where OBD temporarily returns `remainingFuelPercentage: null`) from flipping hardware-tracked vehicles permanently into `useVirtualFuelTracking = true`.
  - Auto-restores `useVirtualFuelTracking = false` whenever a real non-zero hardware tank reading arrives from Jimi OBD/detail (`remainingFuel`, `remainingFuelPercentage`, `oilPercent`, `fuelLevel`), and prevents card-spend top-ups from locking tracked hardware vehicles into virtual mode when fueling with the engine off.

## [v1.21.4] — 2026-12-08 *(Production & Staging)*
### Restore Original Purple/Blue Fuel Monitoring Chart Design & Top-Up Distance/Odometer Tracking
- **Backend (`vehicle-playback-response.dto.ts`, `fleet.service.ts`):** Added `mileage` (`km`) onto each `getPlaybackData` point from `telemetry_logs`.
- **Client Portal (`FleetFuelChart.tsx`, `VehicleDetailsPage.tsx`, `vehicleService.ts`):**
  - Restored the original `ComposedChart` fuel monitoring design (blue `#3B82F6` fuel line, light-green `#D1FAE5` moving bands, light-gray `#F3F4F6` stationary bands, purple `#A855F7` refuel/top-up markers, red `#EF4444` suspected-theft diamonds) alongside `fuelOnly=true` accuracy, WAT timestamps, `Fuel (%)` / `Volume (L)` toggle, and `Virtual Tracking` badge.
  - Added odometer readings and distance covered between fuel top-ups (`Range Odometer`, `Since Last Top-Up`, `Top-Up #k -> #k+1: distance km (odoStart -> odoEnd)` summary chips + hover tooltip readouts).

## [v1.21.3] — 2026-12-08 *(Production & Staging)*
### Fuel Monitoring Graph Accuracy (`fuelOnly` Telemetry Series)
- **Backend (`FleetController`, `FleetService`):** Added `fuelOnly=true` query support on `GET /client/vehicles/:id/playback`, returning only `telemetry_logs` points that carry actual `fuelLevel`/`remainingFuel` readings with exact UTC `'Z'` ISO timestamps while skipping raw `jimiPoints` (`getTrackList`) and fuel-less `rawPayload.trackPoints`.
- **Client Portal (`vehicleService.ts`, `FleetFuelChart.tsx`):** Updated `FleetFuelChart` to request `fuelOnly=true` and drop any fuel-less GPS points instead of substituting `currentFuelLevel`, eliminating fake spikes, false refuel/theft markers, and the 1-hour WAT timezone offset.

## [v1.21.2] — 2026-12-08 *(Production & Staging)*
### Fuel Card Top-Up Sync, Timestamp, Pricing & Chart Fixes
- **Card Transaction Sync Speed & Ordering (`OnafriqSyncService`):**
  - Sorted `syncAllCards()` to prioritize vehicle-linked cards with the oldest `lastSyncAt` first (`vehicleId IS NOT NULL` + `lastSyncAt ASC NULLS FIRST`) and reduced inter-card spacing to `10.5s` so restarts no longer reset to card #1 and active cards aren't starved for hours.
  - Skipped redundant Jimi GPS/OBD API lookups, vehicle saves, and fraud verification for already-synced `CARD_SPEND` transactions (`if (!existingTx)`), dramatically speeding up full-fleet syncs.
- **Card Top-Up Telemetry Timestamp & Regional Fuel Price (`OnafriqService`):**
  - Fixed `applyFuelUpdateOnSpend()` omitting `timestamp` on `TelemetryLog` creation (`timestamp: new Date()`), ensuring `Card Sync Top-Up` and `Card Webhook Top-Up` events appear immediately in `getPlaybackData` and `FleetFuelChart`.
  - Replaced hardcoded `1350` NGN/L with `resolveFuelUnitPrice(vehicle.region)` querying `regional_fuel_prices` (`PMS`, 5-minute cache, fallback `1350`).
- **Fuel Level Playback & UI Consistency (`FleetService`, `FleetFuelChart`, `VehicleDetailsPage`):**
  - Unified fuel derivation via `resolveDerivedFuel()`, included `isRefuelEvent` logs in `getPlaybackData` even when coordinates are missing, displayed virtual-tracked/card-fueled vehicles on `VehicleDetailsPage`, and fixed `FleetFuelChart` converting `remainingFuel` (L) to `%` when `fuelLevel` is null.

## [v1.21.1] — 2026-12-08 *(Production & Staging)*
### Production Client API Base URL & Dashboard Filter Safety Fix
- **Infrastructure (`/opt/apps/docker-compose.yml`):** Added `build.args.VITE_API_BASE_URL=https://api.energysmartng.com/api/v1` to the Production `client` service so Docker builds inject the production API URL into Vite instead of leaving `import.meta.env.VITE_API_BASE_URL` undefined (`.env` is excluded by `.dockerignore`).
- **Client Portal (`api.ts`, `DashboardPage.tsx`, `DriverIntelligencePage.tsx`):**
  - Added hostname-aware `resolvedBaseUrl` fallback in `src/services/api.ts` (`staging-*` → `https://staging-api.energysmartng.com/api/v1`, `*.energysmartng.com` → `https://api.energysmartng.com/api/v1`).
  - Fixed unsafe `intelligenceData?.drivers.filter(...)` calls in `DashboardPage.tsx` and `DriverIntelligencePage.tsx` (`?.drivers?.filter`) so non-array or uninitialized payloads cannot crash React rendering on `/dashboard`.

## [v1.21.0] — 2026-12-08 *(Production & Staging)*
### Fuel Level Tracking Enhancements & 11 In-House AI Agents Merge
- **Backend (`ai-agents/*`, `fleet.service.ts`, `jimi-sync.service.ts`, `vehicle.dto.ts`, `telemetry-log.entity.ts`, `onafriq.service.ts`, `onafriq-sync.service.ts`, `fuel-fraud.service.ts`, `company.entity.ts`, `app.module.ts`):**
  - Integrated the `AiAgentsModule` (`AiSchemaService`, `AiBillingService`, `AiClaudeService`, `AiAgentsService`, `AiAgentsController`, `AiAdminController`) with 6 `$0` rule-based agents + Claude Haiku/Sonnet agents + *"Ask Your Fleet"*, AI credits/BYOK (`AES-256-GCM`) billing, and `FuelFraudService` theft explanation hook.
  - Added `@Index(['vehicleId', 'timestamp'])` on `telemetry_logs`, `baseFuelLevel` (`0–100%`) calibration on create/update with `Manual Calibration` telemetry logging, 3-tier virtual fuel deduction (`trackerOil` delta → MAF stoichiometric physics → odometer/GPS distance + `1.5 L/h` idle burn) preserving `0%` tanks, real hardware refuel detection, and deduplicated virtual fuel card spend top-ups (`applyFuelUpdateOnSpend`) while preserving all WAT transaction timezone, security, camera, maintenance vendor, fraud center, and integrations features.
- **Client Portal (`AiAgentsPage.tsx`, `aiAgentsService.ts`, `FleetFuelChart.tsx`, `VehiclesPage.tsx`, `VehicleDetailsPage.tsx`, `SettingsPage.tsx`, `DashboardLayout.tsx`, `App.tsx`, `vehicleService.ts`):**
  - Added `/ai-agents` page, sidebar entry, and Settings → **AI Agents (Enterprise BYOK)** tab alongside all existing RBAC, Vendor Portal, Fraud Center, Security, Compliance, and Integrations views.
  - Added `baseFuelLevel` calibration presets (`1/4`, `1/2`, `3/4`, `Full`) on Vehicles create/edit modals and upgraded `FleetFuelChart` with `Fuel (%)` / `Volume (L)` toggle and `Virtual Tracking` indicator.

---

## [v1.20.2] — 2026-12-07 *(Production & Staging)*
### Onafriq Transaction Timestamp Timezone & 24-Hour Fix
- **Backend (`onafriq-time.util.ts`, `onafriq-sync.service.ts`, `onafriq.service.ts`, `fuel-fraud.service.ts`, `reports.service.ts`):**
  - Added shared `convertOnafriqToWat` and `parseWatTimestamp` utilities: prefers Onafriq's 24-hour `transactionTimeHH24` over the ambiguous 12-hour `transactionTime` and converts Onafriq's fixed `UTC-5` timestamps to Nigeria `WAT` (`UTC+1`, `+6h` with midnight/month/year rollover).
  - Preserved `transactionTimeHH24` across webhook mapping (`onafriq.service.ts`) and fixed cron balance sorting (`onafriq-sync.service.ts`).
  - Updated `FuelFraudService.parseTxTimestamp` and `ReportsService` fuel purchase matching to interpret stored `WAT` dates/times with explicit `+01:00` offset against UTC telemetry/trips.

---

## [v1.20.1] — 2026-12-07 *(Production & Staging)*
### Card Action Terminology Update ("Block Card")
- **Client Portal (`GeofencesSecurityPage.tsx`, `FraudCenterPage.tsx`):** Updated card lock/freeze wording to **`Block Card` / `Unblock Card`** (`Card Blocked`, `Auto-block linked fuel card on breach`, confirmation prompts, and policy description).

---

## [v1.20.0] — 2026-12-05 *(Production & Staging)*
### Multi-Mode Remote Engine Shutdown & Matched Restore
- **Backend (`jimi.client.ts`, `vehicle.entity.ts`, `fleet.service.ts`, `fleet.controller.ts`, `security.controller.ts`, `security.service.ts`):**
  - Added support for 4 Jimi `VL863` relay control modes (`SAFE_STOP` → `RELAY,1#`, `ACC_OFF` → `RELAY2,1#`, `PROGRESSIVE` → `RELAY3,ON,10,5#`, `IMMEDIATE` → `PRELAY,1#`) via Tracksolid Pro built-in IDs `113`/`114` and custom command `99`.
  - Persisted `vehicles.immobilizationMode` (via safe `ADD COLUMN IF NOT EXISTS`) so every **Restore** automatically dispatches the matching restore instruction (`RELAY,0#`, `RELAY2,0#`, or `RELAY3,OFF#`).
  - Added post-restore guidance (`Cycle the ignition OFF → ON before starting`) to restore responses.
- **Client Portal (`VehicleDetailsPage.tsx`, `GeofencesSecurityPage.tsx`, `vehicleService.ts`, `securityApi.ts`):**
  - Added clean shutdown method selector inside shutdown confirmation modals and ignition `OFF → ON` reminder inside restore confirmations.

---

## [v1.19.3] — 2026-12-05 *(Production & Staging)*
### Minimal Engine Shutdown Confirmation Copy
- **Client Portal (`VehicleDetailsPage.tsx`, `GeofencesSecurityPage.tsx`) & Backend (`fleet.service.ts`):** Removed technical `RELAY,1#` / speed / GPS lock details from shutdown confirmation modals and user-facing success banners, keeping a clean `"Are you sure you want to shut down {plateNumber}?"` prompt.

---

## [v1.19.2] — 2026-12-04 *(Production & Staging)*
### Explicit Plate-Level Shutdown Confirmation Prompt
- **Client Portal (`VehicleDetailsPage.tsx`, `GeofencesSecurityPage.tsx`):** Updated remote engine control confirmation modals to explicitly ask `"Are you sure you want to shut down {plateNumber}?"` and `"Are you sure you want to restore power to {plateNumber}?"`, with matching red/emerald action button styling on Geofences & Security.

---

## [v1.19.1] — 2026-12-04 *(Production & Staging)*
### Remote Engine Shutdown Reliability & OBD-II Relay Guard
- **Backend (`vehicle.entity.ts`, `fleet.service.ts`, `fleet.controller.ts`, `security.service.ts`):**
  - Mapped `vehicles.isImmobilized` (with safe additive `ADD COLUMN IF NOT EXISTS` on startup) and persisted immobilized state after every successful `RELAY,1#` / `RELAY,0#` command.
  - Added hardware relay compatibility guard (`FleetService.isRelaySupported`) blocking remote cut-off on OBD-II plug-in / non-relay models (`VG502`, `VL502`, `VL502_E`, `JC181`, `PB705`, `PB708`) with a clear error message.
  - Logged Vehicle Details engine cut-off/restore commands to `security_audit_logs` and exposed `isImmobilized` + `relaySupported` on vehicle dashboard and security breach payloads.
- **Client Portal (`VehicleDetailsPage.tsx`, `GeofencesSecurityPage.tsx`, `vehicleService.ts`, `securityApi.ts`):**
  - Synced `isEngineShutDown` from persisted `vehicle.isImmobilized` across page refreshes and added an explicit **Engine Currently Immobilized / Relay Cut-Off Active** banner with **Restore Vehicle Power**.
  - Disabled remote shutdown controls with a clear hardware notice on OBD-II trackers (`VG502`, `VL502_E`) that have no physical relay wire.

---

## [v1.19.0] — 2026-12-03 *(Production & Staging)*
### User Provisioning & Lifecycle Audit Trail
- **Backend (`user-audit-log.entity.ts`, `user-audit.service.ts`, `users.service.ts`, `users.controller.ts`, `auth.service.ts`, `admin/auth.controller.ts`, `client/auth.controller.ts`, `companies.service.ts`, `client-onboarding.service.ts`):**
  - Added append-only `user_audit_logs` table and additive provisioning columns on `users` (`registrationSource`, `createdByUserId`, `createdByEmail`, `registrationIp`, `registrationDevice`, `registrationLocation`, `lastLoginAt`, `lastLoginIp`) via safe `ADD COLUMN IF NOT EXISTS`.
  - Captures how each user was added (`ADMIN_PORTAL`, `CORPORATE_ONBOARDING`, `COMPANY_SIGNUP`, `SELF_REGISTRATION`, `SYSTEM_PROCESS`), who added them, registration timestamp, real client IP, parsed device/OS, and async cached city/country geolocation.
  - Added `GET /api/v1/admin/users/audit-trail` and `GET /api/v1/admin/users/:id/audit-trail`.
- **Admin Portal (`UserAuditTrailPage.tsx`, `Sidebar.tsx`, `Dashboard.tsx`, `api.ts`):** Added **System → User Audit Trail** with User Registration Origins, Full Event Timeline, search/process/action filters, and 1-click CSV export.

---

## [v1.18.4] — 2026-12-02 *(Production & Staging)*
### Approved-Only Auto-Learn from Fleet
- **Backend (`regional-fuel-price.service.ts`):** Updated `recalculateFromFleetRefuels()` (used by both the 3:00 AM cron and the **Auto-Learn from Fleet** button) to learn strictly from **Admin-Approved** `station_price_observations` (separating `PMS`/`AGO`/`DPK`) plus verified manual `fuel_logs`, preventing unverified or rejected swipes from ever altering regional benchmarks.

---

## [v1.18.3] — 2026-12-02 *(Production & Staging)*
### Reports Center: Fix Preview & Enable PDF, Excel & CSV Downloads
- **Backend (`reports.controller.ts`, `reports.service.ts`):** Added `/api/v1/client/reports/templates` alias so template loading never 404s, and scoped `downloadReport` to `companyId` (in addition to `userId`) so all team members can preview and download company reports.
- **Client Portal (`reportExporter.ts`, `ReportsPage.tsx`, `ReportPreviewModal.tsx`, `releaseNotes.ts`):** Added full client-side PDF (`html2pdf.js`), Excel (`.xls`), and UTF-8 CSV exporters; wired `handleDownload` to honor the chosen format (`PDF` / `Excel` / `CSV`); added 1-click **PDF**, **Excel**, and **CSV** buttons to the Report Preview modal; bumped "What's new on FleetOS" release notes to `v1.18.3`.

---

## [v1.18.2] — 2026-12-02 *(Production & Staging)*
### Admin Price Verification Queue & Station Purchase Alerts
- **Backend (`station-price-observation.entity.ts`, `station-refuel-detector.service.ts`, `regional-fuel-price.controller.ts`):** Queues every detected filling-station refuel (`amountPaid ÷ ΔL = ₦/L`) into `station_price_observations` as `PENDING` instead of blindly overwriting pump prices; added Admin endpoints `GET /api/v1/admin/fuel-prices/observations`, `POST .../approve` (publishes station pump price & optionally updates state benchmark), and `POST .../reject`.
- **Admin Portal (`RegionalFuelPricesPage.tsx`, `api.ts`):** Added a live **Admin Alert Banner** when new station purchases await verification (*"Vehicle XXXX bought XX L for ₦XX,XXX (₦X,XXX/L) at Station Y"*) and a dedicated **Price Verification** tab with 1-click **Approve**, **+ State**, and **Reject** controls.

---

## [v1.18.1] — 2026-12-02 *(Staging)*
### Station-Anchored Refuel Detection & Crowd-Sourced Live Pump Pricing
- **Backend (`station-refuel-detector.service.ts`, `fuel.module.ts`, `jimi-sync.service.ts`):** Detects filling-station stops (`≤ 5 km/h` within 120m of `fuel_stations` or auto-discovered via OpenStreetMap `amenity=fuel`), tracks pre-refuel tank level (`L_before`), detects physical fuel increases (`ΔL ≥ 5 L`), cross-matches with Onafriq `card_spend` (±45 mins), auto-updates live station `pmsPrice`/`agoPrice` when within ±18% of state benchmark, logs verified `FuelLog` entries, and runs a 20-minute backfill sweep for quick refuels between 10-minute Jimi polls.

---

## [v1.18.0] — 2026-12-02 *(Production & Staging)*
### FleetOS Unified Fuel Price Logic (1 → 3 → 4 Waterfall)
- **Backend (`regional-fuel-price.service.ts`, `regional-fuel-price.controller.ts`):** Added `resolveEffectiveFuelPrice()` implementing the 3-tier waterfall: **Tier 1** Verified Receipt / Station Pump Price → **Tier 3** ESN Regional Benchmark (by State / GPS + Fuel Type `PMS`/`AGO`/`DPK`, Admin-managed & auto-learned daily at 3 AM) → **Tier 4** ESN National Default fallback, plus `GET /api/v1/client/fuel-prices/effective`.
- **Backend (`fleet.service.ts`, `fuel.service.ts`, `fleet.module.ts`, `fuel.module.ts`):** Eliminated hardcoded `₦1,350/L` across fleet summary, driver cost/km, and fuel forecast SQL queries; exposed `activeFuelPrice`, `fuelPriceSource`, and `fuelPriceTier` on `getVehicleDashboard`.
- **Client Portal (`VehicleDetailsPage.tsx`, `TripManagementPage.tsx`):** Replaced hardcoded `1350` in Wallet Available Litres (now shows `Est. @ ₦X/L • <Source>`) and all Trip Management cost/savings calculations with the live effective fuel price.

---

## [v1.17.4] — 2026-12-01 *(Production & Staging)*
### Fix Regional Fuel Price Column Typo in Fraud Engine
- **Backend (`fuel-fraud.service.ts`):** Fixed `"pricePerLiter"` → `"pricePerLitre"` (and filtered `"fuelType" = 'PMS'`) in `getRegionalBenchmarkPrice()` so benchmark lookups match the `regional_fuel_prices` schema and stop throwing Postgres column mismatch errors.

---

## [v1.17.3] — 2026-11-30 *(Production & Staging)*
### Hide Filling Stations Menu Item
- **Client Portal (`DashboardLayout.tsx`):** Temporarily hid **Filling Stations** (`/fuel-stations`) from the sidebar navigation across all roles (page and route kept intact so it can be re-enabled anytime).

---

## [v1.17.2] — 2026-11-30 *(Production & Staging)*
### Remove Engine & System Telemetry UI Everywhere
- **Client Portal (`VehicleDetailsPage.tsx`, `VehicleDashboardModal.tsx`, `OdometerPage.tsx`):** Removed the **Engine & System Telemetry** card (Battery, RPM, Coolant, Airflow, Ignition, Runtime) from Vehicle Details, removed the OBD engine diagnostic tiles (Current RPM, Engine Temp, Battery, Intake Temp, Mass Air Flow, Throttle Position) from the Vehicle Maintenance Dashboard modal (retaining Fuel Level, Fuel Consumption, Odometer, and Device Service Life), and cleaned up commented-out RPM/Coolant markup from Odometer Tracking.

---

## [v1.17.0] — 2026-11-30 *(Production & Staging)*
### Production Promotion: Fraud Center (Simplified + Receipt Photo Upload) & Trip Logs
- **Fraud Center Un-Gated on Production (`DashboardLayout.tsx`, `App.tsx`, `Sidebar.tsx`, `Dashboard.tsx`):** Re-enabled **Fraud Center** (`/fraud-center`) and Admin **Fraud & KYB Center** on Production with the streamlined 4-tab layout, concise 16-scenario summaries, pill-free typography, receipt photo/PDF upload (`POST /api/v1/client/fraud/receipts/upload`), and sensorless-vehicle + Nigeria geocoding guards.
- **Trip Logs Promoted to Production (`TripManagementPage.tsx`):** Full Trip Logs ledger with Status filter, Date Range picker, Table/Cards view switcher, 1-click Playback, and CSV export.
- **Production DB Cleanup:** Cleared pre-fix bogus `PHANTOM_REFUEL` alerts with `distanceKm > 1200` caused by foreign geocodes prior to `v1.16.1`.

---

## [v1.16.1] — 2026-11-30 *(Production & Staging)*
### Fix False-Positive Phantom Refueling Alerts (Nigeria Geocoding Guard)
- **Backend (`geocoding.service.ts`, `fuel-fraud.service.ts`):** Scoped ArcGIS (`sourceCountry=NGA`, score ≥ 75) and Photon (`bbox=2.5,4.0,15.0,14.0`) station geocoding strictly to Nigeria's bounding box (`lat 4.0–14.2`, `lng 2.5–15.0`) and added a sanity guard (`<= 1,200 km`) on Phantom Refueling proximity checks so Nigerian station names like *Nepal Energies* can never geocode to foreign countries and fire bogus 5,000+ km theft alerts.

---

## [v1.16.0] — 2026-11-30 *(Staging)*
### Trip Management: Full Trip Logs Audit Ledger
- **Client Portal (`TripManagementPage.tsx`):** Upgraded **Completed Trips** into a full **Trip Logs** ledger displaying all trip statuses (`Completed`, `In Progress`, `Scheduled`, `Cancelled`), adding a **Status filter**, **Date Range picker** (`Today`, `Last 7 Days`, `Last 30 Days`, `Custom Range`), compact **Table / Cards** view switcher (with Date/Time, Vehicle & Driver, Route, Distance/Odometer, Fuel/Cost, Max Speed/Idling, and 1-click **Playback**), and **Export CSV**.

---

## [v1.15.3] — 2026-11-30 *(Staging)*
### Fraud Center: Receipt Photo Upload for Webhook Reconciliation
- **Backend (`fraud.controller.ts`):** Added `POST /api/v1/client/fraud/receipts/upload` supporting JPG, PNG, WebP, and PDF receipt uploads up to 5 MB stored under `/uploads/fraud-receipts/`.
- **Client Portal (`FraudGovernancePanels.tsx`, `fraudApi.ts`):** Added receipt photo/PDF picker with thumbnail preview inside **Receipt Forgery & Webhook Reconciliation** and a clickable **View Receipt Photo** link on every reconciled receipt record.

---

## [v1.15.0] — 2026-11-30 *(Staging)*
### Fraud Center Simplification & Sensorless-Vehicle Guard
- **Client Portal (`fraudPlaybook.ts`, `FraudCenterPage.tsx`):** Merged Side-Pumping & Drum/Jerrycan Filling into **Fuel vs. Spend Mismatch**, removed verbose **Detection Red Flags** and **Prevention Controls** text blocks across all 16 fraud scenarios, and replaced them with concise plain-English summaries and 1-line detection notes.
- **Backend (`fuel-fraud.service.ts`):** Added a fuel-sensor presence guard (`hasActiveFuelSensor`) so vehicles without tank sensors don't trigger false Zero Fuel Gain alerts, and extended the Jimi telemetry sync grace window from 3 to 10 minutes.

---

## [v1.14.7] — 2026-11-30 *(Production & Staging)*
### Dozzle Cloud Log-Level Noise Cleanup
- **Backend (`jimi-sync.service.ts`):** Downgraded empty-OBD batch polling logs from `WARN` to `DEBUG` (normal when vehicles are parked or using non-OBD trackers).
- **Backend (`fuel-fraud.service.ts`):** Changed recorded fuel theft domain alerts from `ERROR` to `LOG` so routine fraud detections are audited without triggering false Dozzle Cloud backend-error alerts.

---

## [v1.14.6] — 2026-11-29 *(Production & Staging)*
### Vendor Portal Browser Tab Title
- **Client / Vendor Portal (`index.html`, `VendorPortalPage.tsx`):** Automatically set the browser tab title to **ESN Vendor Portal** on `vendor.energysmartng.com`, `staging-vendor.energysmartng.com`, and `/vendor*` routes before first paint.

---

## [v1.14.5] — 2026-11-29 *(Production & Staging)*
### Vehicle Details: Fuel Consumption Breakdown Card Layout Fix
- **Client Portal (`VehicleDetailsPage.tsx`):** Fixed `Telemetry` badge overflow and awkward line-wrapping on the Daily / Weekly / Monthly Fuel Consumption Breakdown cards with concise labels (`Daily`, `Weekly`, `Monthly`), `overflow-hidden min-w-0`, and clean `whitespace-nowrap` footer rows.

---

## [v1.14.4] — 2026-11-29 *(Production & Staging)*
### What's New Modal Strictly Once Per User Per Release
- **Client Portal (`AppUpdateBanner.tsx`):** Removed the `sessionStorage` force-reopen flag on refresh, keyed seen state per user (`sub`/`email` from JWT) + browser, and recorded the seen release version immediately on display so once a user sees an update it will never pop up again until a newer release version is published.

---

## [v1.14.3] — 2026-11-29 *(Production & Staging)*
### Fraud Center Scoped to Staging Only
- **Client & Admin Portals (`DashboardLayout.tsx`, `App.tsx`, `Sidebar.tsx`, `Dashboard.tsx`):** Gated **Fraud Center** (`/fraud-center`) and Admin **Fraud & KYB Center** (`fraud-oversight`) to Staging (`staging-*`) and local dev only, keeping them hidden on Production until explicitly promoted.

---

## [v1.14.2] — 2026-11-29 *(Production & Staging)*
### FleetOS Orange Theme for "Refresh to update" Notification Banner
- **Client, Vendor & Admin Portals (`AppUpdateBanner.tsx`):** Restyled the bottom-left **Refresh to update** notification toast from dark green to the signature FleetOS white-and-orange theme (white surface, warm orange border, orange refresh icon badge, and orange **Refresh** CTA).

---

## [v1.14.1] — 2026-11-29 *(Production & Staging)*
### What's New Modal FleetOS Orange Theme & ESN Logo + Reverted Fuel Graph KM Strip
- **Client Portal (`AppUpdateBanner.tsx`, `releaseNotes.ts`):** Replaced the thunderbolt icon with the official **ESN logo** (`esn.jpeg`) and styled the **"What's new on FleetOS"** modal in the signature FleetOS orange-and-white theme.
- **Client Portal (`FleetFuelChart.tsx`):** Removed the **KM Driven Before Next Fuelling** strip and graph annotations from the Vehicle Details fuel chart.

---

## [v1.14.0] — 2026-11-29 *(Production & Staging)*
### WhatsApp-Style "What's New on FleetOS" Release Modal + Major Production Promotion (`v1.3.0` – `v1.13.1`)
- **Client Portal (`AppUpdateBanner.tsx`, `releaseNotes.ts`):** Added a centered WhatsApp Web–style **"What's new on FleetOS"** modal that automatically appears once after an update/refresh on authenticated client sessions, summarizing new features with clean icons and a **Continue** CTA (persisted per release version in `localStorage`).
- **Production Promotion (`api`, `client`, `vendor`, `cardadmin`):** Promoted `v1.3.0`, `v1.4.0`, `v1.5.0`, `v1.6.0`, `v1.7.0`, `v1.8.0`, `v1.8.2`, `v1.9.2`, `v1.10.0`, `v1.11.0`, `v1.12.0`, `v1.13.0`, `v1.13.1`, and `v1.14.0` to Production (`/opt/apps`).

---

## [v1.13.1] — 2026-11-28 *(Staging)*
### Vehicle Details: KM Driven Before Next Fuelling on Fuel Monitoring Graph
- **Client Portal (`FleetFuelChart.tsx`):**
  - Added GPS Haversine cumulative distance calculation across playback breadcrumbs so every detected refuel event on the **Vehicle Fuel Monitoring** graph displays a dashed purple `ReferenceLine` labeled with exact `km` driven before the next fill, plus rich tooltip details (`KM since last fill`, `KM before next fill`, and elapsed duration).
  - Added a **KM Driven Before Next Fuelling** summary strip and **Avg KM / fill** header badge inside the Vehicle Fuel Monitoring card (powered by backend `getFuelHistory` with sensor-refuel fallback) so distance covered per fuelling cycle is visible for both fuel-sensor and non-sensor vehicles.

---

## [v1.13.0] — 2026-11-28 *(Staging)*
### Fuel Monitoring: KM Driven Before Next Fuelling
- **Backend (`fuel.service.ts`, `fuel-log-history.dto.ts`):** Extended `GET /api/v1/client/fuel-logs/history` to compute `kmBeforeNextFill`, `hoursBeforeNextFill`, and `isOngoingPeriod` for each fuelling event by combining GPS trip distances strictly within `[fillTime, nextFillTime)` with odometer-delta fallbacks.
- **Client Portal (`FuelActivityPage.tsx`, `fuelService.ts`):** Added a **KM Before Next Fill** column to the Fuel Logs table displaying exact km driven during each fuelling cycle (`over Xd` / `Xh`) and live distance since the latest fill (`Since fill`).

---

## [v1.12.0] — 2026-11-28 *(Staging)*
### Client Visibility: Full Maintenance Vendor Activity Log, Items Changed & Cost Breakdown
- **Backend (`work-order.entity.ts`, `vendor-portal.service.ts`, `vendor-portal.controller.ts`):** Added auto-migrated `activityLog` JSONB column on `work_orders`, automatically recording every vendor lifecycle event (job accepted/declined, itemized quote submitted, inspection photos uploaded, repair started, ready for pickup, completed & invoiced) plus `POST /api/v1/vendor/jobs/:id/activity` for live mechanic progress/part-change updates.
- **Client Portal (`WorkOrderDetailsModal.tsx`):** Upgraded Work Order Details modal with Cost & Settlement summary cards, full **Items Changed & Cost Breakdown** table (Parts vs. Labor + Grand Total), **Workshop Inspection & Completion Photos** gallery, uploaded invoice link, and a complete chronological **Workshop Activity Timeline**.
- **Vendor Portal (`VendorPortalPage.tsx`):** Added **Log Repair Activity / Item Changed** form inside the job drawer so workshops can log real-time updates directly visible to the client.

---

## [v1.11.0] — 2026-11-28 *(Staging)*
### Trip Playback: Overspeeding Pointer Pins, Red Route Zones & Timeline Markers
- **Map Overlays (`MapPlayback.tsx`):** Upgraded overspeeding visualization with numbered red pointer pins (`#1 · 114 km/h`) pointing to the exact coordinate where each overspeed peaked, highlighted bold red route stretches over every overspeeding zone, and rich popups showing peak speed, excess over limit (`+km/h`), duration, and a **Jump Playback Here** button.
- **Interactive Navigation & Speed Limit Selector:** Added clickable **Overspeeding Spots** quick-jump pills above the playback bar, red tick markers directly on the timeline scrubber, and a live speed threshold selector (`>80`, `>90`, `>100`, `>110` km/h) that smoothly flies the map to any selected overspeeding spot.

---

## [v1.10.0] — 2026-11-28 *(Staging)*
### Vehicle Details: Weekly & Monthly Mileage + Daily/Weekly/Monthly Fuel Consumption
- **Backend (`fleet.service.ts`):** Extended `getVehicleDashboard` to compute `weeklyMileage` (rolling 7 days) and `monthlyMileage` (current calendar month) from trip records + live telemetry odometer deltas, plus `fuelConsumption` (`daily`, `weekly`, `monthly`) combining trip telemetry litres, vehicle baseline estimates (`L/100km`), and card fuel spend (`₦`).
- **Client Portal (`VehicleDetailsPage.tsx`):** Added **Weekly Mileage** and **Monthly Mileage** cards alongside **Today's Mileage**, plus a dedicated **Fuel Consumption Breakdown (Daily / Weekly / Monthly)** panel with telemetry/estimated badges and spend/efficiency metrics.

---

## [v1.9.2] — 2026-11-27 *(Staging)*
### Automated Fleet Manager Maintenance-Due SMS & Vendor New Work Order Alerts
- **Fleet Manager Maintenance-Due SMS (`maintenance-alerts.service.ts`):** Refined per-vehicle automated daily 8:00 AM WAT Termii SMS alert clearly naming the due/overdue vehicle plate, model, reason, and current odometer.
- **Vendor New Work Order SMS & Email (`maintenance-vendors.service.ts`, `fleet.service.ts`):** Automatically triggers a Termii SMS and Email to the assigned workshop whenever a new work order is created or dispatched, calling their attention to log in to the **Vendor Portal** to **Accept or Reject** the job.
- **Vendor Portal Accept/Reject Actions (`VendorPortalPage.tsx`):** Added a dedicated **Accept Job** button alongside **Reject Job** on incoming work orders.

---

## [v1.9.1] — 2026-11-27 *(Staging & Production)*
### FleetOS Update Notification Banner Across All Portals (Client, Vendor & Admin)
- **Admin Portal Update Banner (`esnAdmin Portal`):** Added `AppUpdateBanner.tsx` and build-time `version.json` generation (`vite.config.ts` + `no-store` in `nginx.conf`) on both Staging (`staging-admin.energysmartng.com`) and Production (`cardadmin.energysmartng.com`).
- **Promoted to Production Client & Vendor Portals:** Surgically promoted `AppUpdateBanner.tsx` and `version.json` to Production (`client.energysmartng.com` & `vendor.energysmartng.com`) with zero backend or Onafriq changes.

---

## [v1.9.0] — 2026-11-27 *(Staging)*
### Automatic FleetOS Update Notification Banner
- **Build-Time `version.json` Generation (`vite.config.ts`):** Every Vite build automatically embeds a unique `__APP_BUILD_ID__` and outputs `dist/version.json` (`{ buildId, builtAt }`) served with `Cache-Control: no-store`.
- **Live Update Prompt (`AppUpdateBanner.tsx`):** Mounted globally in `App.tsx` (covering both Client Portal and Vendor Portal). Polls `/version.json` every 60s, on tab return/focus, and on `vite:preloadError`; when a new build is deployed, displays a clean top banner prompting **"FleetOS has been updated — Please refresh your browser to apply the latest changes"** with **Refresh Now** (clears Cache Storage + reloads) and **Later** (15-min snooze).

---

## [v1.8.2] — 2026-11-26 *(Staging)*
### Inline Maintenance Wallet Top-Up (Removed Separate `/wallet` Page)
- **Inline Hybrid Top-Up Modal (`MaintenanceWalletTopUpModal.tsx`):** Moved Corporate Bank Transfer (zero fees + ESN collection bank card + Copy button + receipt upload), Paystack Instant Checkout, and **Funding Requests** history directly into **Vehicle Maintenance** (`VehicleMaintenancePage.tsx`).
- **Removed Separate `/wallet` Page:** Redirected `/wallet` → `/vehicle-maintenance` in `App.tsx` and updated Paystack `callback_url` in `wallet.service.ts` to return directly to `/vehicle-maintenance?paystack_ref=...`.

---

## [v1.8.1] — 2026-11-26 *(Staging)*
### Onafriq & Jimi Reliability Hardening (Dozzle Cloud Findings)
- **Onafriq Socket Hangup Retries (`onafriq.service.ts`):** Extended `withRetry()` across all 19 Onafriq API methods to automatically retry transient socket/network drops (`socket hang up`, `ECONNRESET`, `ETIMEDOUT`, `EPIPE`, `502/503/504`) up to 2 times with exponential backoff (`1s`, `2.5s`).
- **Onafriq Transaction History HTTP 400 Fix (`onafriq.service.ts`):** Populated default `StartDate` / `EndDate` (`DD-MMM-YYYY`, last 30 days) whenever omitted (fixing `getCardUsage` passing `{}`), and added a 6-hour negative cooldown cache for HTTP 400 invalid-account responses to stop repetitive error spam.
- **Jimi Webhook Unknown IMEI Fix (`jimi-sync.service.ts`):** Updated `handlePushAlarm()` to match vehicles by either primary tracker `imei` OR dashcam `cameraImei`, and throttled warnings for genuinely unregistered IMEIs to once every 6 hours.
- **Jimi Live-Stream Illegal Device Handling (`driver-camera.service.ts`):** Short-circuited `illegal device` / `not bound` errors before calling `getLivePageUrl`, added a 15-minute cooldown cache per unauthorized IMEI, and surfaced a clear Fleet Settings message.

---

## [v1.8.0] — 2026-11-26 *(Staging)*
### Hybrid Corporate Wallet Funding (Bank Transfer + Paystack Instant Checkout)
- **Replaced Broken Onafriq Top-Up Call:** Removed the unsupported `POST /payments/top-up` Onafriq call that was returning HTTP 404 on wallet top-up.
- **Hybrid Wallet Funding Engine (`EsnBackend`):**
  - Auto-migrated `wallet_funding_requests` table (`OnModuleInit`) with `GET /api/v1/client/wallet/funding-config`, `GET /api/v1/client/wallet/funding-requests`, `GET /api/v1/client/wallet/verify-paystack/:reference`, and `POST /api/v1/public/webhooks/paystack` (HMAC-SHA512 verified).
  - **Corporate Bank Transfer (₦0 Fees):** Clients view ESN's collection bank details, enter amount + transfer reference + optional receipt upload (PDF/PNG/JPG up to 5 MB), and submit a `PENDING` funding request.
  - **Instant Paystack Checkout:** Initializes `https://api.paystack.co/transaction/initialize` when `PAYSTACK_SECRET_KEY` is configured and atomically credits the wallet upon webhook or callback verification.
- **Client Portal Wallet UI (`EsnClient-Portal`):**
  - Upgraded `WalletPage.tsx` with Hybrid funding selector cards, ESN collection bank card with 1-click Copy, receipt upload, automatic `?paystack_ref=...` callback verification, and a live **Recent Funding Requests** status table.
- **Admin Portal Wallet Funding Approvals (`esnAdmin Portal`):**
  - Added **Wallet Funding Approvals** tab inside Billing & Invoices (`InvoicePage.tsx`) backed by `GET/POST /api/v1/admin/billing/funding-requests/:id/{approve,reject}` with receipt inspection and atomic 1-click **Approve & Credit** / **Reject**.

---

## [v1.7.0] — 2026-11-26 *(Staging)*
### ESN Managed Maintenance Wallet Escrow, Workshop Bank Details & Admin Payouts Queue
- **Automatic Corporate Wallet Escrow Debit:** Approving an `ESN_MANAGED` workshop quote atomically checks & debits the client's FleetOS Corporate Wallet, logs a `MNT-ESC-*` ledger transaction, calculates ESN's configurable service fee (default `5%`), and marks the job `ESCROW_FUNDED`.
- **Vendor Portal Settlement & Bank Account (`https://staging-vendor.energysmartng.com`):**
  - Added **Funded in ESN Escrow** & **Ready for Payout** KPI cards, **Workshop Settlement Bank Account** form (`PUT /api/v1/vendor/bank-details`), and net payout + ESN fee breakdown per invoice.
  - Upgraded to dedicated vendor subdomain auto-routing (`staging-vendor.energysmartng.com` / `vendor.energysmartng.com`) with a frosted glassmorphism split-screen login.
- **ESN Admin Maintenance Payouts Queue:**
  - Added **ESN Wallet Payouts Queue** inside Admin Portal → Maintenance Vendors (`GET /api/v1/admin/maintenance-vendors/payouts`) showing Gross, ESN Fee, Net Payout, Workshop Bank Details, and 1-click **Disburse & Mark Paid**.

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
