import React from 'react';
import type { GeneralTransaction } from '@/services/transactionService';

interface TransactionDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: GeneralTransaction | null;
}

const TransactionDetailsModal: React.FC<TransactionDetailsModalProps> = ({
  isOpen,
  onClose,
  transaction,
}) => {
  if (!transaction || !isOpen) return null;

  const metadata: any = transaction.metadata || {};

  const isCompleted = transaction.status === 'completed';
  const isFailed = transaction.status === 'failed';

  const fmtDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-GB', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).replace(',', ''); // e.g. 2024-01-15 14:30
  };

  const fmtCurrency = (amount: number) => {
    // Assuming NGN based on the backend changes
    return `₦${amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm transition-opacity">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto flex flex-col p-8 font-sans">
        
        {/* Header */}
        <div className="flex justify-between items-start mb-6">
          <div className="flex items-center space-x-3">
            <div className="bg-orange-50 p-2.5 rounded-xl">
              <svg className="w-6 h-6 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <div>
              <h3 className="text-xl font-bold text-gray-900">
                Transaction Details
              </h3>
              <p className="text-sm text-gray-500 font-medium">Complete information about this fuel transaction</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Status Banner */}
        <div className={`mb-6 p-4 rounded-xl flex justify-between items-center ${
          isCompleted ? 'bg-green-50 border border-green-100' : 
          isFailed ? 'bg-red-50 border border-red-100' : 
          'bg-yellow-50 border border-yellow-100'
        }`}>
          <div>
            <h4 className={`font-bold ${isCompleted ? 'text-green-800' : isFailed ? 'text-red-800' : 'text-yellow-800'}`}>
              {isCompleted ? 'Transaction Completed' : isFailed ? 'Transaction Failed' : 'Transaction Pending'}
            </h4>
            <p className={`text-sm ${isCompleted ? 'text-green-600' : isFailed ? 'text-red-600' : 'text-yellow-600'}`}>
              {isCompleted ? 'Payment processed successfully' : isFailed ? 'Payment processing failed' : 'Payment is currently being processed'}
            </p>
          </div>
          <div className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider ${
            isCompleted ? 'bg-green-100 text-green-700' : 
            isFailed ? 'bg-red-100 text-red-700' : 
            'bg-yellow-100 text-yellow-700'
          }`}>
            {transaction.status}
          </div>
        </div>

        <div className="space-y-4">
          {/* Transaction Information */}
          <div className="border border-gray-100 rounded-2xl p-5">
            <div className="flex items-center space-x-2 mb-4 text-gray-900 font-bold">
              <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
              <span>Transaction Information</span>
            </div>
            <div className="grid grid-cols-2 gap-y-4">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Transaction ID</p>
                <p className="font-semibold text-gray-900">{transaction.id.substring(0, 8).toUpperCase()}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Reference</p>
                <p className="font-semibold text-gray-900">{transaction.reference}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Date & Time</p>
                <p className="font-semibold text-gray-900">{fmtDate(transaction.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Payment Method</p>
                <p className="font-semibold text-gray-900">{metadata.paymentMethod || 'Fuel Card'}</p>
              </div>
            </div>
          </div>

                  {/* Vehicle & Card Details */}
                  {transaction.type === 'card_spend' && (
                    <div className="border border-orange-100 bg-orange-50/30 rounded-2xl p-5">
                      <div className="flex items-center space-x-2 mb-4 text-orange-800 font-bold">
                        <svg className="w-5 h-5 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
                        <span>Vehicle & Card Details</span>
                      </div>
                      <div className="grid grid-cols-2 gap-y-4">
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Vehicle Plate</p>
                          <p className="font-semibold text-gray-900">{metadata.vehiclePlate || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Card CID</p>
                          <p className="font-semibold text-gray-900">{transaction.onafriqAccountId || metadata.cardId || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Odometer Reading</p>
                          <p className="font-semibold text-gray-900">{metadata.importedOdometer ? `${metadata.importedOdometer.toLocaleString()} km` : 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Attendant</p>
                          <p className="font-semibold text-gray-900">{metadata.attendant || 'N/A'}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Station Details */}
                  {transaction.type === 'card_spend' && (
                    <div className="border border-blue-100 bg-blue-50/30 rounded-2xl p-5">
                      <div className="flex items-center space-x-2 mb-4 text-blue-800 font-bold">
                        <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                        <span>Station Details</span>
                      </div>
                      <div className="grid grid-cols-1 gap-y-4">
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Station Name</p>
                          <p className="font-semibold text-gray-900">{metadata.station || transaction.merchantName || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Address</p>
                          <p className="font-semibold text-gray-900">{metadata.stationAddress || 'N/A'}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Fuel & Cost Breakdown */}
                  {transaction.type === 'card_spend' && (
                    <div className="border border-green-100 bg-green-50/50 rounded-2xl p-5">
                      <div className="flex items-center space-x-2 mb-4 text-green-800 font-bold">
                        <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        <span>Fuel & Cost Breakdown</span>
                      </div>
                      <div className="grid grid-cols-3 gap-y-4">
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Total Amount</p>
                          <p className="text-lg font-bold text-gray-900">{fmtCurrency(transaction.amount)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Litres Dispensed</p>
                          <p className="text-lg font-bold text-gray-900">{metadata.litres ? `${metadata.litres} L` : 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium mb-1">Price per Litre</p>
                          <p className="text-lg font-bold text-gray-900">{metadata.price ? fmtCurrency(metadata.price) : 'N/A'}</p>
                        </div>
                      </div>
                      
                      <div className="mt-4 pt-4 border-t border-green-200/50">
                        <p className="text-xs text-green-700 font-medium">
                          <span className="font-bold">Note:</span> Fuel price per litre is automatically calculated as: Total Amount ÷ Litres Dispensed
                        </p>
                      </div>
                    </div>
                  )}

                </div>

        <div className="mt-8 flex justify-end gap-3">
          <button
            onClick={() => window.print()}
            className="flex items-center space-x-2 px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            <span>Print Receipt</span>
          </button>
          <button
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
