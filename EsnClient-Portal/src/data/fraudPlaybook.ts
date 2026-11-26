import type { FraudCategory } from '@/services/fraudApi';

export interface FraudPlaybookCase {
  id: number;
  fraudType: string;
  category: FraudCategory;
  categoryLabel: string;
  name: string;
  summary: string;
  automatedInFleetOS: 'ACTIVE' | 'PARTIAL' | 'PROCESS';
  redFlags: string[];
  prevention: {
    cardRules: string;
    pinPolicy: string;
    telematicsChecks: string;
  };
  auditChecklist: {
    logFields: string;
    passThreshold: string;
    redFlagTrigger: string;
    actionIfFlagged: string;
  };
}

export const FRAUD_PLAYBOOK_CASES: FraudPlaybookCase[] = [
  // ── 1. Internal & Driver Fraud ──────────────────────────────────────────────
  {
    id: 1,
    fraudType: 'SIDE_PUMPING',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Side-Pumping (Slip-Seating)',
    summary: "Fueling a personal vehicle, a friend's car, or a side-hustle vehicle using the company card.",
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Volume variance > 25%: expectedLiters (amount / regionalPrice) exceeds actual tank liters added by > 8L.',
      'Card debited >= ₦3,000 while vehicle fuel sensor shows 0% increase after 3+ minutes.',
      'Station dwell time mismatched to billed liters (too brief or unusually long).',
    ],
    prevention: {
      cardRules: 'Bind 1 card to 1 vehicle; cap per-fill spend at tankCapacity × regionalPrice × 1.05; max 1–2 swipes/day.',
      pinPolicy: 'Assign unique driver-specific PINs (never shared or written on card); rotate on reassignment.',
      telematicsChecks: 'Match GPS within 500m of station + fuel sensor volume delta + review JC181 dashcam clip.',
    },
    auditChecklist: {
      logFields: 'amount, regionalPrice, fuelDiff%, tankCapacity',
      passThreshold: 'actualLiters >= expectedLiters × 0.75',
      redFlagTrigger: 'Shortfall > 25% (> 8L) or fuelDiff <= 0%',
      actionIfFlagged: 'Inspect JC181 clip; interview driver; deduct/escalate',
    },
  },
  {
    id: 2,
    fraudType: 'DRUM_JERRYCAN',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Drum & Jerrycan Filling',
    summary: 'Pumping fuel into portable containers for personal use or illegal resale on the black market.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Expected liters billed exceeds vehicle tankCapacity × 1.05 in a single transaction.',
      'Starting fuel level + billed liters exceeds 100% tank capacity.',
      'Tank sensor rises partially then plateaus while dispenser keeps billing.',
    ],
    prevention: {
      cardRules: 'Enforce hard per-transaction Naira/liter cap tied to vehicle tankCapacity.',
      pinPolicy: 'Mandatory PIN entry at POS + driver acknowledgment policy.',
      telematicsChecks: 'Automated DRUM_JERRYCAN tank overflow rule in FleetOS Fraud Engine.',
    },
    auditChecklist: {
      logFields: 'expectedLiters, tankCapacity, initialFuel%',
      passThreshold: 'expectedLiters <= tankCapacity × 1.05',
      redFlagTrigger: 'Billed liters exceed tank capacity or headroom',
      actionIfFlagged: 'Freeze card; inspect station CCTV / dashcam',
    },
  },
  {
    id: 3,
    fraudType: 'SPLIT_TRANSACTION',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Split Transactions',
    summary: 'Filling the company truck partway and pumping remaining paid fuel into another vehicle or container.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      '2 consecutive card debits on the same vehicle/card within 30 minutes.',
      'Partial tank gain (+25%) against a full-tank Naira debit.',
      'Odd-amount first swipe followed minutes later by a round-number second swipe.',
    ],
    prevention: {
      cardRules: 'Enforce 60-minute cooldown between consecutive swipes unless manager overrides.',
      pinPolicy: 'Require fresh PIN on every swipe; notify fleet manager on 2nd swipe within 1 hour.',
      telematicsChecks: 'Automated SPLIT_TRANSACTION rule comparing swipe gap & cumulative liters vs. tank delta.',
    },
    auditChecklist: {
      logFields: 'txCount (30m), merchantName, fuelDiff%',
      passThreshold: '<= 1 swipe per 60 minutes',
      redFlagTrigger: '2+ swipes within 30 mins or partial tank delta',
      actionIfFlagged: 'Flag split receipt; verify both pump meters',
    },
  },
  {
    id: 4,
    fraudType: 'CARD_SHARING',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Card Sharing / PIN Lending',
    summary: 'Passing a card and PIN to unauthorized drivers or former employees who still have access.',
    automatedInFleetOS: 'PARTIAL',
    redFlags: [
      'Card swiped while assigned driver is off-duty, on leave, or terminated.',
      'Vehicle A card used at a station where Vehicle B (or no company vehicle) is located.',
      'Cabin camera driver does not match assignedDriver.',
    ],
    prevention: {
      cardRules: 'Instant card lock/revocation during driver offboarding; strict 1-to-1 card-to-vehicle binding.',
      pinPolicy: 'Individualized driver PINs; zero-tolerance SLA against sharing; quarterly PIN rotation.',
      telematicsChecks: 'Verify assigned vehicle GPS at POS + check JC181 cabin camera snapshot at tx timestamp.',
    },
    auditChecklist: {
      logFields: 'assignedDriver, shift roster, JC181 cabin clip',
      passThreshold: 'Assigned driver on duty + matches cabin clip',
      redFlagTrigger: 'Off-duty driver or mismatched vehicle/face',
      actionIfFlagged: 'Freeze card; reset PIN; disciplinary review',
    },
  },
  {
    id: 5,
    fraudType: 'NON_FUEL_PURCHASE',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Non-Fuel Store Purchases',
    summary: 'Buying snacks, drinks, cigarettes, lubricants, or electronics inside the station under fuel expenses.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Merchant name matches retail/store keywords (MART, SUPERMARKET, RESTAURANT, BAR, PHARMACY, SHOP, KIOSK).',
      'Micro-spend (< ₦8,000) accompanied by 0% fuel tank increase.',
      'Forecourt fuel swipe followed minutes later by a small store POS swipe.',
    ],
    prevention: {
      cardRules: 'Restrict card MCC to Fuel Dispensers / Service Stations (5541 / 5542) only.',
      pinPolicy: 'Require itemized receipt upload for any flagged non-fuel spend.',
      telematicsChecks: 'Automated NON_FUEL_PURCHASE keyword + micro-spend zero-fuel detector.',
    },
    auditChecklist: {
      logFields: 'merchantName, MCC, amount, fuelDiff%',
      passThreshold: 'Approved fuel station + positive tank gain',
      redFlagTrigger: 'Store/mart keyword or micro-spend with 0% fuel',
      actionIfFlagged: 'Require itemized receipt; deduct non-fuel items',
    },
  },
  {
    id: 6,
    fraudType: 'ODOMETER_MANIPULATION',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Odometer Manipulation',
    summary: 'Entering false mileage readings at the pump to hide low fuel efficiency caused by fuel theft.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Manual odometer differs from Jimi GPS currentMileage by > 8% and > 50 km.',
      'Odometer rollback (new reading lower than previous fill-up).',
      'Computed fuel economy spikes > 35% worse than vehicle fuelBaseline (L/100km).',
    ],
    prevention: {
      cardRules: 'Use Jimi GPS hardware mileage as primary odometer source of truth.',
      pinPolicy: 'Audit drivers with > 2 odometer discrepancies in 30 days.',
      telematicsChecks: 'Automated ODOMETER_MANIPULATION scan comparing manual logs against Jimi hardware mileage.',
    },
    auditChecklist: {
      logFields: 'manual odometer, Jimi currentMileage, fuelBaseline',
      passThreshold: 'Within ±8% (or ±50km) of Jimi GPS mileage',
      redFlagTrigger: 'Rollback, frozen reading, or > 8% GPS divergence',
      actionIfFlagged: 'Override with GPS odometer; audit driver fuel logs',
    },
  },
  {
    id: 7,
    fraudType: 'OFF_HOURS_REFUEL',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Off-Hours & Weekend Refueling',
    summary: 'Using the card during holidays, weekends, or outside scheduled shift hours.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Transaction timestamp falls inside company WAT curfew window (e.g., 22:00 – 05:00 WAT).',
      'Weekend or public-holiday refueling with no active scheduled trip.',
      'Card debited while vehicle has no assigned dispatch.',
    ],
    prevention: {
      cardRules: 'Configure company curfew hours/days in Security Policy; lock non-24/7 cards after shift.',
      pinPolicy: 'Require manager pre-approval for emergency night/weekend fueling.',
      telematicsChecks: 'Automated OFF_HOURS_REFUEL rule synced with SecurityService curfew policy.',
    },
    auditChecklist: {
      logFields: 'txTimestamp (WAT), curfewWindow, active Trip',
      passThreshold: 'Within shift hours or manager-approved trip',
      redFlagTrigger: 'Curfew window or unscheduled weekend/holiday swipe',
      actionIfFlagged: 'Verify manager approval; enforce curfew card lock',
    },
  },
  {
    id: 8,
    fraudType: 'PHANTOM_REFUEL',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Phantom / Ghost Refueling',
    summary: 'Charging the card at a station while the assigned vehicle is parked, in maintenance, or miles away.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Assigned vehicle GPS is > 500m away from the merchant station at transaction time.',
      'Vehicle has an active Maintenance Work Order (IN_PROGRESS) when card is debited.',
      'Ignition OFF and 0 km/h speed for 30+ mins around swipe with 0% fuel gain.',
    ],
    prevention: {
      cardRules: 'Lock fuel card whenever a vehicle enters maintenance; enable Auto-Freeze on Critical Fraud.',
      pinPolicy: 'Single-use manager unlock if workshop test-fueling is genuinely required.',
      telematicsChecks: 'Automated PHANTOM_REFUEL proximity (> 500m) + active WorkOrder cross-check.',
    },
    auditChecklist: {
      logFields: 'GPS distanceToStation, WorkOrder status, ignition',
      passThreshold: 'distance <= 500m & no active WorkOrder',
      redFlagTrigger: 'distance > 500m OR vehicle in maintenance',
      actionIfFlagged: 'CRITICAL: Freeze card immediately; dispute charge',
    },
  },

  // ── 2. Collusion & Station-Side Fraud ───────────────────────────────────────
  {
    id: 9,
    fraudType: 'CASHBACK_KICKBACK',
    category: 'COLLUSION_STATION',
    categoryLabel: 'Collusion & Station-Side Fraud',
    name: 'Cash-Back Kickbacks',
    summary: 'A driver and station attendant ring up a fuel charge, split cash from the register, and pump zero fuel.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Vehicle is physically at the station (<= 500m) yet fuel sensor shows 0% increase after 3+ minutes.',
      'Repeated exact round-number charges (₦50k / ₦100k) without matching tank jumps.',
      'Same driver + same station appears repeatedly in zero-fuel alerts.',
    ],
    prevention: {
      cardRules: 'Block cash-advance/cash-back MCCs at Onafriq; enforce per-fill caps.',
      pinPolicy: 'Prohibit cash refunds on fleet cards; require dashcam verification.',
      telematicsChecks: 'Automated CASHBACK_KICKBACK critical alarm + telemetry_alarms + email/SMS dispatch.',
    },
    auditChecklist: {
      logFields: 'distanceToStation, amount, fuelDiff% (3m+)',
      passThreshold: 'fuelDiff > 0% proportional to Naira spend',
      redFlagTrigger: 'Vehicle at station with 0% fuel added after 3m',
      actionIfFlagged: 'CRITICAL: Freeze card; blacklist station & escalate',
    },
  },
  {
    id: 10,
    fraudType: 'OVER_BILLING',
    category: 'COLLUSION_STATION',
    categoryLabel: 'Collusion & Station-Side Fraud',
    name: 'Over-Billing / Pump Manipulation',
    summary: 'Attendants inflate the billed liter amount or unit price above what actually entered the tank.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Implied unit price (amount / actualLitersAdded) exceeds state regional fuel benchmark by > 15%.',
      'Multiple different fleet vehicles experience 15–35% short-fills at the same station.',
    ],
    prevention: {
      cardRules: 'Restrict fleet fueling to audited partner stations with verified calibration.',
      pinPolicy: 'Require pump-meter photo (liters + Naira) on high-variance fills.',
      telematicsChecks: 'Automated OVER_BILLING rule comparing Nigeria state benchmark prices against tank delta.',
    },
    auditChecklist: {
      logFields: 'amount, actualLiters, regionalPrice, station',
      passThreshold: 'Implied unit price within ±15% of state benchmark',
      redFlagTrigger: '25–45% volume shortfall vs. regional price',
      actionIfFlagged: 'Audit station across all vehicles; blacklist if pattern',
    },
  },
  {
    id: 11,
    fraudType: 'FICTITIOUS_MERCHANT',
    category: 'COLLUSION_STATION',
    categoryLabel: 'Collusion & Station-Side Fraud',
    name: 'Fictitious Merchant Accounts',
    summary: 'Creating fake service station profiles on payment networks to process charges without dispensing fuel.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Merchant name does not match any approved ESN FuelStation or FuelStationBrand.',
      'Merchant fails geocoding or resolves to a non-station address.',
      'Brand-new POS terminal ID paired with 0% tank increase.',
    ],
    prevention: {
      cardRules: 'Maintain an approved Filling Station whitelist; block/flag unknown POS terminals.',
      pinPolicy: 'Require fleet manager sign-off before approving newly encountered merchants.',
      telematicsChecks: 'Automated FICTITIOUS_MERCHANT check against fuel_stations & fuel_station_brands.',
    },
    auditChecklist: {
      logFields: 'merchantName, merchantTerminal, FuelStation DB',
      passThreshold: 'Matches approved station/brand directory',
      redFlagTrigger: 'Unknown merchant + failed geocode or 0% fuel gain',
      actionIfFlagged: 'Hold settlement; verify station physically; block POS',
    },
  },
  {
    id: 12,
    fraudType: 'RECEIPT_FORGERY',
    category: 'COLLUSION_STATION',
    categoryLabel: 'Collusion & Station-Side Fraud',
    name: 'Receipt Forgery & Alteration',
    summary: 'Manually editing paper receipts or generating fake invoices to justify unauthorized charges.',
    automatedInFleetOS: 'PROCESS',
    redFlags: [
      'Submitted receipt amount, timestamp, or station differs from the Onafriq webhook record.',
      'Same receipt number or photo submitted across multiple transactions.',
      'Manual FuelLog entry with no matching card debit or fuel sensor spike.',
    ],
    prevention: {
      cardRules: 'Eliminate paper-only claims; treat live Onafriq webhook + Jimi telemetry as system of record.',
      pinPolicy: 'Require digital receipt photo upload within 15 minutes for high-value fills.',
      telematicsChecks: 'Reconcile FuelLog entries directly against Onafriq Transaction & tank delta in Audit Logs.',
    },
    auditChecklist: {
      logFields: 'uploaded receipt vs. Onafriq amount/time/station',
      passThreshold: 'Exact match on amount, timestamp & station',
      redFlagTrigger: 'Altered digits, reused receipt, or no webhook match',
      actionIfFlagged: 'Reject claim; escalate for disciplinary review',
    },
  },

  // ── 3. External & Cyber Fraud ───────────────────────────────────────────────
  {
    id: 13,
    fraudType: 'CARD_SKIMMING',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Card Skimming',
    summary: 'Criminals attach hidden skimmers and pinhole cameras to outdoor dispensers to steal card data and PINs.',
    automatedInFleetOS: 'PARTIAL',
    redFlags: [
      'Multiple fleet cards that fueled at Station X later experience unauthorized debits elsewhere.',
      'Unauthorized debit occurs while vehicle is parked at depot far from POS.',
    ],
    prevention: {
      cardRules: 'Prefer EMV chip/contactless over magstripe; enforce low daily limits & instant GPS-mismatch lock.',
      pinPolicy: 'Train drivers to shield PIN pads; rotate PINs immediately if a station is compromised.',
      telematicsChecks: 'GPS proximity mismatch + Top Risk Stations clustering in Fraud Center.',
    },
    auditChecklist: {
      logFields: 'multi-card station overlap + GPS distance',
      passThreshold: 'All swipes match vehicle GPS location',
      redFlagTrigger: 'Cluster of compromised cards tracing back to 1 station',
      actionIfFlagged: 'Replace affected cards; alert drivers & blacklist station',
    },
  },
  {
    id: 14,
    fraudType: 'CARD_CLONING',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Card Cloning',
    summary: 'Duplicating magnetic stripe data onto counterfeit cards for bulk fuel purchases at unattended stations.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      'Impossible travel: two swipes on the same card require travel speed > 120 km/h.',
      'Cross-border / non-NG merchantCountry terminal.',
      'High-value swipe while real vehicle is stationary in another city.',
    ],
    prevention: {
      cardRules: 'Disable cross-border usage; enable Auto-Freeze on Critical Fraud.',
      pinPolicy: 'Permanently cancel & issue replacement card on any clone alert.',
      telematicsChecks: 'Automated CARD_CLONING impossible-travel & foreign-terminal detector.',
    },
    auditChecklist: {
      logFields: 'consecutive tx coords, elapsed mins, merchantCountry',
      passThreshold: 'Implied speed <= 120 km/h & merchantCountry = NG',
      redFlagTrigger: 'Impossible travel or foreign terminal',
      actionIfFlagged: 'CRITICAL: Permanently block & replace card immediately',
    },
  },
  {
    id: 15,
    fraudType: 'ACCOUNT_TAKEOVER',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Account Takeover & Phishing',
    summary: 'Fake portal links or spoofed emails used to steal fleet manager logins, raise limits, or order new cards.',
    automatedInFleetOS: 'PROCESS',
    redFlags: [
      'Login from new IP/country or off-hours followed immediately by limit raises or card orders.',
      'Multiple cards unlocked or limits raised within minutes.',
      'Repeated failed login attempts preceding a successful login.',
    ],
    prevention: {
      cardRules: 'Enforce Maker-Checker (dual approval) for credit limit increases & bulk card orders.',
      pinPolicy: 'Enable 2FA (OTP) for portal admins/managers; lock after 5 failed attempts; enforce SPF/DKIM/DMARC.',
      telematicsChecks: 'Monitor SecurityAuditLog for rapid policy/card-lock/limit modifications.',
    },
    auditChecklist: {
      logFields: 'SecurityAuditLog logins, IP, card/limit edits',
      passThreshold: 'Authorized user + known IP + verified change',
      redFlagTrigger: 'Sudden limit raise / card order from unknown IP',
      actionIfFlagged: 'Revoke sessions; reset password; revert limits',
    },
  },
  {
    id: 16,
    fraudType: 'IDENTITY_IMPERSONATION',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Application / Identity Impersonation',
    summary: 'Fraudsters use stolen business registration details to open commercial fuel credit lines in a company name.',
    automatedInFleetOS: 'PROCESS',
    redFlags: [
      'Applicant uses free email (@gmail.com / @yahoo.com) while claiming to be a major corporate.',
      'Duplicate CAC/RC number, TIN, or phone across pending signups.',
      'Brand-new account immediately requests high credit or bulk card issuance.',
    ],
    prevention: {
      cardRules: 'Start new accounts on prepaid wallet funding with tiered spend caps for first 30 days.',
      pinPolicy: 'Mandatory KYB verification (CAC, TIN, corporate domain email) before activating UserStatus.ACTIVE.',
      telematicsChecks: 'Admin approval audit trail linking verifier ID to KYB documents.',
    },
    auditChecklist: {
      logFields: 'company email domain, CAC/TIN, initial card volume',
      passThreshold: 'Verified corporate domain + matched KYB docs',
      redFlagTrigger: 'Free email domain or duplicate RC/TIN',
      actionIfFlagged: 'Suspend account; require full KYB re-verification',
    },
  },
  {
    id: 17,
    fraudType: 'LOST_STOLEN_ABUSE',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Lost or Stolen Card Abuse',
    summary: 'Rapid, repeated high-volume transactions immediately after a card goes missing before it is blocked.',
    automatedInFleetOS: 'ACTIVE',
    redFlags: [
      '>= 3 transactions on the same card within 60 minutes.',
      '24-hour spend exceeds 2.5× the vehicle 30-day daily average.',
      'Back-to-back swipes just under the single-transaction limit.',
    ],
    prevention: {
      cardRules: 'Enable Velocity Auto-Freeze on Critical Fraud (locks card via Onafriq on 3rd swipe in 1 hour).',
      pinPolicy: 'Processor auto-lock after 3 wrong PINs; 1-click Freeze Card in Fraud Center.',
      telematicsChecks: 'Automated LOST_STOLEN_ABUSE velocity burst rule with instant SMS/email alert.',
    },
    auditChecklist: {
      logFields: 'txCount (1h / 24h), 24h spend vs. 30d daily avg',
      passThreshold: '< 3 swipes/hr & < 2.5× daily average',
      redFlagTrigger: '>= 3 swipes in 1 hour or rapid max-cap burst',
      actionIfFlagged: 'CRITICAL: Auto-freeze card immediately; file dispute',
    },
  },
];
