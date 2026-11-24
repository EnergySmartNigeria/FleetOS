import React from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import CardLoadApprovalPanel from '@/components/CardLoadApprovalPanel';
import { useAppDispatch, useAppSelector } from '@/store';
// @ts-expect-error TS6133 - Used in onClick but TS says unused
import { fetchCards, setFilters, requestNewCard, fetchUnassignedCards, fetchCardBalance, clearCardBalance, assignCardToVehicle, blockFuelCard, unblockFuelCard } from '@/store/slices/cardsSlice';
import { fetchWalletBalance, loadCardFromWallet } from '@/store/slices/walletSlice';
import { fetchFleetSummary } from '@/store/slices/vehiclesSlice';
import type { FuelCard } from '@/store/slices/cardsSlice';
import { setFilters as setTxFilters } from '@/store/slices/transactionsSlice';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

const CardsPage: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { cards, unassignedCards, isLoading, filters, cardBalance, isCardBalanceLoading } = useAppSelector((state) => state.cards);
  const { fleetSummary } = useAppSelector((state) => state.vehicles);
  const { user } = useAppSelector((state) => state.auth);
  const { balance } = useAppSelector((state) => state.wallet);
  const [activeTab, setActiveTab] = React.useState<'active' | 'unassigned'>('active');

  // Assignment & Details State
  const [showAssignModal, setShowAssignModal] = React.useState(false);
  const [selectedCardForAssign, setSelectedCardForAssign] = React.useState<FuelCard | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = React.useState('');
  const [showDetailsModal, setShowDetailsModal] = React.useState(false);
  const [selectedCardForDetails, setSelectedCardForDetails] = React.useState<FuelCard | null>(null);

  // Load Funds State
  const [showLoadModal, setShowLoadModal] = React.useState(false);
  const [selectedCardForLoad, setSelectedCardForLoad] = React.useState<FuelCard | null>(null);
  const [loadAmount, setLoadAmount] = React.useState('');
  const [isLoadingAction, setIsLoadingAction] = React.useState(false);

  const countries = [
    { code: 'NG', name: 'Nigeria' },
    { code: 'GH', name: 'Ghana' },
    { code: 'KE', name: 'Kenya' },
    { code: 'ZA', name: 'South Africa' },
    { code: 'UG', name: 'Uganda' },
    { code: 'TZ', name: 'Tanzania' },
  ];

  const nigerianStates = [
    { name: 'Abia', code: 'ABI' },
    { name: 'Adamawa', code: 'ADA' },
    { name: 'Akwa Ibom', code: 'AKW' },
    { name: 'Anambra', code: 'ANA' },
    { name: 'Bauchi', code: 'BAU' },
    { name: 'Bayelsa', code: 'BAY' },
    { name: 'Benue', code: 'BEN' },
    { name: 'Borno', code: 'BOR' },
    { name: 'Cross River', code: 'CRO' },
    { name: 'Delta', code: 'DEL' },
    { name: 'Ebonyi', code: 'EBO' },
    { name: 'Edo', code: 'EDO' },
    { name: 'Ekiti', code: 'EKI' },
    { name: 'Enugu', code: 'ENU' },
    { name: 'FCT', code: 'FCT' },
    { name: 'Gombe', code: 'GOM' },
    { name: 'Imo', code: 'IMO' },
    { name: 'Jigawa', code: 'JIG' },
    { name: 'Kaduna', code: 'KAD' },
    { name: 'Kano', code: 'KAN' },
    { name: 'Katsina', code: 'KAT' },
    { name: 'Kebbi', code: 'KEB' },
    { name: 'Kogi', code: 'KOG' },
    { name: 'Kwara', code: 'KWA' },
    { name: 'Lagos', code: 'LAG' },
    { name: 'Nasarawa', code: 'NAS' },
    { name: 'Niger', code: 'NIG' },
    { name: 'Ogun', code: 'OGU' },
    { name: 'Ondo', code: 'OND' },
    { name: 'Osun', code: 'OSU' },
    { name: 'Oyo', code: 'OYO' },
    { name: 'Plateau', code: 'PLA' },
    { name: 'Rivers', code: 'RIV' },
    { name: 'Sokoto', code: 'SOK' },
    { name: 'Taraba', code: 'TAR' },
    { name: 'Yobe', code: 'YOB' },
    { name: 'Zamfara', code: 'ZAM' }
  ];

  const formatDateToDDMMMYYYY = (dateStr: string) => {
    if (!dateStr) return '';
    // Expected dateStr from <input type="date"> is YYYY-MM-DD
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const [year, monthNum, day] = parts;
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const month = months[parseInt(monthNum, 10) - 1];
    return `${day}-${month}-${year}`;
  };

  React.useEffect(() => {
    dispatch(fetchCards({ page: 1, limit: 100 }));
    dispatch(fetchUnassignedCards());
    dispatch(fetchWalletBalance());
    dispatch(fetchFleetSummary());
  }, [dispatch]);

  const [entriesPerPage, setEntriesPerPage] = React.useState('50');
  const [showRequestModal, setShowRequestModal] = React.useState(false);
  const [requestData, setRequestData] = React.useState({
    firstName: '',
    lastName: '',
    birthDate: '',
    emailAddress: '',
    mobilePhoneNumber: '',
    idType: 1, // Default to Passport
    idValue: '',
    plateNumber: '',
    country: '',
    state: '',
    city: '',
    address1: '',
  });

  // companyId is always derived live from the auth user — no local state needed
  const companyId = (user as any)?.companyId ?? '';

  const handleRequestCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !requestData.firstName || !requestData.lastName || !requestData.idValue || !requestData.plateNumber || !requestData.birthDate || !requestData.emailAddress || !requestData.mobilePhoneNumber || !requestData.country || !requestData.address1) {
      alert('Please fill in all required fields');
      return;
    }

    if (requestData.country === 'NG' && !requestData.state) {
      alert('Please select a state');
      return;
    }

    const payload = {
      companyId: companyId,
      printDetails: {
        firstName: requestData.firstName,
        lastName: requestData.lastName,
        birthDate: formatDateToDDMMMYYYY(requestData.birthDate),
        emailAddress: requestData.emailAddress,
        mobilePhoneNumber: requestData.mobilePhoneNumber,
        idType: Number(requestData.idType),
        idValue: requestData.idValue,
        plateNumber: requestData.plateNumber,
        country: requestData.country,
        stateRegion: requestData.country === 'NG' ? requestData.state : undefined,
        city: requestData.city || undefined,
        address1: requestData.address1,
      }
    };

    console.log('Sending card request:', payload);

    try {
      await dispatch(requestNewCard(payload)).unwrap();

      setShowRequestModal(false);
      setRequestData({
        firstName: '',
        lastName: '',
        birthDate: '',
        emailAddress: '',
        mobilePhoneNumber: '',
        idType: 1,
        idValue: '',
        plateNumber: '',
        country: '',
        state: '',
        city: '',
        address1: '',
      });
      alert('Card request placed successfully!');
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to place card request');
    }
  };

  const handleLoadFunds = async () => {
    if (!selectedCardForLoad?.vehicleId || !loadAmount || isNaN(Number(loadAmount))) return;

    setIsLoadingAction(true);
    try {
      const resultAction = await dispatch(loadCardFromWallet({
        vehicleId: selectedCardForLoad.vehicleId,
        amount: Number(loadAmount)
      }));

      if (loadCardFromWallet.fulfilled.match(resultAction)) {
        setShowLoadModal(false);
        setLoadAmount('');
        setSelectedCardForLoad(null);
        // Refresh data
        dispatch(fetchCards({ page: 1, limit: 100 }));
        dispatch(fetchWalletBalance());
        alert('Funds loaded successfully!');
      } else {
        alert(resultAction.payload as string || 'Failed to load funds');
      }
    } catch (err) {
      console.error('Load funds error:', err);
      alert('An unexpected error occurred');
    } finally {
      setIsLoadingAction(false);
    }
  };

  // @ts-expect-error TS6133 - temporarily unused
  const handleAssignCard = (card: FuelCard) => {
    setSelectedCardForAssign(card);
    setShowAssignModal(true);
  };

  const handleConfirmAssignment = async () => {
    if (!selectedCardForAssign || !selectedVehicleId) return;

    setIsLoadingAction(true);
    try {
      await dispatch(assignCardToVehicle({
        cardId: selectedCardForAssign.id,
        vehicleId: selectedVehicleId
      })).unwrap();

      setShowAssignModal(false);
      setSelectedCardForAssign(null);
      setSelectedVehicleId('');
      alert('Card assigned to vehicle successfully!');
      // Refresh both lists
      dispatch(fetchCards({ page: 1, limit: 100 }));
      dispatch(fetchUnassignedCards());
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to assign card');
    } finally {
      setIsLoadingAction(false);
    }
  };

  const handleToggleCardStatus = async (card: FuelCard) => {
    const isBlocking = card.status !== 'blocked';
    const confirmMsg = isBlocking
      ? `Are you sure you want to block card ${card.cardNumber}?`
      : `Are you sure you want to unblock card ${card.cardNumber}?`;

    if (!confirm(confirmMsg)) return;

    setIsLoadingAction(true);
    try {
      if (isBlocking) {
        await dispatch(blockFuelCard(card.id)).unwrap();
      } else {
        await dispatch(unblockFuelCard(card.id)).unwrap();
      }
      alert(`Card ${isBlocking ? 'blocked' : 'unblocked'} successfully`);
    } catch (err) {
      alert(typeof err === 'string' ? err : `Failed to ${isBlocking ? 'block' : 'unblock'} card`);
    } finally {
      setIsLoadingAction(false);
    }
  };

  const handleViewCardDetails = (card: FuelCard) => {
    setSelectedCardForDetails(card);
    setShowDetailsModal(true);
  };

  const handleViewCardTransactions = (card: FuelCard) => {
    const cid = card.onafriqAccountId || card.id;
    if (cid) {
      dispatch(setTxFilters({ search: cid }));
      navigate('/transactions');
    }
  };

  const handleExportCSV = () => {
    if (cards.length === 0) return;

    const headers = ['Card ID', 'Contract Id', 'Plate Number', 'Balance', 'Status', 'CreatedAt'];
    const rows = cards.map(c => [
      c.cardReference || c.id,
      c.metadata?.contractId || 'N/A',
      resolveCardPlate(c) || 'N/A',
      c.balance,
      c.status,
      c.createdAt
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `fuel_cards_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Helper to resolve attached vehicle plate number
  const resolveCardPlate = (card: any) => {
    if (card?.vehiclePlateNumber) return card.vehiclePlateNumber;
    const fromFleet = fleetSummary?.find(v => 
      (card?.id && v.cardId === card.id) || 
      (card?.cardReference && v.cardReference === card.cardReference) ||
      (card?.vehicleId && (v.vehicleId === card.vehicleId || (v as any).id === card.vehicleId))
    );
    if (fromFleet?.plateNumber) return fromFleet.plateNumber;
    return null;
  };

  const isCardAssigned = (c: FuelCard) => {
    if (c.vehicleId) return true;
    if (fleetSummary?.some(v => (c.id && v.cardId === c.id) || (c.cardReference && v.cardReference === c.cardReference))) return true;
    return false;
  };

  // Since fetchCards now returns ALL company cards, split them locally
  const assignedCards = cards.filter(c => isCardAssigned(c));
  const unassignedFromCards = cards.filter(c => !isCardAssigned(c));
  // Merge with separately fetched unassignedCards, deduping by id
  const allUnassignedIds = new Set(unassignedFromCards.map(c => c.id));
  const mergedUnassigned = [
    ...unassignedFromCards,
    ...unassignedCards.filter(c => !allUnassignedIds.has(c.id)),
  ];

  const filteredCards = assignedCards.filter(card =>
    (card.cardNumber?.toLowerCase().includes(filters.search.toLowerCase())) ||
    (card.id?.toLowerCase().includes(filters.search.toLowerCase())) ||
    (card.cardReference?.toLowerCase().includes(filters.search.toLowerCase()))
  );

  const totalVehicles = assignedCards.length;
  const activeCardsCount = cards.filter(c => c.status?.toLowerCase() === 'active' || !!c.activatedAt).length;


  return (
    <DashboardLayout>
      <PageHeader />

      <main className='flex-1 overflow-auto py-6 px-10 bg-gray-50'>
        <div className='max-w-full mx-auto space-y-8'>
          {/* Page Header */}
          <div className='flex items-center justify-between'>
            <div>
              <h2 className='text-3xl font-extrabold text-gray-900 tracking-tight'>Cards</h2>
              <p className='text-base text-gray-500 mt-1 font-medium'>Manage fuel cards and monitor usage</p>
            </div>
            <div className='flex items-center space-x-3'>
              <a
                href="https://cards.onafriqpartners.com/Visa/MerchantLite/LoadAuthApprove.aspx"
                target="_blank"
                rel="noopener noreferrer"
                className='px-6 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all shadow-sm flex items-center space-x-2'
              >
                <svg className="w-4 h-4 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>Self load</span>
              </a>
              <button
                onClick={() => setShowRequestModal(true)}
                className='px-6 py-2.5 bg-orange-500 text-white rounded-xl text-sm font-bold hover:bg-orange-600 transition-all shadow-lg shadow-orange-500/30 flex items-center space-x-2'
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span>Request New Card</span>
              </button>
            </div>
          </div>

          {/* Stats & Tabs Group */}
          <div className='flex flex-col md:flex-row gap-6 items-start'>
            <div className='flex-1 grid grid-cols-3 gap-4 w-full'>
              <div className='bg-white rounded-2xl p-5 border border-gray-200 shadow-sm'>
                <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Total Cards</p>
                <p className='text-2xl font-black text-gray-900'>{cards.length || (totalVehicles + mergedUnassigned.length)}</p>
              </div>
              <div className='bg-white rounded-2xl p-5 border border-gray-200 shadow-sm'>
                <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Active</p>
                <p className='text-2xl font-black text-green-600'>{activeCardsCount}</p>
              </div>
              <div className='bg-white rounded-2xl p-5 border border-gray-200 shadow-sm'>
                <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Unassigned</p>
                <p className='text-2xl font-black text-orange-500'>{mergedUnassigned.length}</p>
              </div>
            </div>

            <div className='bg-gray-200/50 p-1.5 rounded-2xl flex items-center self-stretch md:self-auto min-w-[320px]'>
              <button
                onClick={() => setActiveTab('active')}
                className={`flex-1 px-6 py-2.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'active' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Assigned Cards ({totalVehicles})
              </button>
              <button
                onClick={() => setActiveTab('unassigned')}
                className={`flex-1 px-6 py-2.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'unassigned' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Unassigned ({mergedUnassigned.length})
              </button>
            </div>
          </div>

          {/* Card Portfolio Analytics */}
          {(() => {
            const allCardsList = cards || [];
            const totalBalance = allCardsList.reduce((sum, c) => sum + (Number(c.balance) || 0), 0);
            const totalUsedToday = allCardsList.reduce((sum, c) => sum + (Number(c.usedToday) || 0), 0);
            const avgBalance = allCardsList.length > 0 ? totalBalance / allCardsList.length : 0;
            const lowBalanceCards = allCardsList.filter((c) => {
              const st = (c.status || '').toLowerCase();
              return (st === 'active' || !!c.activatedAt) && (Number(c.balance) || 0) < 50000;
            });

            const barData = [...allCardsList]
              .sort((a, b) => (Number(b.usedToday) || 0) - (Number(a.usedToday) || 0) || (Number(b.balance) || 0) - (Number(a.balance) || 0))
              .slice(0, 8)
              .map((c) => ({
                name: c.vehiclePlateNumber || (c.cardReference ? `CID ${c.cardReference.slice(-4)}` : 'Card'),
                balance: Math.round(Number(c.balance) || 0),
                usedToday: Math.round(Number(c.usedToday) || 0),
              }));

            const inactiveCount = Math.max(0, allCardsList.length - activeCardsCount);
            const assignedActiveCount = Math.max(0, totalVehicles);
            const unassignedCount = Math.max(0, mergedUnassigned.length);
            const pieData = [
              { name: 'Assigned', value: assignedActiveCount, color: '#22C55E' },
              { name: 'Unassigned', value: unassignedCount, color: '#F97316' },
              { name: 'Inactive / Other', value: inactiveCount, color: '#94A3B8' },
            ].filter((d) => d.value > 0);

            return (
              <div className='space-y-4'>
                {/* Insight Strip */}
                <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'>
                  <div className='bg-white rounded-2xl p-4 border border-gray-200 shadow-sm'>
                    <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Total Card Liquidity</p>
                    <p className='text-xl font-black text-gray-900'>₦{totalBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    <p className='text-xs text-gray-500 mt-1'>Across {allCardsList.length} fleet cards</p>
                  </div>
                  <div className='bg-white rounded-2xl p-4 border border-gray-200 shadow-sm'>
                    <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Total Used Today</p>
                    <p className='text-xl font-black text-orange-600'>₦{totalUsedToday.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    <p className='text-xs text-gray-500 mt-1'>Settled card spend today</p>
                  </div>
                  <div className='bg-white rounded-2xl p-4 border border-gray-200 shadow-sm'>
                    <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Avg Balance / Card</p>
                    <p className='text-xl font-black text-blue-600'>₦{avgBalance.toLocaleString(undefined, { maximumFractionDigits: 0 })}</p>
                    <p className='text-xs text-gray-500 mt-1'>Portfolio average</p>
                  </div>
                  <div className='bg-white rounded-2xl p-4 border border-gray-200 shadow-sm'>
                    <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Low Balance (&lt;₦50k)</p>
                    <p className={`text-xl font-black ${lowBalanceCards.length > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                      {lowBalanceCards.length} {lowBalanceCards.length === 1 ? 'card' : 'cards'}
                    </p>
                    <p className='text-xs text-gray-500 mt-1'>
                      {lowBalanceCards.length > 0 ? 'Consider topping up soon' : 'All active cards funded'}
                    </p>
                  </div>
                </div>

                {/* Charts Grid */}
                <div className='grid grid-cols-1 lg:grid-cols-3 gap-6'>
                  <div className='lg:col-span-2 bg-white rounded-2xl p-5 border border-gray-200 shadow-sm'>
                    <div className='flex items-center justify-between mb-4'>
                      <div>
                        <h3 className='text-base font-bold text-gray-900'>Top Cards: Balance vs. Used Today</h3>
                        <p className='text-xs text-gray-500'>Ranked by today&apos;s spend &amp; available balance</p>
                      </div>
                    </div>
                    {barData.length === 0 ? (
                      <div className='h-60 flex items-center justify-center text-sm text-gray-400'>No card data available</div>
                    ) : (
                      <div className='h-60 w-full'>
                        <ResponsiveContainer width='100%' height='100%'>
                          <BarChart data={barData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                            <XAxis dataKey='name' axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
                            <YAxis
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 11, fill: '#6B7280' }}
                              width={60}
                              tickFormatter={(v: number) =>
                                v >= 1_000_000 ? `₦${(v / 1_000_000).toFixed(1)}M` : v >= 1_000 ? `₦${(v / 1_000).toFixed(0)}k` : `₦${v}`
                              }
                            />
                            <Tooltip
                              contentStyle={{ borderRadius: '0.5rem', borderColor: '#E5E7EB', fontSize: '12px' }}
                              formatter={(val: any, name: any) => [`₦${Number(val).toLocaleString()}`, String(name)]}
                            />
                            <Legend verticalAlign='bottom' height={24} wrapperStyle={{ fontSize: '12px' }} />
                            <Bar dataKey='balance' name='Balance' fill='#3B82F6' radius={[4, 4, 0, 0]} />
                            <Bar dataKey='usedToday' name='Used Today' fill='#F97316' radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  <div className='bg-white rounded-2xl p-5 border border-gray-200 shadow-sm flex flex-col'>
                    <div className='mb-2'>
                      <h3 className='text-base font-bold text-gray-900'>Card Allocation</h3>
                      <p className='text-xs text-gray-500'>Assigned vs. unassigned breakdown</p>
                    </div>
                    {pieData.length === 0 ? (
                      <div className='h-60 flex items-center justify-center text-sm text-gray-400'>No card data available</div>
                    ) : (
                      <div className='h-60 w-full'>
                        <ResponsiveContainer width='100%' height='100%'>
                          <PieChart>
                            <Pie
                              data={pieData}
                              dataKey='value'
                              nameKey='name'
                              cx='50%'
                              cy='45%'
                              innerRadius={48}
                              outerRadius={76}
                              paddingAngle={3}
                            >
                              {pieData.map((entry, idx) => (
                                <Cell key={idx} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip formatter={(val: any, name: any) => [`${val} cards`, String(name)]} />
                            <Legend verticalAlign='bottom' height={36} wrapperStyle={{ fontSize: '12px' }} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 3-Level Approval / Direct Card Load Module */}
          <CardLoadApprovalPanel
            cards={cards}
            walletBalance={Number(balance || 0)}
            onBatchExecuted={() => {
              dispatch(fetchCards({ page: 1, limit: 100 }));
              dispatch(fetchWalletBalance());
            }}
          />

          <AnimatePresence mode='wait'>
            {activeTab === 'active' ? (
              <motion.div
                key="assigned"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
              >
                <div className='bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden'>
                  <div className='px-6 py-4 border-b border-gray-100'>
                    <div className='flex items-center justify-between mb-4'>
                      <h3 className='text-lg font-bold text-gray-900'>Assigned Fuel Cards</h3>
                      <div className='flex items-center space-x-3'>
                        <select
                          value={entriesPerPage}
                          onChange={(e) => setEntriesPerPage(e.target.value)}
                          className='px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-orange-500 outline-none'
                        >
                          <option value="10">10</option>
                          <option value="25">25</option>
                          <option value="50">50</option>
                          <option value="100">100</option>
                        </select>
                        <button
                          onClick={() => window.print()}
                          className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors'
                        >
                          Print
                        </button>
                        <button
                          onClick={handleExportCSV}
                          className='px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-bold hover:bg-orange-600 transition-colors'
                        >
                          CSV
                        </button>
                      </div>
                    </div>
                    <div className='relative'>
                      <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                      <input
                        type="text"
                        value={filters.search}
                        onChange={(e) => dispatch(setFilters({ search: e.target.value }))}
                        placeholder="Search assigned cards..."
                        className='w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition-all'
                      />
                    </div>
                  </div>
                  <div className='overflow-x-auto'>
                    <table className='w-full'>
                      <thead className='bg-gray-50/50 border-b border-gray-100'>
                        <tr>
                          <th className='px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest'>CARD ID</th>
                          <th className='px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest'>VEHICLE NO.</th>
                          <th className='px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest'>CONTRACT ID</th>
                          <th className='px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest'>BALANCE</th>
                          <th className='px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest'>USED TODAY</th>
                          <th className='px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest'>STATUS</th>
                          <th className='px-6 py-4 text-left text-[10px] font-bold text-gray-400 uppercase tracking-widest'>ACTION</th>
                        </tr>
                      </thead>
                      <tbody className='bg-white divide-y divide-gray-50'>
                        {isLoading && filteredCards.length === 0 ? (
                          <tr><td colSpan={7} className="px-6 py-12 text-center text-gray-500 font-medium">Loading cards...</td></tr>
                        ) : filteredCards.length === 0 ? (
                          <tr><td colSpan={7} className="px-6 py-12 text-center text-gray-500 font-medium">No cards found</td></tr>
                        ) : (
                          filteredCards.map((card, index) => (
                            <tr key={index} className='hover:bg-gray-50/50 transition-colors'>
                              <td className='px-6 py-4 whitespace-nowrap'>
                                <div className='text-sm font-bold text-gray-900'>{card.cardReference || 'N/A'}</div>
                                <div className='text-[10px] font-bold text-gray-400 uppercase'>{card.cardType}</div>
                              </td>
                              <td className='px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-600'>{resolveCardPlate(card) || 'Unassigned'}</td>
                              <td className='px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-600'>{card.metadata?.contractId || 'N/A'}</td>
                              <td className='px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900'>₦{card.balance.toLocaleString()}</td>
                              <td className='px-6 py-4 whitespace-nowrap text-sm font-bold text-orange-600'>₦{card.usedToday.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                              <td className='px-6 py-4 whitespace-nowrap'>
                                <span className={`inline-flex px-3 py-1 text-[10px] font-bold rounded-full uppercase tracking-wider ${(card.status?.toLowerCase() === 'active' || !!card.activatedAt)
                                  ? 'bg-green-100 text-green-700'
                                  : card.status?.toLowerCase() === 'pending'
                                    ? 'bg-yellow-100 text-yellow-700'
                                    : 'bg-red-100 text-red-700'
                                  }`}>
                                  {(card.status?.toLowerCase() === 'pending' && !!card.activatedAt) ? 'active' : card.status}
                                </span>
                              </td>
                              <td className='px-6 py-4 whitespace-nowrap'>
                                <div className='flex items-center space-x-2'>
                                  <button
                                    onClick={() => handleViewCardTransactions(card)}
                                    className='px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors'
                                  >
                                    View Transactions
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="unassigned"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'>
                  {isLoading && mergedUnassigned.length === 0 ? (
                    Array(6).fill(0).map((_, i) => <div key={i} className='h-48 bg-white rounded-2xl border border-gray-100 animate-pulse shadow-sm'></div>)
                  ) : mergedUnassigned.length === 0 ? (
                    <div className='col-span-full py-20 flex flex-col items-center justify-center bg-white rounded-3xl border-2 border-dashed border-gray-200'>
                      <div className='w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-4'>
                        <svg className="w-10 h-10 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
                      </div>
                      <h3 className='text-xl font-bold text-gray-900'>No unassigned cards</h3>
                      <p className='text-gray-500 mt-1 font-medium'>All cards are currently active and assigned to vehicles.</p>
                    </div>
                  ) : (
                    mergedUnassigned.map((card, index) => (
                      <motion.div
                        key={card.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: index * 0.05 }}
                        className='group relative bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-xl hover:border-orange-200 transition-all duration-300 overflow-hidden text-left'
                      >
                        <div className='absolute top-0 left-0 w-1 h-full bg-orange-500 opacity-0 group-hover:opacity-100 transition-opacity'></div>
                        <div className='p-6'>
                          <div className='flex justify-between items-start mb-6'>
                            <div className='w-12 h-8 bg-gray-900 rounded flex items-center justify-center text-white text-[10px] font-bold tracking-widest'>FUEL</div>
                            <div className='px-3 py-1 bg-orange-50 text-orange-600 rounded-full text-[10px] font-bold uppercase tracking-wider'>{card.status}</div>
                          </div>
                          <div className='space-y-4 text-left'>
                            <div>
                              <div className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1 text-left'>Reference</div>
                              <div className='text-sm font-bold text-gray-900'>{card.cardReference || 'ESN-REF-PENDING'}</div>
                            </div>
                            <div>
                              <div className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1 text-left'>Card Number</div>
                              <div className='text-lg font-mono font-bold text-gray-900 tracking-wider'>{card.cardNumber}</div>
                            </div>
                          </div>
                          <div className='mt-8 flex items-center gap-3'>
                            <button
                              onClick={() => handleViewCardDetails(card)}
                              className='flex-1 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-2'
                            >
                              <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                              View Details
                            </button>
                          </div>
                        </div>
                        <div className='px-6 py-3 bg-gray-50 border-t border-gray-100 flex justify-between items-center opacity-60'>
                          <span className='text-[10px] font-bold text-gray-500 uppercase tracking-tight font-medium'>Created: {new Date(card.createdAt).toLocaleDateString()}</span>
                          <div className='flex -space-x-1'>
                            <div className='w-4 h-4 rounded-full bg-orange-400 border border-white'></div>
                            <div className='w-4 h-4 rounded-full bg-blue-400 border border-white'></div>
                          </div>
                        </div>
                      </motion.div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Request Card Modal */}
      {showRequestModal && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 font-sans'>
          <div className='bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-slide-up'>
            <div className='px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50'>
              <h3 className='text-lg font-bold text-gray-900'>Request New Card</h3>
              <button onClick={() => setShowRequestModal(false)} className='text-gray-400 hover:text-gray-600 transition-colors'>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <form onSubmit={handleRequestCard} className='p-6 space-y-4 text-left max-h-[70vh] overflow-y-auto'>
              <div className='grid grid-cols-2 gap-4'>
                <div>
                  <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>First Name</label>
                  <input type='text' required value={requestData.firstName} onChange={(e) => setRequestData({ ...requestData, firstName: e.target.value })} placeholder='e.g. John' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm' />
                </div>
                <div>
                  <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>Last Name</label>
                  <input type='text' required value={requestData.lastName} onChange={(e) => setRequestData({ ...requestData, lastName: e.target.value })} placeholder='e.g. Doe' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm' />
                </div>
              </div>
              <div className='grid grid-cols-2 gap-4'>
                <div>
                  <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>Birth Date</label>
                  <input
                    type='date'
                    required
                    value={requestData.birthDate}
                    onChange={(e) => setRequestData({ ...requestData, birthDate: e.target.value })}
                    className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-mono'
                  />
                </div>
                <div>
                  <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>Mobile Number</label>
                  <input type='tel' required value={requestData.mobilePhoneNumber} onChange={(e) => setRequestData({ ...requestData, mobilePhoneNumber: e.target.value })} placeholder='e.g. +234...' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm' />
                </div>
              </div>
              <div>
                <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>Email Address</label>
                <input type='email' required value={requestData.emailAddress} onChange={(e) => setRequestData({ ...requestData, emailAddress: e.target.value })} placeholder='e.g. john.doe@example.com' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm' />
              </div>
              <div className='grid grid-cols-2 gap-4'>
                <div>
                  <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>ID Type</label>
                  <select
                    value={requestData.idType}
                    onChange={(e) => setRequestData({ ...requestData, idType: Number(e.target.value) })}
                    className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm'
                  >
                    <option value={1}>Passport</option>
                    <option value={2}>National ID</option>
                    <option value={3}>Driver's License</option>
                    <option value={4}>Other</option>
                  </select>
                </div>
                <div>
                  <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>ID Value</label>
                  <input type='text' required value={requestData.idValue} onChange={(e) => setRequestData({ ...requestData, idValue: e.target.value.toUpperCase() })} placeholder='e.g. A12345678' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-mono' />
                </div>
              </div>
              <div>
                <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>Plate Number</label>
                <input type='text' required value={requestData.plateNumber} onChange={(e) => setRequestData({ ...requestData, plateNumber: e.target.value.toUpperCase() })} placeholder='e.g. LND-123-AB' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-mono' />
              </div>
              <div>
                <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>Address</label>
                <input type='text' required value={requestData.address1} onChange={(e) => setRequestData({ ...requestData, address1: e.target.value })} placeholder='e.g. 123 Main St' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm' />
              </div>
              <div className='grid grid-cols-2 gap-4'>
                <div>
                  <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>Country</label>
                  <select
                    required
                    value={requestData.country}
                    onChange={(e) => setRequestData({ ...requestData, country: e.target.value, state: '', city: '' })}
                    className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm'
                  >
                    <option value="">Select Country</option>
                    {countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
                  </select>
                </div>
                {requestData.country === 'NG' ? (
                  <div>
                    <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>State</label>
                    <select
                      required
                      value={requestData.state}
                      onChange={(e) => setRequestData({ ...requestData, state: e.target.value })}
                      className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm'
                    >
                      <option value="">Select State</option>
                      {nigerianStates.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>City</label>
                    <input type='text' value={requestData.city} onChange={(e) => setRequestData({ ...requestData, city: e.target.value })} placeholder='e.g. Accra' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm' />
                  </div>
                )}
              </div>
              {requestData.country === 'NG' && requestData.state && (
                <div>
                  <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1 text-left'>City</label>
                  <input type='text' required value={requestData.city} onChange={(e) => setRequestData({ ...requestData, city: e.target.value })} placeholder='e.g. Ikeja' className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm' />
                </div>
              )}
              <div className='pt-2 flex gap-3'>
                <button type='button' onClick={() => setShowRequestModal(false)} className='flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-bold hover:bg-gray-50 transition-colors'>Cancel</button>
                <button type='submit' className='flex-1 px-4 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-bold hover:bg-orange-600 transition-colors shadow-lg shadow-orange-500/30'>Submit Request</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Load Funds Modal */}
      {showLoadModal && selectedCardForLoad && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4'>
          <div className='bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden'>
            <div className='px-6 py-4 border-b border-gray-100 flex items-center justify-between'>
              <h3 className='text-lg font-bold text-gray-900'>Load Funds to Card</h3>
              <button onClick={() => setShowLoadModal(false)} className='text-gray-400 hover:text-gray-600'>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className='p-6 space-y-4'>
              <div className='bg-orange-50 rounded-xl p-4 border border-orange-100'>
                <div className='flex justify-between items-center mb-2'>
                  <span className='text-xs font-bold text-orange-600 uppercase tracking-wider'>Selected Card</span>
                  <span className='text-xs font-mono font-bold text-orange-700'>{selectedCardForLoad.cardNumber}</span>
                </div>
                <div className='flex justify-between items-center mb-2'>
                  <span className='text-xs font-bold text-orange-600 uppercase tracking-wider'>Wallet Balance</span>
                  <span className='text-sm font-black text-orange-900'>₦{balance.toLocaleString()}</span>
                </div>
                <div className='flex justify-between items-center'>
                  <span className='text-xs font-bold text-orange-600 uppercase tracking-wider'>Card Balance</span>
                  {isCardBalanceLoading ? (
                    <span className='text-xs text-orange-400 animate-pulse'>Fetching...</span>
                  ) : cardBalance !== null ? (
                    <span className='text-sm font-black text-orange-900'>₦{cardBalance.toLocaleString()}</span>
                  ) : (
                    <span className='text-xs text-orange-400'>—</span>
                  )}
                </div>
              </div>

              <div>
                <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2'>Amount to Load (₦)</label>
                <input
                  type='text'
                  value={loadAmount}
                  onChange={(e) => setLoadAmount(e.target.value)}
                  placeholder='Enter amount'
                  className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-lg font-bold'
                />
              </div>

              <div className='grid grid-cols-3 gap-2'>
                {['5000', '10000', '25000', '50000', '100000', '250000'].map(amt => (
                  <button
                    key={amt}
                    onClick={() => setLoadAmount(amt)}
                    className='py-2 px-1 border border-gray-200 rounded-lg text-xs font-bold text-gray-600 hover:border-orange-500 hover:text-orange-600 transition-colors'
                  >
                    ₦{(parseInt(amt) / 1000)}k
                  </button>
                ))}
              </div>

              <div className='pt-4 flex gap-3'>
                <button
                  onClick={() => setShowLoadModal(false)}
                  className='flex-1 px-4 py-3 border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors'
                >
                  Cancel
                </button>
                <button
                  onClick={handleLoadFunds}
                  disabled={isLoadingAction || !loadAmount || isNaN(Number(loadAmount)) || Number(loadAmount) > balance}
                  className='flex-1 px-4 py-3 bg-orange-500 text-white rounded-xl text-sm font-bold hover:bg-orange-600 transition-colors shadow-lg shadow-orange-500/30 disabled:opacity-50 disabled:cursor-not-allowed'
                >
                  {isLoadingAction ? 'Loading...' : 'Confirm Load'}
                </button>
              </div>
              {Number(loadAmount) > balance && (
                <p className='text-[10px] text-red-500 font-bold text-center'>Insufficient wallet balance</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Vehicle Selection Modal */}
      {showAssignModal && selectedCardForAssign && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4'>
          <div className='bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden animate-slide-up'>
            <div className='px-6 py-4 border-b border-gray-100 flex items-center justify-between'>
              <h3 className='text-lg font-bold text-gray-900'>Assign Card to Vehicle</h3>
              <button onClick={() => { setShowAssignModal(false); setSelectedCardForAssign(null); setSelectedVehicleId(''); }} className='text-gray-400 hover:text-gray-600'>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className='p-6 space-y-4'>
              <div className='bg-blue-50 rounded-xl p-4 border border-blue-100'>
                <p className='text-xs font-bold text-blue-600 uppercase tracking-wider mb-1'>Selected Card</p>
                <p className='text-sm font-mono font-bold text-blue-900'>{selectedCardForAssign.cardNumber}</p>
                <p className='text-[10px] text-blue-500 font-medium'>Ref: {selectedCardForAssign.cardReference || 'N/A'}</p>
              </div>

              <div>
                <label className='block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2'>Select Vehicle</label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                >
                  <option value="">Choose a vehicle...</option>
                  {fleetSummary
                    .filter(v => !v.cardId && !v.cardReference)
                    .map(v => (
                      <option key={v.vehicleId} value={v.vehicleId}>
                        {v.plateNumber} — {v.make} {v.model}
                      </option>
                    ))}
                </select>
                {fleetSummary.filter(v => !v.cardId && !v.cardReference).length === 0 && (
                  <p className='mt-2 text-[10px] text-red-500 font-bold'>No unassigned vehicles available. Please add a vehicle first.</p>
                )}
              </div>

              <div className='pt-4 flex gap-3'>
                <button
                  onClick={() => { setShowAssignModal(false); setSelectedCardForAssign(null); setSelectedVehicleId(''); }}
                  className='flex-1 px-4 py-3 border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors'
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmAssignment}
                  disabled={isLoadingAction || !selectedVehicleId}
                  className='flex-1 px-4 py-3 bg-orange-500 text-white rounded-xl text-sm font-bold hover:bg-orange-600 transition-colors shadow-lg shadow-orange-500/30 disabled:opacity-50 disabled:cursor-not-allowed'
                >
                  {isLoadingAction ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Card Details Modal */}
      {showDetailsModal && selectedCardForDetails && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4'>
          <div className='bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden animate-slide-up'>
            <div className='px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50'>
              <h3 className='text-lg font-bold text-gray-900'>Fuel Card Details</h3>
              <button onClick={() => { setShowDetailsModal(false); setSelectedCardForDetails(null); }} className='text-gray-400 hover:text-gray-600'>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className='p-8 space-y-6'>
              {/* Card Visualization */}
              <div className='relative h-48 bg-gradient-to-br from-gray-900 to-black rounded-2xl p-6 text-white shadow-2xl overflow-hidden group'>
                <div className='absolute top-0 right-0 w-32 h-32 bg-orange-500/10 rounded-full -mr-16 -mt-16 blur-3xl'></div>
                <div className='relative flex justify-between items-start'>
                  <div className='w-12 h-8 bg-gray-800 rounded flex items-center justify-center text-[10px] font-bold tracking-widest'>FUEL</div>
                  <div className='flex -space-x-2'>
                    <div className='w-8 h-8 rounded-full bg-orange-500/80'></div>
                    <div className='w-8 h-8 rounded-full bg-blue-500/80'></div>
                  </div>
                </div>
                <div className='mt-8'>
                  <p className='text-2xl font-mono tracking-widest font-bold'>{selectedCardForDetails.cardNumber}</p>
                </div>
                <div className='mt-auto flex justify-between items-end'>
                  <div>
                    <p className='text-[8px] uppercase tracking-widest text-gray-400 mb-1'>Card Reference</p>
                    <p className='text-sm font-bold'>{selectedCardForDetails.cardReference || 'ESN-000-000'}</p>
                  </div>
                  <div className='text-right'>
                    <p className='text-[8px] uppercase tracking-widest text-gray-400 mb-1'>Balance</p>
                    <p className='text-lg font-black text-orange-400'>₦{selectedCardForDetails.balance.toLocaleString()}</p>
                  </div>
                </div>
              </div>

              {/* Stats Grid */}
              <div className='grid grid-cols-2 gap-4'>
                <div className='bg-gray-50 rounded-xl p-4 border border-gray-100'>
                  <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Used Today</p>
                  <p className='text-lg font-black text-gray-900'>₦{selectedCardForDetails.usedToday.toLocaleString()}</p>
                </div>
                <div className='bg-gray-50 rounded-xl p-4 border border-gray-100'>
                  <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1'>Daily Limit</p>
                  <p className='text-lg font-black text-gray-900'>₦{selectedCardForDetails.dailyLimit.toLocaleString()}</p>
                </div>
              </div>

              {/* Status & Info */}
              <div className='space-y-3'>
                <div className='flex justify-between items-center py-2 border-b border-gray-50'>
                  <span className='text-xs font-bold text-gray-400 uppercase tracking-widest'>Status</span>
                  <span className={`px-3 py-1 text-[10px] font-bold rounded-full uppercase ${selectedCardForDetails.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {selectedCardForDetails.status}
                  </span>
                </div>
                <div className='flex justify-between items-center py-2 border-b border-gray-50'>
                  <span className='text-xs font-bold text-gray-400 uppercase tracking-widest'>Assigned Vehicle</span>
                  <span className='text-sm font-bold text-gray-700'>{resolveCardPlate(selectedCardForDetails) || 'Not Assigned'}</span>
                </div>
                <div className='flex justify-between items-center py-2 border-b border-gray-50'>
                  <span className='text-xs font-bold text-gray-400 uppercase tracking-widest'>Created At</span>
                  <span className='text-sm font-bold text-gray-700'>{new Date(selectedCardForDetails.createdAt).toLocaleDateString()}</span>
                </div>
              </div>

              {/* Actions */}
              <div className='pt-4 flex gap-3'>
                {/* {selectedCardForDetails.vehicleId && (
                  <button
                    onClick={() => {
                      setShowDetailsModal(false);
                      setSelectedCardForLoad(selectedCardForDetails);
                      setShowLoadModal(true);
                    }}
                    className='flex-1 py-3 bg-orange-500 text-white rounded-xl text-sm font-bold hover:bg-orange-600 transition-colors shadow-lg shadow-orange-500/30'
                  >
                    Load Funds
                  </button>
                )} */}
                <button
                  onClick={() => {
                    setShowDetailsModal(false);
                    handleToggleCardStatus(selectedCardForDetails);
                  }}
                  className={`flex-1 py-3 bg-white border border-gray-200 rounded-xl text-sm font-bold transition-colors ${selectedCardForDetails.status === 'blocked' ? 'text-green-600 hover:bg-green-50' : 'text-red-600 hover:bg-red-50'}`}
                >
                  {selectedCardForDetails.status === 'blocked' ? 'Unblock Card' : 'Block Card'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default CardsPage;
