import type { FraudCategory } from '@/services/fraudApi';

export interface FraudPlaybookCase {
  id: number;
  fraudType: string;
  aliases?: string[];
  category: FraudCategory;
  categoryLabel: string;
  name: string;
  summary: string;
  howFleetOsCatchesIt: string;
  automatedInFleetOS: 'ACTIVE' | 'PARTIAL' | 'PROCESS';
  auditChecklist: {
    logFields: string;
    passThreshold: string;
    redFlagTrigger: string;
    actionIfFlagged: string;
  };
}

export const FRAUD_PLAYBOOK_CASES: FraudPlaybookCase[] = [
  // ── 1. Internal & Driver Fraud (7) ──────────────────────────────────────────
  {
    id: 1,
    fraudType: 'SIDE_PUMPING',
    aliases: ['DRUM_JERRYCAN'],
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Fuel vs. Spend Mismatch (Side-Pumping & Jerrycan Filling)',
    summary:
      "Funds decrease on the fuel card without a corresponding increase in the vehicle's fuel tank — such as fueling another vehicle, filling jerrycans/drums, or billing more litres than the tank can hold.",
    howFleetOsCatchesIt:
      'Compares Naira debited against actual tank fuel increase (and checks vehicle GPS at the station for non-sensor vehicles).',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Amount spent, fuel increase %, tank capacity',
      passThreshold: 'Fuel added matches amount spent within tank capacity',
      redFlagTrigger: 'Zero fuel increase or major shortfall / tank overflow',
      actionIfFlagged: 'Verify driver/dashcam clip; freeze card if unauthorized',
    },
  },
  {
    id: 2,
    fraudType: 'SPLIT_TRANSACTION',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Split / Rapid Repeat Transactions',
    summary:
      'Swiping the same fuel card multiple times in quick succession to fill another vehicle or container after a partial fill.',
    howFleetOsCatchesIt:
      'Flags 2 or more debits on the same card within 30 minutes and compares total spend against tank gain.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Swipes in 30 mins, merchant, tank increase',
      passThreshold: 'Max 1 swipe per 30–60 minutes',
      redFlagTrigger: '2+ swipes within 30 minutes on the same card',
      actionIfFlagged: 'Check receipts and verify total fuel entered the tank',
    },
  },
  {
    id: 3,
    fraudType: 'CARD_SHARING',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Card Sharing / PIN Lending',
    summary:
      'Passing a vehicle fuel card and PIN to another driver, unauthorized staff, or a former employee.',
    howFleetOsCatchesIt:
      'Flags when a card is used while its assigned vehicle is elsewhere (and identifies if a different fleet vehicle was at the station).',
    automatedInFleetOS: 'PARTIAL',
    auditChecklist: {
      logFields: 'Assigned vehicle GPS, driver roster, cabin camera',
      passThreshold: 'Assigned vehicle and driver present at station',
      redFlagTrigger: 'Card used on another vehicle or while driver is off-duty',
      actionIfFlagged: 'Freeze card, reset PIN, and review with driver',
    },
  },
  {
    id: 4,
    fraudType: 'NON_FUEL_PURCHASE',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Non-Fuel Store Purchases',
    summary:
      'Using the company fuel card to buy snacks, drinks, groceries, or retail items at station mini-marts instead of fuel.',
    howFleetOsCatchesIt:
      'Flags non-fuel store/mart merchant names and small debits with zero fuel increase.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Merchant name, amount, tank increase',
      passThreshold: 'Fuel station merchant with matching fuel gain',
      redFlagTrigger: 'Retail/mart merchant or small spend with 0% fuel gain',
      actionIfFlagged: 'Request itemized receipt and deduct non-fuel items',
    },
  },
  {
    id: 5,
    fraudType: 'ODOMETER_MANIPULATION',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Odometer & Distance Mismatch',
    summary:
      'Submitting false mileage readings or buying far more fuel than the vehicle could burn for the GPS distance actually driven.',
    howFleetOsCatchesIt:
      'Compares logged odometer and litres billed against actual Jimi GPS mileage and the vehicle fuel baseline.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'GPS mileage, logged odometer, L/100km baseline',
      passThreshold: 'Matches GPS mileage and normal L/100km range',
      redFlagTrigger: 'Odometer rollback or fuel burn 35%+ above baseline',
      actionIfFlagged: 'Use GPS odometer as truth and audit recent fuel logs',
    },
  },
  {
    id: 6,
    fraudType: 'OFF_HOURS_REFUEL',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Off-Hours & Weekend Refueling',
    summary:
      'Using the fuel card during night curfew hours, weekends, or holidays when the vehicle has no scheduled trip.',
    howFleetOsCatchesIt:
      'Checks every transaction timestamp against your company curfew schedule and active trips.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Transaction time (WAT), curfew window, active trip',
      passThreshold: 'Within approved hours or linked to an active trip',
      redFlagTrigger: 'Debit during curfew or unscheduled weekend/holiday',
      actionIfFlagged: 'Confirm manager approval or enforce curfew card lock',
    },
  },
  {
    id: 7,
    fraudType: 'PHANTOM_REFUEL',
    category: 'INTERNAL_DRIVER',
    categoryLabel: 'Internal & Driver Fraud',
    name: 'Phantom / Ghost Refueling',
    summary:
      'Charging a fuel card while the assigned vehicle is parked far away or currently in a maintenance workshop.',
    howFleetOsCatchesIt:
      'Flags card debits when the vehicle GPS is > 500m from the station or has an open maintenance work order.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Vehicle GPS distance to station, work order status',
      passThreshold: 'Vehicle within 500m of station & not in workshop',
      redFlagTrigger: 'Vehicle away from station or under maintenance',
      actionIfFlagged: 'Freeze card immediately and dispute the charge',
    },
  },

  // ── 2. Collusion & Station-Side Fraud (4) ───────────────────────────────────
  {
    id: 8,
    fraudType: 'CASHBACK_KICKBACK',
    category: 'COLLUSION_STATION',
    categoryLabel: 'Collusion & Station-Side Fraud',
    name: 'Cash-Back Kickbacks',
    summary:
      'Driver and station attendant ring up a fuel charge, split cash from the register, and pump zero fuel.',
    howFleetOsCatchesIt:
      'Flags vehicles physically at a station where the card is debited but fuel level never rises.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Station proximity, amount spent, tank delta',
      passThreshold: 'Fuel rises proportionally after swipe',
      redFlagTrigger: 'Vehicle at station with 0% fuel gain after debit',
      actionIfFlagged: 'Freeze card, blacklist station, and escalate',
    },
  },
  {
    id: 9,
    fraudType: 'OVER_BILLING',
    category: 'COLLUSION_STATION',
    categoryLabel: 'Collusion & Station-Side Fraud',
    name: 'Over-Billing / Pump Manipulation',
    summary:
      'Station attendants inflate the billed litres or price per litre above what actually entered the tank.',
    howFleetOsCatchesIt:
      'Compares implied cost per litre added against Nigeria regional state fuel benchmark prices.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Amount, litres added, state benchmark price',
      passThreshold: 'Implied price within ±15% of state benchmark',
      redFlagTrigger: 'Consistent short-fills or inflated price at a station',
      actionIfFlagged: 'Audit station across all vehicles; blacklist if repeated',
    },
  },
  {
    id: 10,
    fraudType: 'FICTITIOUS_MERCHANT',
    category: 'COLLUSION_STATION',
    categoryLabel: 'Collusion & Station-Side Fraud',
    name: 'Unapproved / Fictitious Stations',
    summary:
      'Charges processed on fake or unapproved POS terminals that do not belong to a verified filling station.',
    howFleetOsCatchesIt:
      'Checks merchant names against your approved Filling Stations directory and verified fuel brands.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Merchant name, approved station list',
      passThreshold: 'Matches an approved filling station or brand',
      redFlagTrigger: 'Unknown merchant or unverified POS terminal',
      actionIfFlagged: 'Verify station physically and block unapproved POS',
    },
  },
  {
    id: 11,
    fraudType: 'RECEIPT_FORGERY',
    category: 'COLLUSION_STATION',
    categoryLabel: 'Collusion & Station-Side Fraud',
    name: 'Receipt Forgery & Alteration',
    summary:
      'Submitting edited paper receipts or fake invoices that do not match actual card transaction records.',
    howFleetOsCatchesIt:
      'Reconciles uploaded receipts directly against live Onafriq transaction amounts, times, and stations.',
    automatedInFleetOS: 'PROCESS',
    auditChecklist: {
      logFields: 'Uploaded receipt vs. live Onafriq transaction',
      passThreshold: 'Exact match on amount, time, and station',
      redFlagTrigger: 'Altered figures, reused receipt, or no card match',
      actionIfFlagged: 'Reject claim and escalate for review',
    },
  },

  // ── 3. External & Cyber Fraud (5) ───────────────────────────────────────────
  {
    id: 12,
    fraudType: 'CARD_SKIMMING',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Card Skimming',
    summary:
      'Hidden skimmers at outdoor pumps copy card details and PINs for unauthorized use elsewhere.',
    howFleetOsCatchesIt:
      'Spots multiple fleet cards compromised after visiting the same station plus GPS mismatches.',
    automatedInFleetOS: 'PARTIAL',
    auditChecklist: {
      logFields: 'Shared station history, GPS mismatch alerts',
      passThreshold: 'All swipes match vehicle GPS location',
      redFlagTrigger: 'Multiple cards compromised after fueling at one station',
      actionIfFlagged: 'Replace affected cards and blacklist the station',
    },
  },
  {
    id: 13,
    fraudType: 'CARD_CLONING',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Card Cloning',
    summary:
      'Counterfeit duplicate cards used simultaneously or in impossible locations far from the real vehicle.',
    howFleetOsCatchesIt:
      'Detects impossible travel speeds (> 120 km/h between swipes) and cross-border/foreign terminals.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Consecutive swipe locations, time gap, country',
      passThreshold: 'Realistic travel speed and domestic (NG) terminal',
      redFlagTrigger: 'Impossible travel or foreign terminal usage',
      actionIfFlagged: 'Permanently block and replace card immediately',
    },
  },
  {
    id: 14,
    fraudType: 'ACCOUNT_TAKEOVER',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Account Takeover & Phishing',
    summary:
      'Stolen portal logins used to raise card limits, unlock cards, or request unauthorized card loads.',
    howFleetOsCatchesIt:
      'Enforces 5-attempt login lockout, optional Email OTP 2FA, dual approval, and full security audit logs.',
    automatedInFleetOS: 'PROCESS',
    auditChecklist: {
      logFields: 'Login IP/time, limit changes, approval logs',
      passThreshold: 'Authorized user and approved limit/card changes',
      redFlagTrigger: 'Suspicious login followed by sudden limit or card edits',
      actionIfFlagged: 'Reset password, revoke sessions, and revert changes',
    },
  },
  {
    id: 15,
    fraudType: 'IDENTITY_IMPERSONATION',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Account / Identity Impersonation',
    summary:
      'Fraudsters using stolen business registration details to open corporate fuel accounts.',
    howFleetOsCatchesIt:
      'Enforces corporate KYB verification (CAC, TIN, company domain) and prepaid funding before activation.',
    automatedInFleetOS: 'PROCESS',
    auditChecklist: {
      logFields: 'Corporate email domain, CAC/TIN documents',
      passThreshold: 'Verified KYB documents and corporate email',
      redFlagTrigger: 'Free email domain or duplicate CAC/TIN',
      actionIfFlagged: 'Hold activation and re-verify company KYB',
    },
  },
  {
    id: 16,
    fraudType: 'LOST_STOLEN_ABUSE',
    category: 'EXTERNAL_CYBER',
    categoryLabel: 'External & Cyber Fraud',
    name: 'Lost or Stolen Card Abuse',
    summary:
      'Rapid burst of high-value swipes immediately after a card goes missing before it is reported.',
    howFleetOsCatchesIt:
      'Detects 3+ swipes within 60 minutes or daily spend exceeding 2.5× the vehicle average.',
    automatedInFleetOS: 'ACTIVE',
    auditChecklist: {
      logFields: 'Swipes per hour, 24h spend vs. 30-day average',
      passThreshold: 'Under 3 swipes/hour and normal daily spend',
      redFlagTrigger: '3+ swipes in 1 hour or rapid max-limit burst',
      actionIfFlagged: 'Freeze card immediately and file dispute',
    },
  },
];
