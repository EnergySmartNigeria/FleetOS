import React, { useEffect, useMemo, useRef, useState } from 'react';
import api from '@/services/api';
import type { GeneralTransaction } from '@/services/transactionService';

interface MatchedVehicleInfo {
  plateNumber?: string;
  make?: string;
  model?: string;
  fuelType?: string;
  assignedDriver?: string;
  driverName?: string;
  latitude?: number | null;
  longitude?: number | null;
  lastLocation?: { lat?: number; lng?: number } | null;
  odometer?: number | null;
}

interface ResolvedBenchmark {
  state: string;
  city: string | null;
  fuelType: 'PMS' | 'AGO';
  pricePerLitre: number;
  matched: boolean;
  address?: string;
}

interface TransactionDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: GeneralTransaction | null;
  vehicle?: MatchedVehicleInfo | null;
}

const formatTransactionDateTime = (transaction: GeneralTransaction): string => {
  const tMeta: any = transaction.metadata || {};
  const rawDateVal = (transaction as any).transactionDate || tMeta.transactionDate;
  const rawTimeVal = (transaction as any).transactionTime || tMeta.transactionTime;
  if (rawDateVal) {
    const rawDate = String(rawDateVal);
    let formattedDate = rawDate;
    if (rawDate.length === 8 && !rawDate.includes('-') && !rawDate.includes('/')) {
      formattedDate = `${parseInt(rawDate.slice(4, 6), 10)}/${parseInt(rawDate.slice(6, 8), 10)}/${rawDate.slice(0, 4)}`;
    } else if (rawDate.includes('-')) {
      const parts = rawDate.split('-');
      if (parts.length === 3) {
        formattedDate = `${parseInt(parts[1], 10)}/${parseInt(parts[2], 10)}/${parts[0]}`;
      }
    } else {
      const parsed = new Date(rawDate);
      if (!isNaN(parsed.getTime())) {
        formattedDate = `${parsed.getMonth() + 1}/${parsed.getDate()}/${parsed.getFullYear()}`;
      }
    }

    let timeStr = '';
    if (rawTimeVal) {
      timeStr = String(rawTimeVal).trim();
      if (!timeStr.includes(':') && timeStr.length >= 4) {
        const hh = timeStr.slice(0, 2);
        const mm = timeStr.slice(2, 4);
        const ss = timeStr.length >= 6 ? `:${timeStr.slice(4, 6)}` : '';
        timeStr = `${hh}:${mm}${ss}`;
      }
      const timeParts = timeStr.split(':');
      if (timeParts.length >= 2) {
        let hours = parseInt(timeParts[0], 10);
        const minutes = timeParts[1];
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        const seconds = timeParts.length === 3 ? `:${timeParts[2]}` : '';
        timeStr = `${hours}:${minutes}${seconds} ${ampm}`;
      }
    }
    return timeStr ? `${formattedDate} ${timeStr}` : formattedDate;
  }

  const d = new Date(transaction.createdAt);
  if (isNaN(d.getTime())) return '-';
  const hours = d.getHours() % 12 || 12;
  const ampm = d.getHours() >= 12 ? 'PM' : 'AM';
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${hours}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')} ${ampm}`;
};

const fmtCurrency = (amount: number) =>
  `₦${Math.abs(Number(amount) || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const inferFuelType = (vehicle?: MatchedVehicleInfo | null, metadata?: any): 'PMS' | 'AGO' => {
  const raw = String(vehicle?.fuelType || metadata?.fuelType || 'PMS').toUpperCase();
  if (raw.includes('AGO') || raw.includes('DIESEL')) return 'AGO';
  return 'PMS';
};

const TransactionDetailsModal: React.FC<TransactionDetailsModalProps> = ({
  isOpen,
  onClose,
  transaction,
  vehicle,
}) => {
  const [benchmark, setBenchmark] = useState<ResolvedBenchmark | null>(null);
  const [benchmarkLoading, setBenchmarkLoading] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);

  const metadata: any = transaction?.metadata || {};
  const cardInfo: any = metadata.cardInfo || {};
  const cMeta: any = cardInfo.cMetadata || {};
  const printDetails: any = cardInfo.printDetails || {};
  const holderProfile: any = cMeta.holderProfile || cMeta.holder_profile || {};

  const fuelType = useMemo(() => inferFuelType(vehicle, metadata), [vehicle, metadata]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Fetch active State Benchmark from Regional Fuel Prices for card spend transactions
  useEffect(() => {
    if (!isOpen || !transaction || transaction.type !== 'card_spend') {
      setBenchmark(null);
      setBenchmarkLoading(false);
      return;
    }

    let cancelled = false;
    const locationHint = [
      metadata.stationAddress,
      metadata.station,
      transaction.merchantName,
      transaction.description,
      metadata.onafriqData?.referenceInformation,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    const lat = vehicle?.latitude ?? vehicle?.lastLocation?.lat ?? null;
    const lng = vehicle?.longitude ?? vehicle?.lastLocation?.lng ?? null;

    const loadBenchmark = async () => {
      setBenchmarkLoading(true);
      try {
        // 1. Try resolving from transaction merchant / station address first
        if (locationHint) {
          const res = await api.get<ResolvedBenchmark>('/client/fuel-prices/resolve', {
            params: { address: locationHint, fuelType },
          });
          if (!cancelled && res.data?.matched && res.data.pricePerLitre > 0) {
            setBenchmark(res.data);
            return;
          }
          // 2. If merchant string didn't include a state/city, try vehicle GPS coordinates
          if (lat != null && lng != null && (lat !== 0 || lng !== 0)) {
            const gpsRes = await api.get<ResolvedBenchmark>('/client/fuel-prices/resolve', {
              params: { lat, lng, fuelType },
            });
            if (!cancelled && gpsRes.data?.pricePerLitre > 0) {
              setBenchmark(gpsRes.data);
              return;
            }
          }
          if (!cancelled && res.data?.pricePerLitre > 0) {
            setBenchmark(res.data);
          }
        } else if (lat != null && lng != null && (lat !== 0 || lng !== 0)) {
          const gpsRes = await api.get<ResolvedBenchmark>('/client/fuel-prices/resolve', {
            params: { lat, lng, fuelType },
          });
          if (!cancelled && gpsRes.data?.pricePerLitre > 0) {
            setBenchmark(gpsRes.data);
          }
        } else {
          const fallbackRes = await api.get<ResolvedBenchmark>('/client/fuel-prices/resolve', {
            params: { fuelType },
          });
          if (!cancelled && fallbackRes.data?.pricePerLitre > 0) {
            setBenchmark(fallbackRes.data);
          }
        }
      } catch {
        if (!cancelled) setBenchmark(null);
      } finally {
        if (!cancelled) setBenchmarkLoading(false);
      }
    };

    void loadBenchmark();
    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    transaction,
    fuelType,
    metadata.stationAddress,
    metadata.station,
    metadata.onafriqData?.referenceInformation,
    vehicle?.latitude,
    vehicle?.longitude,
    vehicle?.lastLocation?.lat,
    vehicle?.lastLocation?.lng,
  ]);

  if (!transaction || !isOpen) return null;

  const isCompleted = transaction.status === 'completed';
  const isFailed = transaction.status === 'failed';
  const isCardSpend = transaction.type === 'card_spend';

  const absAmount = Math.abs(Number(transaction.amount) || 0);
  const feeAmount = Math.abs(Number((transaction as any).fee) || 0);
  const runningBalance = Number((transaction as any).runningBalance);
  const hasRunningBalance = !isNaN(runningBalance);

  const resolvedPlate = vehicle?.plateNumber || metadata.vehiclePlate || 'Unassigned';
  const cardholderName =
    [printDetails.firstName || printDetails.first_name, printDetails.lastName || printDetails.last_name]
      .filter(Boolean)
      .join(' ')
      .trim() ||
    vehicle?.assignedDriver ||
    vehicle?.driverName ||
    'N/A';

  const lastFour =
    cardInfo.maskedCardNumber && String(cardInfo.maskedCardNumber).length >= 4
      ? `•••• ${String(cardInfo.maskedCardNumber).slice(-4)}`
      : 'N/A';

  const cardTypeLabel = cMeta.cardType || 'Physical Card';
  const tellerLabel = cMeta.teller || 'VISA';
  const txIdDisplay =
    (transaction as any).onafriqTransactionId || transaction.id.substring(0, 8).toUpperCase();
  const refInfo = metadata.onafriqData?.referenceInformation || transaction.description || 'N/A';
  let country = holderProfile.country || metadata.country || 'Nigeria';
  if (String(country).trim() === 'NG') country = 'Nigeria';

  const stationName =
    metadata.station ||
    transaction.merchantName ||
    metadata.onafriqData?.referenceInformation ||
    transaction.description ||
    'N/A';
  const stationAddress = metadata.stationAddress || benchmark?.address || (benchmark?.matched ? `${benchmark.city || benchmark.state}, Nigeria` : 'N/A');

  // State benchmark price per litre from Regional Fuel Prices
  const stateBenchmarkPrice = benchmark?.pricePerLitre && benchmark.pricePerLitre > 0 ? benchmark.pricePerLitre : null;
  const effectivePricePerLitre = stateBenchmarkPrice ?? (Number(metadata.price) > 0 ? Number(metadata.price) : null);

  const recordedLitres = Number(metadata.litres) > 0 ? Number(metadata.litres) : null;
  const estimatedLitres =
    recordedLitres ??
    (effectivePricePerLitre && absAmount > 0 ? Number((absAmount / effectivePricePerLitre).toFixed(2)) : null);

  const handlePrintReceipt = () => {
    const content = receiptRef.current?.innerHTML;
    if (!content) {
      window.print();
      return;
    }
    const win = window.open('', '_blank', 'width=760,height=900');
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>ESN FleetOS Receipt — ${txIdDisplay}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; padding: 32px; max-width: 720px; margin: 0 auto; }
            .no-print { display: none !important; }
            .grid { display: grid; gap: 12px; }
            .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
            .rounded-2xl, .rounded-xl { border: 1px solid #e5e7eb; border-radius: 12px; padding: 14px; margin-bottom: 14px; }
            p { margin: 2px 0; }
          </style>
        </head>
        <body>${content}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 250);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto flex flex-col p-7 font-sans"
      >
        <div ref={receiptRef}>
          {/* Header */}
          <div className="flex justify-between items-start mb-5">
            <div className="flex items-center space-x-3">
              <div className="bg-orange-50 p-2.5 rounded-xl">
                <svg className="w-6 h-6 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Transaction Details</h3>
                <p className="text-sm text-gray-500 font-medium">
                  {isCardSpend ? 'Complete information about this fuel card spend' : 'Complete information about this card transaction'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="no-print p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
              aria-label="Close modal"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Status Banner */}
          <div
            className={`mb-5 p-4 rounded-xl flex justify-between items-center ${
              isCompleted
                ? 'bg-green-50 border border-green-100'
                : isFailed
                  ? 'bg-red-50 border border-red-100'
                  : 'bg-yellow-50 border border-yellow-100'
            }`}
          >
            <div>
              <h4 className={`font-bold ${isCompleted ? 'text-green-800' : isFailed ? 'text-red-800' : 'text-yellow-800'}`}>
                {isCompleted ? 'Transaction Completed' : isFailed ? 'Transaction Failed' : 'Transaction Pending'}
              </h4>
              <p className={`text-sm ${isCompleted ? 'text-green-600' : isFailed ? 'text-red-600' : 'text-yellow-600'}`}>
                {transaction.description || (isCompleted ? 'Payment processed successfully' : isFailed ? 'Payment processing failed' : 'Payment is currently being processed')}
              </p>
            </div>
            <div
              className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider shrink-0 ${
                isCompleted
                  ? 'bg-green-100 text-green-700'
                  : isFailed
                    ? 'bg-red-100 text-red-700'
                    : 'bg-yellow-100 text-yellow-700'
              }`}
            >
              {transaction.status}
            </div>
          </div>

          <div className="space-y-4">
            {/* Transaction Information */}
            <div className="border border-gray-100 rounded-2xl p-5">
              <div className="flex items-center space-x-2 mb-4 text-gray-900 font-bold">
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <span>Transaction Information</span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Transaction ID</p>
                  <p className="font-semibold text-gray-900 break-all">{txIdDisplay}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Reference</p>
                  <p className="font-semibold text-gray-900 break-all">{transaction.reference || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Date &amp; Time</p>
                  <p className="font-semibold text-gray-900">{formatTransactionDateTime(transaction)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Payment Method</p>
                  <p className="font-semibold text-gray-900">
                    {metadata.paymentMethod || `${cardTypeLabel} (${tellerLabel})`}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-gray-500 font-medium mb-1">Merchant / Reference Info</p>
                  <p className="font-semibold text-gray-900">{refInfo}</p>
                </div>
              </div>
            </div>

            {/* Vehicle & Card Details (shown for all card transactions) */}
            <div className="border border-orange-100 bg-orange-50/30 rounded-2xl p-5">
              <div className="flex items-center space-x-2 mb-4 text-orange-800 font-bold">
                <svg className="w-5 h-5 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                <span>Vehicle &amp; Card Details</span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Vehicle Plate</p>
                  <p className="font-semibold text-gray-900">{resolvedPlate}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Card CID</p>
                  <p className="font-semibold text-gray-900">{transaction.onafriqAccountId || metadata.cardId || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Cardholder / Driver</p>
                  <p className="font-semibold text-gray-900">{cardholderName}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Card Last 4 Digits</p>
                  <p className="font-semibold text-gray-900">{lastFour}</p>
                </div>
                {(metadata.importedOdometer || vehicle?.odometer) && (
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">Odometer Reading</p>
                    <p className="font-semibold text-gray-900">
                      {Number(metadata.importedOdometer || vehicle?.odometer).toLocaleString()} km
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Country</p>
                  <p className="font-semibold text-gray-900">{country}</p>
                </div>
              </div>
            </div>

            {/* Station Details (for card spend) */}
            {isCardSpend && (
              <div className="border border-blue-100 bg-blue-50/30 rounded-2xl p-5">
                <div className="flex items-center space-x-2 mb-4 text-blue-800 font-bold">
                  <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span>Station Details</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">Station / Merchant</p>
                    <p className="font-semibold text-gray-900">{stationName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">Region / Address</p>
                    <p className="font-semibold text-gray-900">{stationAddress}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Financial & Fuel Benchmark Breakdown (shown for ALL transaction types) */}
            <div className="border border-green-100 bg-green-50/50 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2 text-green-800 font-bold">
                  <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>{isCardSpend ? 'Fuel & Cost Breakdown' : 'Financial Breakdown'}</span>
                </div>
                {isCardSpend && benchmark && (
                  <span className="text-[11px] font-semibold text-green-700">
                    {benchmark.state} · {benchmark.fuelType} Benchmark
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Total Amount</p>
                  <p className="text-lg font-bold text-gray-900">{fmtCurrency(absAmount)}</p>
                </div>
                {isCardSpend ? (
                  <>
                    <div>
                      <p className="text-xs text-gray-500 font-medium mb-1">
                        {recordedLitres ? 'Litres Dispensed' : 'Est. Litres'}
                      </p>
                      <p className="text-lg font-bold text-gray-900">
                        {benchmarkLoading && !recordedLitres
                          ? '...'
                          : estimatedLitres != null
                            ? `${estimatedLitres.toLocaleString(undefined, { maximumFractionDigits: 2 })} L`
                            : 'N/A'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-medium mb-1">Price per Litre</p>
                      <p className="text-lg font-bold text-gray-900">
                        {benchmarkLoading
                          ? '...'
                          : effectivePricePerLitre != null
                            ? fmtCurrency(effectivePricePerLitre)
                            : 'N/A'}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <p className="text-xs text-gray-500 font-medium mb-1">Fee</p>
                      <p className="text-lg font-bold text-gray-900">{fmtCurrency(feeAmount)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 font-medium mb-1">Running Balance</p>
                      <p className="text-lg font-bold text-gray-900">
                        {hasRunningBalance ? fmtCurrency(runningBalance) : 'N/A'}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {isCardSpend && (
                <div className="mt-4 pt-3 border-t border-green-200/60 flex flex-wrap items-center justify-between gap-2 text-xs text-green-800">
                  <span>
                    <span className="font-bold">Fee:</span> {fmtCurrency(feeAmount)}
                    {hasRunningBalance && (
                      <>
                        {' · '}
                        <span className="font-bold">Running Balance:</span> {fmtCurrency(runningBalance)}
                      </>
                    )}
                  </span>
                  <span className="text-green-700 font-medium">
                    Price matched to Regional Fuel Prices ({benchmark?.state || 'State'} {fuelType} benchmark)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-7 flex justify-end gap-3">
          <button
            type="button"
            onClick={handlePrintReceipt}
            className="flex items-center space-x-2 px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            <span>Print Receipt</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-black transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default TransactionDetailsModal;
