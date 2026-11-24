import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchWalletBalance, fetchWalletTransactions, topUpWallet, loadCardFromWallet } from '@/store/slices/walletSlice';

const WalletPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { balance, isLoading, stats, transactions } = useAppSelector((state) => state.wallet);

  useEffect(() => {
    dispatch(fetchWalletBalance());
    dispatch(fetchWalletTransactions({ page: 1, limit: 10 }));
  }, [dispatch]);

  const [showAddFundsModal, setShowAddFundsModal] = useState(false);
  const [showLoadCardModal, setShowLoadCardModal] = useState(false);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [loadCardAmount, setLoadCardAmount] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState('');

  const handleAddFunds = async () => {
    if (!amount || isNaN(Number(amount))) return;

    try {
      const resultAction = await dispatch(topUpWallet(Number(amount)));
      if (topUpWallet.fulfilled.match(resultAction)) {
        // Refresh balance and transactions
        dispatch(fetchWalletBalance());
        dispatch(fetchWalletTransactions({ page: 1, limit: 10 }));

        setShowAddFundsModal(false);
        setAmount('');
        setPaymentMethod('');
        // You could add a toast notification here
        alert('Top-up successful!');
      } else {
        alert(resultAction.payload || 'Top-up failed');
      }
    } catch (err) {
      console.error('Top-up error:', err);
    }
  };

  const handleLoadCard = async () => {
    if (!loadCardAmount || isNaN(Number(loadCardAmount)) || !selectedVehicle) return;

    try {
      const resultAction = await dispatch(loadCardFromWallet({
        vehicleId: selectedVehicle,
        amount: Number(loadCardAmount)
      }));
      if (loadCardFromWallet.fulfilled.match(resultAction)) {
        // Refresh balance and transactions
        dispatch(fetchWalletBalance());
        dispatch(fetchWalletTransactions({ page: 1, limit: 10 }));

        setShowLoadCardModal(false);
        setLoadCardAmount('');
        setSelectedVehicle('');
        alert('Funds loaded to card successfully!');
      } else {
        alert(resultAction.payload || 'Failed to load card');
      }
    } catch (err) {
      console.error('Load card error:', err);
    }
  };

  const quickAmounts = [
    { label: '₦10k', value: '10000' },
    { label: '₦25k', value: '25000' },
    { label: '₦50k', value: '50000' },
    { label: '₦100k', value: '100000' },
    { label: '₦250k', value: '250000' },
    { label: '₦500k', value: '500000' },
  ];


  return (
    <DashboardLayout>
      <PageHeader />

      {/* Wallet Content */}
      <main className='flex-1 overflow-auto py-6 px-10 bg-gray-50'>
        <div className='space-y-6'>
          {/* Wallet Management Header */}
          <div>
            <h2 className='text-xl font-semibold text-gray-900'>Wallet Management</h2>
            <p className='text-sm text-gray-500 mt-1'>Manage your wallet balance and load fuel cards</p>
          </div>

          {/* Available Balance Card */}
          <div className='bg-gradient-to-r from-orange-500 to-orange-600 rounded-xl p-8 text-white shadow-lg'>
            <div className='flex items-start justify-between mb-6'>
              <div className='flex items-center space-x-2'>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                <span className='text-base font-medium'>Available Balance</span>
              </div>
              <div className='text-right'>
                <div className='text-xs opacity-90 mb-1'>This Month</div>
                <div className='text-lg font-bold'>₦{stats.monthlySpending.toLocaleString()}</div>
                <div className='text-xs opacity-90 mt-1'>Total Loaded</div>
              </div>
            </div>
            <div className='text-4xl font-bold mb-6'>
              {isLoading ? '...' : `₦${balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
            </div>
            <div className='flex space-x-3'>
              <button
                onClick={() => setShowAddFundsModal(true)}
                className='bg-white text-orange-500 px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors flex items-center space-x-2'
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span>Add Funds</span>
              </button>
              <button
                onClick={() => setShowLoadCardModal(true)}
                className='bg-white/20 text-white px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/30 transition-colors backdrop-blur-sm'
              >
                Load Card
              </button>
            </div>
          </div>

          {/* Stats Cards */}
          <div className='grid grid-cols-1 md:grid-cols-3 gap-6'>
            <div className='bg-white rounded-xl p-6 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-4'>
                <div className='w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center'>
                  <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                  </svg>
                </div>
                <div>
                  <div className='text-sm text-gray-600 font-medium'>Total Credits</div>
                  <div className='text-2xl font-bold text-gray-900'>₦{stats.totalCredits.toLocaleString()}</div>
                </div>
              </div>
            </div>

            <div className='bg-white rounded-xl p-6 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-4'>
                <div className='w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center'>
                  <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                  </svg>
                </div>
                <div>
                  <div className='text-sm text-gray-600 font-medium'>Total Debits</div>
                  <div className='text-2xl font-bold text-gray-900'>₦{stats.totalDebits.toLocaleString()}</div>
                </div>
              </div>
            </div>

            <div className='bg-white rounded-xl p-6 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-4'>
                <div className='w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center'>
                  <svg className="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                  </svg>
                </div>
                <div>
                  <div className='text-sm text-gray-600 font-medium'>Cards Loaded</div>
                  <div className='text-2xl font-bold text-gray-900'>{stats.cardsLoaded}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Transaction History */}
          <div className='bg-white rounded-xl shadow-sm border border-gray-200'>
            <div className='px-6 py-5 border-b border-gray-200 flex items-center justify-between'>
              <div>
                <h3 className='text-lg font-semibold text-gray-900'>Transaction History</h3>
                <p className='text-sm text-gray-500 mt-1'>Recent wallet transactions</p>
              </div>
              <button
                onClick={() => navigate('/transactions')}
                className='text-sm text-orange-500 font-semibold hover:text-orange-600 transition-colors'
              >
                View All
              </button>
            </div>

            <div className='divide-y divide-gray-100'>
              {isLoading && transactions.length === 0 ? (
                <div className="p-8 text-center text-gray-500">Loading transactions...</div>
              ) : transactions.length === 0 ? (
                <div className="p-8 text-center text-gray-500">No transactions found</div>
              ) : (
                transactions.map((transaction) => (
                  <div key={transaction.id} className='px-6 py-4 hover:bg-gray-50 transition-colors'>
                    <div className='flex items-center justify-between'>
                      <div className='flex items-center space-x-4'>
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${transaction.type === 'credit' ? 'bg-green-100' : 'bg-orange-100'
                          }`}>
                          <svg className={`w-6 h-6 ${transaction.type === 'credit' ? 'text-green-600' : 'text-orange-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={transaction.type === 'credit' ? 'M19 14l-7 7m0 0l-7-7m7 7V3' : 'M5 10l7-7m0 0l7 7m-7-7v18'} />
                          </svg>
                        </div>
                        <div>
                          <div className='text-sm font-semibold text-gray-900'>{transaction.description}</div>
                          <div className='text-xs text-gray-500 flex items-center space-x-1 mt-1'>
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span>{new Date(transaction.createdAt).toLocaleString()}</span>
                          </div>
                        </div>
                      </div>
                      <div className='text-right'>
                        <div className={`text-lg font-bold ${transaction.type === 'credit' ? 'text-green-600' : 'text-orange-600'}`}>
                          {transaction.type === 'credit' ? '+' : '-'}₦{transaction.amount.toLocaleString()}
                        </div>
                        <div className={`text-xs font-medium mt-1 ${transaction.status === 'completed' ? 'text-green-600' :
                          transaction.status === 'pending' ? 'text-orange-500' : 'text-red-500'
                          }`}>
                          {transaction.status}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Add Funds Modal */}
      {showAddFundsModal && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50'>
          <div className='bg-white rounded-lg shadow-xl max-w-md w-full mx-4'>
            {/* Modal Header */}
            <div className='flex items-center justify-between px-6 py-4 border-b border-gray-200'>
              <h3 className='text-lg font-semibold text-gray-900'>Add Funds to Wallet</h3>
              <button
                onClick={() => setShowAddFundsModal(false)}
                className='text-gray-400 hover:text-gray-600 transition-colors'
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Body */}
            <div className='px-6 py-5'>
              <p className='text-sm text-gray-600 mb-5'>
                Choose an amount and payment method to add funds to your wallet
              </p>

              {/* Amount Input */}
              <div className='mb-5'>
                <label className='block text-sm font-medium text-gray-700 mb-2'>
                  Amount (₦)
                </label>
                <input
                  type='text'
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder='Enter amount'
                  className='w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition-all'
                />
              </div>

              {/* Quick Amounts */}
              <div className='mb-5'>
                <label className='block text-sm font-medium text-gray-700 mb-3'>
                  Quick Amounts
                </label>
                <div className='grid grid-cols-3 gap-2'>
                  {quickAmounts.map((quick) => (
                    <button
                      key={quick.value}
                      onClick={() => setAmount(quick.value)}
                      className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-orange-500 transition-colors'
                    >
                      {quick.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment Method */}
              <div className='mb-6'>
                <label className='block text-sm font-medium text-gray-700 mb-2'>
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className='w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition-all bg-white'
                >
                  <option value=''>Select payment method</option>
                  <option value='bank_transfer'>Bank Transfer</option>
                  <option value='card'>Debit/Credit Card</option>
                  <option value='ussd'>USSD</option>
                </select>
              </div>
            </div>

            {/* Modal Footer */}
            <div className='flex items-center justify-end space-x-3 px-6 py-4 bg-gray-50 rounded-b-lg'>
              <button
                onClick={() => setShowAddFundsModal(false)}
                className='px-5 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors'
              >
                Cancel
              </button>
              <button
                onClick={handleAddFunds}
                disabled={!amount || !paymentMethod}
                className='px-5 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-semibold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
              >
                Add Funds
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Load Card Modal */}
      {showLoadCardModal && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50'>
          <div className='bg-white rounded-lg shadow-xl max-w-md w-full mx-4'>
            {/* Modal Header */}
            <div className='flex items-center justify-between px-6 py-4 border-b border-gray-200'>
              <h3 className='text-lg font-semibold text-gray-900'>Load Fuel Card</h3>
              <button
                onClick={() => setShowLoadCardModal(false)}
                className='text-gray-400 hover:text-gray-600 transition-colors'
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Body */}
            <div className='px-6 py-5 space-y-5'>
              <p className='text-sm text-gray-600'>
                Select a vehicle to transfer funds from your wallet to its fuel card
              </p>

              {/* Available Wallet Balance */}
              <div className='bg-gray-50 rounded-lg p-4'>
                <p className='text-xs text-gray-500 mb-1'>Available Wallet Balance</p>
                <p className='text-xl font-bold text-gray-900'>₦{balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
              </div>

              {/* Select Vehicle */}
              <div>
                <label className='block text-sm font-medium text-gray-700 mb-2'>
                  Select Vehicle
                </label>
                <select
                  value={selectedVehicle}
                  onChange={(e) => setSelectedVehicle(e.target.value)}
                  className='w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm'
                >
                  <option value="">Choose a vehicle from your fleet</option>
                  <option value="ABC-123-XY">ABC-123-XY</option>
                  <option value="DEF-456-ZY">DEF-456-ZY</option>
                  <option value="GHI-789-XY">GHI-789-XY</option>
                </select>
              </div>

              {/* Amount to Load */}
              <div>
                <label className='block text-sm font-medium text-gray-700 mb-2'>
                  Amount to Load (₦)
                </label>
                <input
                  type="text"
                  value={loadCardAmount}
                  onChange={(e) => setLoadCardAmount(e.target.value)}
                  placeholder="Enter amount"
                  className='w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm'
                />
              </div>

              {/* Quick Amounts */}
              <div>
                <label className='block text-sm font-medium text-gray-700 mb-2'>
                  Quick Amounts
                </label>
                <div className='grid grid-cols-3 gap-2'>
                  {quickAmounts.map((qa) => (
                    <button
                      key={qa.value}
                      onClick={() => setLoadCardAmount(qa.value)}
                      className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'
                    >
                      {qa.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className='flex items-center justify-end space-x-3 px-6 py-4 bg-gray-50 rounded-b-lg'>
              <button
                onClick={() => setShowLoadCardModal(false)}
                className='px-5 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors'
              >
                Cancel
              </button>
              <button
                onClick={handleLoadCard}
                disabled={!loadCardAmount || !selectedVehicle}
                className='px-5 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-semibold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
              >
                Load Card
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default WalletPage;
