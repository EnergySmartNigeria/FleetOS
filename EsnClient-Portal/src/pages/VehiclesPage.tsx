import React, { useEffect } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import FleetTcoCalculatorCard from '@/components/tools/FleetTcoCalculatorCard';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFleetSummary, adminCreateVehicle, updateVehicle, swapVehicleCard, deleteVehicle } from '@/store/slices/vehiclesSlice';
import { fetchUnassignedCards, unassignCardFromVehicle } from '@/store/slices/cardsSlice';
import { motion, AnimatePresence } from 'framer-motion';
import { CarManufacturers } from '@/constants/carManufacturers';
import { isFleetOsLiteMode } from '@/utils/platformMode';
import { useNavigate } from 'react-router-dom';

const VehiclesPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { fleetSummary, isLoading, adminIsLoading, error } = useAppSelector((state) => state.vehicles);
  const { unassignedCards } = useAppSelector((state) => state.cards);
  const { user } = useAppSelector((state) => state.auth);
  const isFleetOsLite = isFleetOsLiteMode(user);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [showEditModal, setShowEditModal] = React.useState(false);
  const [editingVehicleId, setEditingVehicleId] = React.useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = React.useState<string>('');
  const [originalCardId, setOriginalCardId] = React.useState<string>('');
  const [formData, setFormData] = React.useState({
    imei: '',
    plateNumber: '',
    cardId: '',
    make: '',
    model: '',
    year: new Date().getFullYear(),
    vin: '',
    contractId: '',
    department: '',
    assignedDriver: '',
    tankCapacity: 0,
    baseOdometer: 0,
    baseFuelLevel: '' as string | number,
  });
  const [customMake, setCustomMake] = React.useState('');
  const [customModel, setCustomModel] = React.useState('');

  const manufacturers = Object.keys(CarManufacturers);
  const models = formData.make && CarManufacturers[formData.make] ? CarManufacturers[formData.make] : [];
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: currentYear - 1979 }, (_, i) => currentYear - i);

  useEffect(() => {
    dispatch(fetchFleetSummary());
    if (!isFleetOsLite) {
      dispatch(fetchUnassignedCards());
    }

    const interval = setInterval(() => {
      dispatch(fetchFleetSummary());
    }, 30000);

    return () => clearInterval(interval);
  }, [dispatch, isFleetOsLite]);

  const getRemainingLitres = (v: any): number => {
    const hasIot =
      (v.imei && String(v.imei).trim() !== '') ||
      (v.cameraImei && String(v.cameraImei).trim() !== '');
    if (v.remainingFuel != null && Number(v.remainingFuel) > 0) {
      return Number(v.remainingFuel);
    }
    const pct = v.fuelLevel ?? v.remainingFuelPercentage;
    if (pct != null && Number(pct) > 0 && (hasIot || v.remainingFuel != null || v.fuelLevel != null)) {
      const capacity = Number(v.tankCapacity) > 0 ? Number(v.tankCapacity) : 70;
      return (Number(pct) / 100) * capacity;
    }
    return 0;
  };

  const filteredVehicles = fleetSummary.filter(vehicle =>
    (vehicle.plateNumber || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (vehicle.cardReference || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (vehicle.assignedDriver || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (vehicle.department || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const fmt = (n: number | null | undefined) => n != null ? `₦${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.cardId) {
      alert('Please select a fuel card');
      return;
    }

    try {
      const finalMake = formData.make === 'Others' ? customMake : formData.make;
      const finalModel = formData.model === 'Custom Model' ? customModel : formData.model;

      await dispatch(adminCreateVehicle({
        ...(formData.imei?.trim() ? { imei: formData.imei.trim() } : {}),
        companyId: user?.companyId ?? '',
        cardId: formData.cardId,
        plateNumber: formData.plateNumber,
        make: finalMake,
        model: finalModel,
        year: Number(formData.year),
        vin: formData.vin,
        contractId: formData.contractId,
        department: formData.department,
        assignedDriver: formData.assignedDriver,
        tankCapacity: Number(formData.tankCapacity),
        baseOdometer: Number(formData.baseOdometer),
        ...(formData.baseFuelLevel !== '' && formData.baseFuelLevel != null
          ? { baseFuelLevel: Number(formData.baseFuelLevel) }
          : {}),
      })).unwrap();
      setShowAddModal(false);
      setFormData({
        imei: '',
        plateNumber: '',
        cardId: '',
        make: '',
        model: '',
        year: new Date().getFullYear(),
        vin: '',
        contractId: '',
        department: '',
        assignedDriver: '',
        tankCapacity: 0,
        baseOdometer: 0,
        baseFuelLevel: '',
      });
      setCustomMake('');
      setCustomModel('');
      dispatch(fetchFleetSummary());
      alert('Vehicle added successfully!');
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to add vehicle');
    }
  };

  const handleEditClick = (vehicle: any) => {
    setFormData({
      imei: vehicle.imei || '',
      plateNumber: vehicle.plateNumber || '',
      cardId: vehicle.cardId || '',
      make: vehicle.make || '',
      model: vehicle.model || '',
      year: vehicle.year || new Date().getFullYear(),
      vin: vehicle.vin || '',
      contractId: vehicle.contractId || '',
      department: vehicle.department || '',
      assignedDriver: vehicle.assignedDriver || '',
      tankCapacity: vehicle.tankCapacity || 0,
      baseOdometer: vehicle.baseOdometer || 0,
      baseFuelLevel: '',
    });
    setCustomMake('');
    setCustomModel('');
    setSelectedCardId(vehicle.cardId || '');
    setOriginalCardId(vehicle.cardId || '');
    setEditingVehicleId(vehicle.vehicleId);
    setShowEditModal(true);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicleId) return;

    try {
      const finalMake = formData.make === 'Others' ? customMake : formData.make;
      const finalModel = formData.model === 'Custom Model' ? customModel : formData.model;

      // If card selection changed, swap it first
      if (selectedCardId && selectedCardId !== originalCardId) {
        await dispatch(swapVehicleCard({ vehicleId: editingVehicleId, cardId: selectedCardId })).unwrap();
      }

      await dispatch(updateVehicle({
        id: editingVehicleId,
        data: {
          ...(formData.imei?.trim() ? { imei: formData.imei.trim() } as any : {}),
          plateNumber: formData.plateNumber,
          make: finalMake,
          model: finalModel,
          year: Number(formData.year),
          department: formData.department,
          assignedDriver: formData.assignedDriver,
          tankCapacity: Number(formData.tankCapacity),
          baseOdometer: Number(formData.baseOdometer),
          ...(formData.baseFuelLevel !== '' && formData.baseFuelLevel != null
            ? { baseFuelLevel: Number(formData.baseFuelLevel) }
            : {}),
        }
      })).unwrap();

      setShowEditModal(false);
      setEditingVehicleId(null);
      dispatch(fetchFleetSummary());
      dispatch(fetchUnassignedCards());
      alert('Vehicle updated successfully!');
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to update vehicle');
    }
  };

  const handleOpenDashboard = (vehicleId: string, plateNumber?: string) => {
    const slug = plateNumber && plateNumber.trim() && plateNumber.trim().toUpperCase() !== 'N/A'
      ? encodeURIComponent(plateNumber.trim().replace(/\s+/g, '-'))
      : vehicleId;
    navigate(`/vehicles/${slug}`);
  };

  const handleUnassignCard = async (vehicle: any) => {
    if (!vehicle.cardId) return;
    if (window.confirm(`Are you sure you want to unassign the card from vehicle ${vehicle.plateNumber}?`)) {
      try {
        await dispatch(unassignCardFromVehicle(vehicle.cardId)).unwrap();
        dispatch(fetchFleetSummary());
        alert('Card unassigned successfully!');
      } catch (err) {
        alert(typeof err === 'string' ? err : 'Failed to unassign card');
      }
    }
  };

  const handleExportCSV = () => {
    const headers = isFleetOsLite
      ? ['Vehicle/Driver', 'Plate Number', 'Tracker IMEI', 'Tank Capacity (L)', 'Fuel %', 'Odometer', 'Status']
      : ['Vehicle/Driver', 'Plate Number', 'Card Ref', 'Balance', 'Fuel %', 'Odometer', 'Status'];
    const rows = filteredVehicles.map(v => isFleetOsLite ? [
      `"${v.make} ${v.model} - ${v.assignedDriver}"`,
      `"${v.plateNumber}"`,
      `"${v.imei || 'Unlinked'}"`,
      v.tankCapacity || 0,
      v.fuelLevel,
      v.currentMileage ?? v.deviceAccumulatedMileage ?? 0,
      `"${v.isOnline ? 'Online' : 'Offline'}"`
    ] : [
      `"${v.make} ${v.model} - ${v.assignedDriver}"`,
      `"${v.plateNumber}"`,
      `"${v.cardReference}"`,
      v.runningBalance,
      v.fuelLevel,
      v.currentMileage ?? v.deviceAccumulatedMileage ?? 0,
      `"${v.cardStatus}"`
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `vehicles_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <DashboardLayout>
      <PageHeader />

      {/* Main Content */}
      <main className='flex-1 overflow-auto py-6 px-10 bg-gray-50'>
        <div className='space-y-6'>
          {/* Page Header */}
          <div className='flex items-center justify-between'>
            <div>
              <h2 className='text-2xl font-semibold text-gray-900'>Vehicle Management</h2>
              <p className='text-sm text-gray-500 mt-1'>
                {isFleetOsLite ? 'Manage all your fleet vehicles and live telemetry' : 'Manage all your fleet vehicles and fuel cards'}
              </p>
            </div>
          </div>

          {/* ── Fuel Consumption Summary Cards ──────────────────────────────── */}
          {!isLoading && fleetSummary.length > 0 && (() => {
            // Only evaluate fuel percentages across vehicles that actually report fuel telemetry (> 0% or active IoT with remainingFuel)
            const vehiclesWithFuelSensor = fleetSummary.filter((v) => {
              const pct = Number(v.fuelLevel ?? v.remainingFuelPercentage ?? 0);
              const rem = Number(v.remainingFuel ?? 0);
              return pct > 0 || rem > 0;
            });

            const avgFuel = vehiclesWithFuelSensor.length > 0
              ? vehiclesWithFuelSensor.reduce((s, v) => s + Number(v.fuelLevel ?? v.remainingFuelPercentage ?? 0), 0) / vehiclesWithFuelSensor.length
              : 0;

            const lowFuelCount = vehiclesWithFuelSensor.filter((v) => {
              const pct = Number(v.fuelLevel ?? v.remainingFuelPercentage ?? 0);
              return pct > 0 && pct <= 20;
            }).length;

            // Live engines running (online + ignition ON)
            const enginesRunning = fleetSummary.filter((v) => Boolean(v.isOnline && v.ignitionStatus)).length;

            // Separate active live consumption from baseline consumption (L/100km) so units are never mixed
            const activeRunningWithRate = fleetSummary.filter(
              (v) => Boolean(v.isOnline && v.ignitionStatus) && v.currentFuelConsumption != null && Number(v.currentFuelConsumption) > 0
            );
            const vehiclesWithBaseline = fleetSummary.filter((v) => {
              const rate = Number(v.currentFuelConsumption || v.fuelBaseline || 0);
              return rate > 0;
            });

            let consumptionDisplay = '—';
            let consumptionSubtitle = `${enginesRunning} engine${enginesRunning === 1 ? '' : 's'} running`;
            if (activeRunningWithRate.length > 0) {
              const lPerHourList = activeRunningWithRate.filter((v) => (v.currentConsumptionMethod || 'L/h').toUpperCase() === 'L/H');
              const l100kmList = activeRunningWithRate.filter((v) => (v.currentConsumptionMethod || '').toUpperCase() === 'L/100KM');
              if (lPerHourList.length >= l100kmList.length && lPerHourList.length > 0) {
                const avgLh = lPerHourList.reduce((s, v) => s + Number(v.currentFuelConsumption), 0) / lPerHourList.length;
                consumptionDisplay = `${avgLh.toFixed(1)} L/h`;
              } else if (l100kmList.length > 0) {
                const avgL100 = l100kmList.reduce((s, v) => s + Number(v.currentFuelConsumption), 0) / l100kmList.length;
                consumptionDisplay = `${avgL100.toFixed(1)} L/100km`;
              }
            } else if (vehiclesWithBaseline.length > 0) {
              const avgBase =
                vehiclesWithBaseline.reduce((s, v) => s + Number(v.fuelBaseline || v.currentFuelConsumption || 12), 0) /
                vehiclesWithBaseline.length;
              consumptionDisplay = `${avgBase.toFixed(1)} L/100km`;
              consumptionSubtitle = `${enginesRunning} running • fleet baseline`;
            }

            const totalLitres = vehiclesWithFuelSensor.reduce((s, v) => s + getRemainingLitres(v), 0);
            const totalCapacity = vehiclesWithFuelSensor.reduce(
              (s, v: any) => s + (Number(v.tankCapacity) > 0 ? Number(v.tankCapacity) : 70),
              0
            );

            const fuelBarColor = avgFuel >= 50 ? 'bg-green-500' : avgFuel >= 20 ? 'bg-amber-400' : 'bg-red-500';
            const fuelTextColor = avgFuel >= 50 ? 'text-green-600' : avgFuel >= 20 ? 'text-amber-600' : 'text-red-600';

            return (
              <div className='grid grid-cols-2 md:grid-cols-4 gap-4'>
                {/* Avg Fuel Level */}
                <div className='bg-white rounded-xl border border-gray-200 p-5 shadow-sm'>
                  <div className='flex items-center justify-between mb-3'>
                    <p className='text-xs font-medium text-gray-500 uppercase tracking-wider'>Avg Fuel Level</p>
                    <div className='w-8 h-8 bg-green-50 rounded-lg flex items-center justify-center'>
                      <svg className='w-4 h-4 text-green-600' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M12 2.69l5.66 5.66a8 8 0 11-11.31 0L12 2.69z' />
                        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M9.5 14.5a3 3 0 003 3' />
                      </svg>
                    </div>
                  </div>
                  <p className={`text-2xl font-bold mb-2 ${fuelTextColor}`}>{avgFuel.toFixed(1)}%</p>
                  <div className='w-full h-1.5 bg-gray-100 rounded-full overflow-hidden'>
                    <div className={`h-full rounded-full transition-all ${fuelBarColor}`} style={{ width: `${Math.min(100, avgFuel)}%` }} />
                  </div>
                  <p className='text-[10px] text-gray-400 mt-2'>
                    Across {vehiclesWithFuelSensor.length} fuel-monitored vehicle{vehiclesWithFuelSensor.length === 1 ? '' : 's'}
                  </p>
                </div>

                {/* Low Fuel Vehicles */}
                <div className='bg-white rounded-xl border border-gray-200 p-5 shadow-sm'>
                  <div className='flex items-center justify-between mb-3'>
                    <p className='text-xs font-medium text-gray-500 uppercase tracking-wider'>Low Fuel</p>
                    <div className='w-8 h-8 bg-red-50 rounded-lg flex items-center justify-center'>
                      <svg className='w-4 h-4 text-red-500' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z' />
                      </svg>
                    </div>
                  </div>
                  <p className={`text-2xl font-bold mb-2 ${lowFuelCount > 0 ? 'text-red-600' : 'text-gray-900'}`}>{lowFuelCount}</p>
                  <p className='text-xs text-gray-500'>vehicles at or below 20%</p>
                  <p className='text-[10px] text-gray-400 mt-1'>of {vehiclesWithFuelSensor.length} monitored ({fleetSummary.length} total fleet)</p>
                </div>

                {/* Avg Consumption */}
                <div className='bg-white rounded-xl border border-gray-200 p-5 shadow-sm'>
                  <div className='flex items-center justify-between mb-3'>
                    <p className='text-xs font-medium text-gray-500 uppercase tracking-wider'>Live Consumption</p>
                    <div className='w-8 h-8 bg-orange-50 rounded-lg flex items-center justify-center'>
                      <svg className='w-4 h-4 text-orange-500' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z' />
                      </svg>
                    </div>
                  </div>
                  <p className='text-2xl font-bold mb-2 text-orange-600'>
                    {consumptionDisplay}
                  </p>
                  <p className='text-xs text-gray-500'>{consumptionSubtitle}</p>
                  <p className='text-[10px] text-gray-400 mt-1'>real-time &amp; baseline telemetry</p>
                </div>

                {/* Total Litres in Fleet */}
                <div className='bg-white rounded-xl border border-gray-200 p-5 shadow-sm'>
                  <div className='flex items-center justify-between mb-3'>
                    <p className='text-xs font-medium text-gray-500 uppercase tracking-wider'>Fleet Fuel Stock</p>
                    <div className='w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center'>
                      <svg className='w-4 h-4 text-blue-600' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M3 20h11M5 20V5a2 2 0 012-2h5a2 2 0 012 2v15M5 10h9' />
                        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M14 10h2a2 2 0 012 2v4a2 2 0 002 2h0a1 1 0 001-1V9.5a2 2 0 00-.586-1.414L18 5.5' />
                      </svg>
                    </div>
                  </div>
                  <p className='text-2xl font-bold mb-2 text-blue-600'>{totalLitres.toFixed(1)} L</p>
                  <p className='text-xs text-gray-500'>total litres in tanks</p>
                  <p className='text-[10px] text-gray-400 mt-1'>
                    {totalCapacity > 0 ? `of ${totalCapacity.toFixed(0)} L monitored capacity` : 'combined remaining fuel'}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Vehicles Table Card */}
          <div className='bg-white rounded-lg shadow-sm border border-gray-200'>
            {/* Table Header */}
            <div className='px-6 py-4 border-b border-gray-200'>
              <div className='flex items-center justify-between'>
                <h3 className='text-lg font-semibold text-gray-900'>Vehicles</h3>
                <div className='flex items-center space-x-3'>
                  <button
                    onClick={() => setShowAddModal(true)}
                    className='px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-semibold hover:bg-orange-600 transition-colors flex items-center space-x-2'
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    <span>Add Vehicle</span>
                  </button>
                  <button 
                    onClick={() => window.print()}
                    className='px-4 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors'>
                    Print
                  </button>
                  <button 
                    onClick={handleExportCSV}
                    className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'>
                    CSV
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className='mt-4'>
                <div className='relative'>
                  <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search this table..."
                    className='w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 focus:border-transparent'
                  />
                </div>
              </div>
            </div>

            {/* Error State */}
            {error && (
              <div className='p-6 text-center text-red-500 text-sm'>
                {error}
              </div>
            )}

            {/* Table */}
            <div className='overflow-x-auto min-h-[200px]'>
              {isLoading ? (
                <div className='p-12 flex flex-col items-center justify-center space-y-4'>
                  <div className='w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin'></div>
                  <p className='text-gray-500 text-sm animate-pulse'>Loading fleet summary...</p>
                </div>
              ) : filteredVehicles.length === 0 ? (
                <div className='p-12 text-center text-gray-500 text-sm'>
                  {searchQuery ? 'No vehicles match your search' : 'No vehicles found in your fleet'}
                </div>
              ) : (
                <table className='w-full'>
                  <thead className='bg-gray-50 border-b border-gray-200'>
                    <tr>
                      <th className='px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'>
                        VEHICLE / DRIVER
                      </th>
                      <th className='px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'>
                        PLATE NUMBER
                      </th>
                      <th className='px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'>
                        {isFleetOsLite ? 'TRACKER IMEI' : 'CARD REF / ID'}
                      </th>
                      <th className='px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'>
                        {isFleetOsLite ? 'TANK / RATE' : 'BALANCE'}
                      </th>
                      <th className='px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'>
                        FUEL LEVEL & CONSUMPTION
                      </th>
                      <th className='px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'>
                        ODOMETER
                      </th>
                      <th className='px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'>
                        STATUS
                      </th>
                      <th className='px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'>
                        ACTION
                      </th>
                    </tr>
                  </thead>
                  <tbody className='bg-white divide-y divide-gray-200'>
                    {filteredVehicles.map((vehicle) => (
                      <tr key={vehicle.vehicleId} className='hover:bg-gray-50 transition-colors'>
                        <td className='px-6 py-4 whitespace-nowrap'>
                          <div className='flex flex-col'>
                            <div className='text-sm font-medium text-gray-900'>{vehicle.make} {vehicle.model}</div>
                            <div className='text-xs text-gray-500'>{vehicle.assignedDriver} ({vehicle.department})</div>
                            {vehicle.serviceExpiry && (
                              <div className={`text-[10px] font-bold mt-1 inline-flex items-center gap-1 ${
                                new Date(vehicle.serviceExpiry).getTime() - Date.now() < 30 * 24 * 60 * 60 * 1000
                                  ? 'text-red-500'
                                  : 'text-gray-400'
                              }`}>
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <span>Expires: {new Date(vehicle.serviceExpiry).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className='px-6 py-4 whitespace-nowrap text-sm text-gray-900'>
                          {vehicle.plateNumber}
                        </td>
                        {isFleetOsLite ? (
                          <>
                            <td className='px-6 py-4 whitespace-nowrap'>
                              <div className='flex flex-col'>
                                <div className='text-sm font-mono font-medium text-gray-900'>
                                  {vehicle.imei || <span className='text-gray-300 italic text-xs font-sans'>No tracker</span>}
                                </div>
                                <div className='text-xs text-gray-500'>
                                  {vehicle.imei ? 'JimiIoT Telemetry' : 'Unlinked'}
                                </div>
                              </div>
                            </td>
                            <td className='px-6 py-4 whitespace-nowrap'>
                              <div className='flex flex-col'>
                                <div className='text-sm font-medium text-gray-900'>
                                  {vehicle.tankCapacity ? `${vehicle.tankCapacity} L` : '—'}
                                </div>
                                <div className='text-xs text-gray-500'>
                                  {(vehicle as any).fuelBaseline ? `${Number((vehicle as any).fuelBaseline).toFixed(1)} L/100km` : 'Sensor / Auto'}
                                </div>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className='px-6 py-4 whitespace-nowrap'>
                              <div className='flex flex-col'>
                                <div className='text-sm font-medium text-gray-900'>
                                  {vehicle.cardReference || <span className='text-gray-300 italic text-xs'>No card ref</span>}
                                </div>
                                <div className='text-xs text-gray-500 truncate max-w-[120px]' title={vehicle.cardId}>
                                  {vehicle.cardId || <span className='text-gray-300 italic text-xs'>No card ID</span>}
                                </div>
                              </div>
                            </td>
                            <td className='px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900'>
                              {fmt(vehicle.runningBalance)}
                            </td>
                          </>
                        )}
                        <td className='px-6 py-4 whitespace-nowrap'>
                          {(() => {
                            const hasFuel =
                              vehicle.fuelLevel != null ||
                              vehicle.remainingFuelPercentage != null ||
                              vehicle.remainingFuel != null ||
                              Boolean((vehicle as any).useVirtualFuelTracking) ||
                              Boolean((vehicle as any).isVirtualFuelTracking);
                            if (!hasFuel) {
                              return (
                                <span className='inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-500'>
                                  Not Calibrated
                                </span>
                              );
                            }
                            const pct = vehicle.fuelLevel ?? vehicle.remainingFuelPercentage ?? 0;
                            const litres = getRemainingLitres(vehicle);
                            const consumption = vehicle.currentFuelConsumption;
                            const method = vehicle.currentConsumptionMethod || 'L/h';
                            const barColor =
                              pct >= 50
                                ? 'bg-green-500'
                                : pct >= 20
                                ? 'bg-amber-400'
                                : 'bg-red-500';
                            const textColor =
                              pct >= 50
                                ? 'text-green-700'
                                : pct >= 20
                                ? 'text-amber-600'
                                : 'text-red-600';
                            const consumptionLabel =
                              consumption == null
                                ? 'Engine Off'
                                : `${consumption.toFixed(1)} ${method}`;
                            const consumptionIcon =
                              consumption == null ? '—' : consumption > 0 ? '🔥' : '✓';
                            return (
                              <div className='flex flex-col gap-1 min-w-[110px]'>
                                {/* Percentage + litres */}
                                <div className='flex items-center justify-between'>
                                  <span className={`text-sm font-bold ${textColor}`}>
                                    {pct.toFixed(1)}%
                                  </span>
                                  <span className='text-[10px] text-gray-400 font-medium'>
                                    {litres.toFixed(1)}L
                                  </span>
                                </div>
                                {/* Gauge bar */}
                                <div className='w-full h-1.5 bg-gray-100 rounded-full overflow-hidden'>
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                                    style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                  />
                                </div>
                                {/* Consumption rate */}
                                <div className='flex items-center gap-1 mt-0.5'>
                                  <span className='text-[10px] text-gray-400'>{consumptionIcon}</span>
                                  <span className={`text-[10px] font-semibold ${consumption != null && consumption > 0 ? 'text-orange-500' : 'text-gray-400'}`}>
                                    {consumptionLabel}
                                  </span>
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className='px-6 py-4 whitespace-nowrap text-sm text-gray-900'>
                          {((vehicle.currentMileage ?? vehicle.deviceAccumulatedMileage) ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })} km
                        </td>
                        <td className='px-6 py-4 whitespace-nowrap'>
                          <div className='flex flex-col gap-1.5'>
                            {!isFleetOsLite && (
                              <span
                                className={`inline-flex px-3 py-1 text-[10px] font-black rounded-full uppercase tracking-wider w-fit ${((vehicle.cardStatus || '').toUpperCase() === 'ACTIVE' || !!vehicle.activatedAt)
                                  ? 'bg-green-50 text-green-700 border border-green-100'
                                  : (vehicle.cardStatus || '').toUpperCase() === 'PENDING'
                                    ? 'bg-yellow-50 text-yellow-700 border border-yellow-100'
                                    : 'bg-red-50 text-red-700 border border-red-100'
                                  }`}
                              >
                                {((vehicle.cardStatus || '').toUpperCase() === 'PENDING' && !!vehicle.activatedAt) ? 'ACTIVE (CARD)' : `${vehicle.cardStatus || 'N/A'} (CARD)`}
                              </span>
                            )}
                            
                            <div className='flex items-center gap-2'>
                               <div className={`w-2 h-2 rounded-full ${vehicle.isOnline ? 'bg-green-500 animate-pulse' : 'bg-gray-300'}`} />
                               <span className={`text-[9px] font-black uppercase tracking-tighter ${vehicle.isOnline ? 'text-green-700' : 'text-gray-400'}`}>
                                  {vehicle.isOnline ? 'Online' : 'Offline'}
                               </span>
                               <span className='text-gray-300 mx-0.5'>|</span>
                               <span className={`text-[9px] font-black uppercase tracking-tighter ${vehicle.ignitionStatus ? 'text-orange-500' : 'text-gray-400'}`}>
                                  ACC {vehicle.ignitionStatus ? 'ON' : 'OFF'}
                               </span>
                            </div>
                          </div>
                        </td>
                        <td className='px-6 py-4 whitespace-nowrap'>
                          <div className='flex items-center space-x-2'>
                            <button
                              onClick={() => handleOpenDashboard(vehicle.vehicleId, vehicle.plateNumber)}
                              className='bg-white text-black px-4 py-1.5 rounded text-sm font-medium border border-gray-300 hover:bg-gray-50 transition-colors'
                            >
                              View
                            </button>
                            <button
                              onClick={() => handleEditClick(vehicle)}
                              className='bg-white text-black px-4 py-1.5 rounded text-sm font-medium border border-gray-300 hover:bg-gray-50 transition-colors'
                            >
                              Edit
                            </button>
                            {vehicle.cardId && (
                              <button
                                onClick={() => handleUnassignCard(vehicle)}
                                className='bg-orange-50 text-orange-600 px-4 py-1.5 rounded text-sm font-medium hover:bg-orange-100 transition-colors'
                              >
                                Unassign
                              </button>
                            )}
                            <button 
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to delete vehicle ${vehicle.plateNumber}? This action cannot be undone.`)) {
                                  dispatch(deleteVehicle(vehicle.vehicleId))
                                    .unwrap()
                                    .then(() => {
                                      dispatch(fetchFleetSummary());
                                      alert('Vehicle deleted successfully!');
                                    })
                                    .catch((err) => {
                                      alert(typeof err === 'string' ? err : 'Failed to delete vehicle');
                                    });
                                }
                              }}
                              className='bg-red-500 text-white px-4 py-1.5 rounded text-sm font-medium hover:bg-red-600 transition-colors'
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Total Cost of Ownership (TCO) & Cost-per-KM Tool */}
          <FleetTcoCalculatorCard vehicles={fleetSummary} />
        </div>
      </main>

      {/* Add Vehicle Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className='fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4'>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className='bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden'
            >
              <div className='px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50'>
                <div>
                  <h3 className='text-xl font-bold text-gray-900'>Add New Vehicle</h3>
                  <p className='text-sm text-gray-500 mt-0.5 font-medium'>Enter vehicle details and assign a fuel card.</p>
                </div>
                <button onClick={() => setShowAddModal(false)} className='w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors text-gray-400'>
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <form onSubmit={handleAddVehicle} className='p-8 space-y-6 max-h-[75vh] overflow-y-auto'>
                {/* IMEI */}
                <div className='space-y-1.5'>
                  <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>IMEI</label>
                  <input
                    type='text'
                    value={formData.imei}
                    onChange={(e) => setFormData({ ...formData, imei: e.target.value })}
                    placeholder='e.g., 861234567890123'
                    maxLength={15}
                    className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300 font-mono'
                  />
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Plate Number</label>
                    <input
                      type='text'
                      value={formData.plateNumber}
                      onChange={(e) => setFormData({ ...formData, plateNumber: e.target.value.toUpperCase() })}
                      placeholder='e.g., ABC 123 XY'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Card ID *</label>
                    <select
                      required
                      value={formData.cardId}
                      onChange={(e) => {
                        const selectedCard = unassignedCards.find(c => c.id === e.target.value);
                        const autoPlate = selectedCard?.printDetails?.['plateNumber'] ?? '';
                        const autoDriver = [
                          selectedCard?.printDetails?.['firstName'],
                          selectedCard?.printDetails?.['lastName'],
                        ].filter(Boolean).join(' ');
                        setFormData({
                          ...formData,
                          cardId: e.target.value,
                          plateNumber: autoPlate || formData.plateNumber,
                          assignedDriver: autoDriver || formData.assignedDriver,
                        });
                      }}
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                    >
                      <option value="">Select an unassigned card</option>
                      {unassignedCards.map(card => (
                        <option key={card.id} value={card.id}>
                          {card.cardReference || card.id} ({card.cardNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Make</label>
                    <select
                      value={formData.make}
                      onChange={(e) => setFormData({ ...formData, make: e.target.value, model: '' })}
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                    >
                      <option value="">Select make</option>
                      {manufacturers.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    {formData.make === 'Others' && (
                      <input
                        type='text'
                        value={customMake}
                        onChange={(e) => setCustomMake(e.target.value)}
                        placeholder='Enter Custom Make'
                        className='w-full mt-2 px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                      />
                    )}
                  </div>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Model</label>
                    {formData.make && formData.make !== 'Others' ? (
                      <>
                        <select
                          value={formData.model}
                          onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                          className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                        >
                          <option value="">Select model</option>
                          {models.map(m => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                        {formData.model === 'Custom Model' && (
                          <input
                            type='text'
                            value={customModel}
                            onChange={(e) => setCustomModel(e.target.value)}
                            placeholder='Enter Custom Model'
                            className='w-full mt-2 px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                          />
                        )}
                      </>
                    ) : (
                      <input
                        type='text'
                        value={formData.make === 'Others' ? customModel : formData.model}
                        onChange={(e) => formData.make === 'Others' ? setCustomModel(e.target.value) : setFormData({ ...formData, model: e.target.value })}
                        placeholder={formData.make === 'Others' ? 'Enter Model' : 'Select a make first'}
                        disabled={!formData.make}
                        className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300 disabled:opacity-50'
                      />
                    )}
                  </div>
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Year</label>
                    <select
                      value={formData.year}
                      onChange={(e) => setFormData({ ...formData, year: Number(e.target.value) })}
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                    >
                      {yearOptions.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>VIN</label>
                    <input
                      type='text'
                      value={formData.vin}
                      onChange={(e) => setFormData({ ...formData, vin: e.target.value.toUpperCase() })}
                      placeholder='Vehicle Identification Number'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300 font-mono'
                    />
                  </div>
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Contract ID</label>
                    <input
                      type='text'
                      value={formData.contractId}
                      onChange={(e) => setFormData({ ...formData, contractId: e.target.value })}
                      placeholder='e.g., 4071 ABUJA'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Department</label>
                    <select
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                    >
                      <option value="">Select department</option>
                      <option value="Logistics">Logistics</option>
                      <option value="Operations">Operations</option>
                      <option value="Security">Security</option>
                      <option value="Sales">Sales</option>
                    </select>
                  </div>
                </div>

                <div className='space-y-1.5'>
                  <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Assigned Driver</label>
                  <input
                    type='text'
                    value={formData.assignedDriver}
                    onChange={(e) => setFormData({ ...formData, assignedDriver: e.target.value })}
                    placeholder='Driver Name'
                    className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                  />
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Tank Capacity [Liters]</label>
                    <input
                      type='number'
                      step='any'
                      min='0'
                      value={formData.tankCapacity}
                      onChange={(e) => setFormData({ ...formData, tankCapacity: Number(e.target.value) })}
                      placeholder='e.g., 60'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Base Odometer [KM]</label>
                    <input
                      type='number'
                      step='any'
                      min='0'
                      value={formData.baseOdometer}
                      onChange={(e) => setFormData({ ...formData, baseOdometer: Number(e.target.value) })}
                      placeholder='e.g., 5000'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <div className='flex items-center justify-between ml-1'>
                      <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest'>
                        Base Fuel Level [%] <span className='normal-case font-medium text-gray-400'>(from dashboard)</span>
                      </label>
                      <div className='flex gap-1.5'>
                        {[25, 50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            type='button'
                            onClick={() => setFormData({ ...formData, baseFuelLevel: pct })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                              Number(formData.baseFuelLevel) === pct
                                ? 'bg-orange-500 text-white'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                          >
                            {pct === 25 ? '1/4' : pct === 50 ? '1/2' : pct === 75 ? '3/4' : 'Full'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type='number'
                      step='any'
                      min='0'
                      max='100'
                      value={formData.baseFuelLevel}
                      onChange={(e) => setFormData({ ...formData, baseFuelLevel: e.target.value === '' ? '' : Number(e.target.value) })}
                      placeholder='Optional (0 - 100%)'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                </div>

                <div className='pt-6 flex gap-4'>
                  <button
                    type='button'
                    onClick={() => setShowAddModal(false)}
                    className='flex-1 py-4 border border-gray-200 text-gray-600 rounded-2xl text-sm font-bold hover:bg-gray-50 transition-all active:scale-95'
                  >
                    Cancel
                  </button>
                  <button
                    type='submit'
                    disabled={adminIsLoading}
                    className='flex-1 py-4 bg-orange-500 text-white rounded-2xl text-sm font-bold hover:bg-orange-600 transition-all shadow-lg shadow-orange-500/30 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2'
                  >
                    {adminIsLoading ? (
                      <>
                        <span className='w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin' />
                        Adding...
                      </>
                    ) : 'Add Vehicle'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Vehicle Modal */}
      <AnimatePresence>
        {showEditModal && (
          <div className='fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4'>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className='bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden'
            >
              <div className='px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50'>
                <div>
                  <h3 className='text-xl font-bold text-gray-900'>Edit Vehicle</h3>
                  <p className='text-sm text-gray-500 mt-0.5 font-medium'>Update details for this vehicle.</p>
                </div>
                <button onClick={() => setShowEditModal(false)} className='w-10 h-10 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors text-gray-400'>
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <form onSubmit={handleEditSubmit} className='p-8 space-y-6 max-h-[75vh] overflow-y-auto'>

                {/* Card Assignment Section */}
                <div className='space-y-2'>
                  <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Fuel Card Assignment</label>

                  {/* Current card badge */}
                  {originalCardId && (
                    <div className='flex items-center gap-2 px-4 py-2 bg-orange-50 border border-orange-100 rounded-xl mb-1'>
                      <svg className='w-4 h-4 text-orange-400 flex-shrink-0' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                        <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' />
                      </svg>
                      <span className='text-xs font-semibold text-orange-700'>
                        Current card: {fleetSummary.find(v => v.cardId === originalCardId)?.cardReference || originalCardId.slice(0, 8) + '…'}
                      </span>
                    </div>
                  )}

                  <select
                    value={selectedCardId}
                    onChange={(e) => setSelectedCardId(e.target.value)}
                    className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                  >
                    <option value=''>— Keep current card / no card —</option>
                    {/* Include the currently assigned card so user can re-select it (= no change) */}
                    {originalCardId && (() => {
                      const cur = fleetSummary.find(v => v.cardId === originalCardId);
                      return cur ? (
                        <option key={cur.cardId} value={cur.cardId}>
                          ✓ {cur.cardReference || cur.cardId} (currently assigned)
                        </option>
                      ) : null;
                    })()}
                    {unassignedCards.map(card => (
                      <option key={card.id} value={card.id}>
                        {card.cardReference || card.id} ({(card as any).cardNumber || 'N/A'})
                      </option>
                    ))}
                  </select>

                  {selectedCardId && selectedCardId !== originalCardId && (
                    <p className='text-[10px] text-orange-600 font-semibold ml-1 mt-1'>
                      ⚠ The current card will be unassigned and replaced with the selected card on save.
                    </p>
                  )}
                </div>

                {/* IMEI */}
                <div className='space-y-1.5'>
                  <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Device IMEI</label>
                  <input
                    type='text'
                    value={formData.imei}
                    onChange={(e) => setFormData({ ...formData, imei: e.target.value })}
                    placeholder='e.g., 861234567890123'
                    maxLength={20}
                    className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300 tracking-wider font-mono'
                  />
                  <p className='text-[10px] text-gray-400 ml-1'>Leave blank to keep the existing IMEI unchanged.</p>
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Plate Number</label>
                    <input
                      type='text'
                      value={formData.plateNumber}
                      onChange={(e) => setFormData({ ...formData, plateNumber: e.target.value.toUpperCase() })}
                      placeholder='e.g., ABC 123 XY'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Assigned Driver</label>
                    <input
                      type='text'
                      value={formData.assignedDriver}
                      onChange={(e) => setFormData({ ...formData, assignedDriver: e.target.value })}
                      placeholder='e.g., John Doe'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Make</label>
                    <select
                      value={formData.make}
                      onChange={(e) => setFormData({ ...formData, make: e.target.value, model: '' })}
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                    >
                      <option value="">Select make</option>
                      {manufacturers.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    {formData.make === 'Others' && (
                      <input
                        type='text'
                        value={customMake}
                        onChange={(e) => setCustomMake(e.target.value)}
                        placeholder='Enter Custom Make'
                        className='w-full mt-2 px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                      />
                    )}
                  </div>

                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Model</label>
                    <select
                      value={formData.model}
                      onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                      disabled={!formData.make || formData.make === 'Others'}
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold disabled:bg-gray-100 disabled:text-gray-400'
                    >
                      <option value="">Select model</option>
                      {models.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                      <option value="Custom Model">Other (Enter manually)</option>
                    </select>
                    {formData.model === 'Custom Model' && (
                      <input
                        type='text'
                        value={customModel}
                        onChange={(e) => setCustomModel(e.target.value)}
                        placeholder='Enter Custom Model'
                        className='w-full mt-2 px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                      />
                    )}
                  </div>
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Year</label>
                    <select
                      value={formData.year}
                      onChange={(e) => setFormData({ ...formData, year: Number(e.target.value) })}
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold'
                    >
                      {yearOptions.map(y => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Department</label>
                    <input
                      type='text'
                      value={formData.department}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      placeholder='e.g., Logistics'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                </div>

                <div className='grid grid-cols-2 gap-6'>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Tank Capacity (L)</label>
                    <input
                      type='number'
                      step='any'
                      min="0"
                      value={formData.tankCapacity}
                      onChange={(e) => setFormData({ ...formData, tankCapacity: Number(e.target.value) })}
                      placeholder='e.g., 70'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1'>Base Odometer (km)</label>
                    <input
                      type='number'
                      step='any'
                      min="0"
                      value={formData.baseOdometer}
                      onChange={(e) => setFormData({ ...formData, baseOdometer: Number(e.target.value) })}
                      placeholder='e.g., 100000'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <div className='flex items-center justify-between ml-1'>
                      <label className='block text-[10px] font-bold text-gray-400 uppercase tracking-widest'>
                        Calibrate Fuel Level (%) <span className='normal-case font-medium text-gray-400'>(optional)</span>
                      </label>
                      <div className='flex gap-1.5'>
                        {[25, 50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            type='button'
                            onClick={() => setFormData({ ...formData, baseFuelLevel: pct })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                              Number(formData.baseFuelLevel) === pct
                                ? 'bg-orange-500 text-white'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                          >
                            {pct === 25 ? '1/4' : pct === 50 ? '1/2' : pct === 75 ? '3/4' : 'Full'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type='number'
                      step='any'
                      min='0'
                      max='100'
                      value={formData.baseFuelLevel}
                      onChange={(e) => setFormData({ ...formData, baseFuelLevel: e.target.value === '' ? '' : Number(e.target.value) })}
                      placeholder='Leave blank to keep current fuel level'
                      className='w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold placeholder:text-gray-300'
                    />
                  </div>
                </div>

                {/* Submit */}
                <div className='pt-6 border-t border-gray-100 flex items-center justify-end space-x-4 sticky bottom-0 bg-white/90 backdrop-blur-sm'>
                  <button type="button" onClick={() => setShowEditModal(false)} className='px-6 py-3 text-sm font-bold text-gray-500 hover:text-gray-700 transition-colors'>
                    Cancel
                  </button>
                  <button type="submit" className='px-8 py-3 bg-orange-500 text-white rounded-xl text-sm font-bold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-orange-500/30'>
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </DashboardLayout >
  );
};

export default VehiclesPage;
