# FleetOS Driver — Native Mobile App (Android & iOS)

Built with **React Native + Expo (TypeScript)** for **Energy Smart Nigeria**.

## Phase 1 Features
- **Driver Login:** Email/Phone + PIN/Password (no self-signup; provisioned by Fleet Manager). Also accepts active FleetOS client test accounts (e.g. `contact@energysmartng.com`).
- **Fueling & Receipt Verification (`+20 pts`):** Snap pump receipt + dashboard odometer with automatic GPS tagging.
- **Station Pump Price Reporting (`+15 pts`):** Report PMS/AGO prices at filling stations across Nigeria with pump board photo + GPS (daily per-station cooldown).
- **Year-End Driver Loyalty & Rewards:** Live points wallet, tier progress (`Bronze → Silver → Gold → Platinum`), company leaderboard, and full points ledger.
- **Daily 30-Second Pre-Trip Inspection (`+10 pts`):** Quick safety checklist with defect reporting.
- **Breakdown & Tow Truck SOS:** One-tap roadside emergency dispatch with live GPS coordinates.
- **Offline Checkpoint Document Wallet:** Driver license number, expiry, and hub info always on hand.

## Quick Start (Test on Your Phone with Expo Go)
```bash
cd EsnDriverApp
npm install
npx expo start
```
Scan the QR code with **Expo Go** (Android Play Store / iOS App Store).

## Switching Between Production & Staging API
By default the app points to `https://api.energysmartng.com/api/v1`.
To point to Staging, set:
```bash
EXPO_PUBLIC_API_URL=https://staging-api.energysmartng.com/api/v1 npx expo start
```
