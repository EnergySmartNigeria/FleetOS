import React, { useEffect, useMemo, useState } from 'react';
import { BatteryCharging, Bell, Building2, CheckCircle2, CloudDownload, Fuel, ImagePlus, MapPin, Plus, RefreshCw, Save, Trash2, XCircle } from 'lucide-react';
import { apiService, type AdminFuelBrandRecord, type AdminFuelStationRecord, type RegionalFuelPriceRecord, type StationPriceObservationRecord } from '../../services/api';
import './RegionalFuelPricesPage.css';

const GPS_PRESETS = [
  { label: 'Lagos (Ikeja)', lat: 6.6018, lng: 3.3515 },
  { label: 'Oyo (Ibadan)', lat: 7.3775, lng: 3.947 },
  { label: 'FCT (Abuja)', lat: 9.0765, lng: 7.3986 },
  { label: 'Rivers (Port Harcourt)', lat: 4.8156, lng: 7.0498 },
  { label: 'Kano', lat: 12.0022, lng: 8.592 },
];

const RegionalFuelPricesPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'benchmarks' | 'verification' | 'stations' | 'ev_stations' | 'brands'>('benchmarks');
  const [observations, setObservations] = useState<StationPriceObservationRecord[]>([]);
  const [pendingObsCount, setPendingObsCount] = useState(0);
  const [obsFilter, setObsFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [obsLoading, setObsLoading] = useState(false);
  const [obsActionId, setObsActionId] = useState<string | null>(null);
  const [obsPriceOverrides, setObsPriceOverrides] = useState<Record<string, string>>({});
  const [obsStationOverrides, setObsStationOverrides] = useState<Record<string, string>>({});
  const [prices, setPrices] = useState<RegionalFuelPriceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [fuelFilter, setFuelFilter] = useState<'ALL' | 'PMS' | 'AGO' | 'DPK'>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filling Stations Directory state
  const [stations, setStations] = useState<AdminFuelStationRecord[]>([]);
  const [stationsLoading, setStationsLoading] = useState(false);
  const [stationFilterMode, setStationFilterMode] = useState<'approved' | 'all'>('approved');
  const [stationSearch, setStationSearch] = useState('');
  const [stationStateFilter, setStationStateFilter] = useState('All');
  const [showStationModal, setShowStationModal] = useState(false);
  const [editingStation, setEditingStation] = useState<AdminFuelStationRecord | null>(null);
  const [stationForm, setStationForm] = useState({
    name: '',
    brand: 'TotalEnergies',
    stationType: 'FUEL' as 'FUEL' | 'EV' | 'HYBRID',
    state: 'Lagos',
    city: '',
    location: '',
    pmsPrice: '',
    agoPrice: '',
    dpkPrice: '',
    cngPrice: '',
    evTariffPerKwh: '',
    connectorTypes: 'CCS2, Type 2, GB/T',
    chargerPowerKw: '60',
    powerStatus: 'SOLAR_BESS',
  });
  const [savingStation, setSavingStation] = useState(false);

  // Filling Station Brands state
  const [brands, setBrands] = useState<AdminFuelBrandRecord[]>([]);
  const [brandsLoading, setBrandsLoading] = useState(false);
  const [brandSearch, setBrandSearch] = useState('');
  const [showBrandModal, setShowBrandModal] = useState(false);
  const [editingBrand, setEditingBrand] = useState<AdminFuelBrandRecord | null>(null);
  const [brandForm, setBrandForm] = useState({
    name: '',
    logoUrl: '',
    website: '',
    notes: '',
    isActive: true,
  });
  const [savingBrand, setSavingBrand] = useState(false);

  // Add/Upsert Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newState, setNewState] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newFuelType, setNewFuelType] = useState<'PMS' | 'AGO' | 'DPK'>('PMS');
  const [newPrice, setNewPrice] = useState('');
  const [adding, setAdding] = useState(false);

  // Self-Learning & External Feed Sync state
  const [learningLoading, setLearningLoading] = useState(false);
  const [showFeedModal, setShowFeedModal] = useState(false);
  const [feedUrl, setFeedUrl] = useState('');
  const [feedApiKey, setFeedApiKey] = useState('');
  const [feedSyncing, setFeedSyncing] = useState(false);

  // GPS Benchmark Tester state
  const [testLat, setTestLat] = useState('7.3775');
  const [testLng, setTestLng] = useState('3.9470');
  const [testFuel, setTestFuel] = useState<'PMS' | 'AGO'>('PMS');
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<{
    state: string;
    city: string | null;
    address?: string;
    fuelType: string;
    pricePerLitre: number;
    matched: boolean;
  } | null>(null);

  const loadPrices = async () => {
    setLoading(true);
    try {
      const data = await apiService.getRegionalFuelPrices();
      setPrices(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load regional fuel prices.' });
    } finally {
      setLoading(false);
    }
  };

  const loadBrands = async () => {
    setBrandsLoading(true);
    try {
      const data = await apiService.getAdminFuelBrands();
      setBrands(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load filling station brands.' });
    } finally {
      setBrandsLoading(false);
    }
  };

  const loadStations = async () => {
    setStationsLoading(true);
    try {
      const res = await apiService.getAdminFuelStations(false);
      setStations(Array.isArray(res?.stations) ? res.stations : []);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load filling stations.' });
    } finally {
      setStationsLoading(false);
    }
  };

  const loadObservations = async (status: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' = obsFilter) => {
    setObsLoading(true);
    try {
      const res = await apiService.getStationPriceObservations(status);
      setObservations(Array.isArray(res?.items) ? res.items : []);
      setPendingObsCount(Number(res?.pendingCount || 0));
    } catch {
      // Non-blocking
    } finally {
      setObsLoading(false);
    }
  };

  const handleSweepAndRefresh = async () => {
    setObsLoading(true);
    setBanner(null);
    try {
      const res = await apiService.sweepStationPriceObservations(7);
      await loadObservations(obsFilter);
      if (res?.queued > 0) {
        setBanner({
          type: 'success',
          text: `Scanned recent card spends and queued ${res.queued} new station refuel${res.queued > 1 ? 's' : ''} for verification.`,
        });
      }
    } catch {
      await loadObservations(obsFilter);
    } finally {
      setObsLoading(false);
    }
  };

  const handleApproveObservation = async (obs: StationPriceObservationRecord, updateRegionalBenchmark = false) => {
    setObsActionId(obs.id);
    setBanner(null);
    const rawOverride = obsPriceOverrides[obs.id];
    const parsedOverride = rawOverride != null && rawOverride.trim() !== '' ? Number(rawOverride) : undefined;
    const validOverride =
      parsedOverride != null && Number.isFinite(parsedOverride) && parsedOverride >= 300 && parsedOverride <= 5000
        ? parsedOverride
        : undefined;
    const rawStationName = obsStationOverrides[obs.id];
    const cleanStationOverride =
      rawStationName != null && rawStationName.trim() !== '' && rawStationName.trim() !== obs.stationName
        ? rawStationName.trim()
        : undefined;
    const effectiveStationName = cleanStationOverride ?? obs.stationName;
    const verifiedPrice = validOverride ?? Math.round(Number(obs.calculatedPricePerLitre));
    try {
      await apiService.approveStationPriceObservation(obs.id, {
        updateRegionalBenchmark,
        ...(validOverride !== undefined ? { pricePerLitre: validOverride } : {}),
        ...(cleanStationOverride !== undefined ? { stationName: cleanStationOverride } : {}),
      });
      await Promise.all([loadObservations(obsFilter), loadPrices(), loadStations()]);
      setBanner({
        type: 'success',
        text: `Verified & published ₦${Math.round(verifiedPrice).toLocaleString()}/L for ${effectiveStationName}${updateRegionalBenchmark ? ` and updated ${obs.stationState} (${obs.fuelType}) benchmark` : ''}.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to approve price observation.' });
    } finally {
      setObsActionId(null);
    }
  };

  const handleRejectObservation = async (obs: StationPriceObservationRecord) => {
    setObsActionId(obs.id);
    setBanner(null);
    try {
      await apiService.rejectStationPriceObservation(obs.id, 'Rejected by Admin during verification');
      await loadObservations(obsFilter);
      setBanner({
        type: 'success',
        text: `Rejected observation for ${obs.vehiclePlate} at ${obs.stationName}.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to reject price observation.' });
    } finally {
      setObsActionId(null);
    }
  };

  useEffect(() => {
    loadPrices();
    loadBrands();
    loadStations();
    loadObservations('ALL');
  }, []);

  const fuelStationsList = useMemo(
    () => stations.filter((s) => (s.stationType || 'FUEL').toUpperCase() !== 'EV'),
    [stations],
  );

  const evStationsList = useMemo(
    () => stations.filter((s) => {
      const t = (s.stationType || 'FUEL').toUpperCase();
      return t === 'EV' || t === 'HYBRID';
    }),
    [stations],
  );

  const approvedStationsCount = useMemo(
    () => fuelStationsList.filter((s) => s.isApproved).length,
    [fuelStationsList],
  );

  const approvedEvStationsCount = useMemo(
    () => evStationsList.filter((s) => s.isApproved).length,
    [evStationsList],
  );

  const activeStationsPool = activeTab === 'ev_stations' ? evStationsList : fuelStationsList;

  const stationStatesList = useMemo(() => {
    const pool = stationFilterMode === 'approved' ? activeStationsPool.filter((s) => s.isApproved) : activeStationsPool;
    return Array.from(new Set(pool.map((s) => s.state))).sort();
  }, [activeStationsPool, stationFilterMode]);

  const filteredStations = useMemo(() => {
    const q = stationSearch.trim().toLowerCase();
    return activeStationsPool.filter((st) => {
      if (stationFilterMode === 'approved' && !st.isApproved) return false;
      if (stationStateFilter !== 'All' && st.state !== stationStateFilter) return false;
      if (!q) return true;
      return `${st.name} ${st.brand} ${st.state} ${st.city || ''} ${st.location} ${st.connectorTypes || ''}`.toLowerCase().includes(q);
    });
  }, [activeStationsPool, stationFilterMode, stationStateFilter, stationSearch]);

  const openAddStationModal = (defaultType: 'FUEL' | 'EV' = 'FUEL') => {
    setEditingStation(null);
    setStationForm({
      name: '',
      brand: defaultType === 'EV' ? 'ESN Energy Network' : (brands[0]?.name || 'TotalEnergies'),
      stationType: defaultType,
      state: 'Lagos',
      city: '',
      location: '',
      pmsPrice: '',
      agoPrice: '',
      dpkPrice: '',
      cngPrice: '',
      evTariffPerKwh: defaultType === 'EV' ? '260' : '',
      connectorTypes: 'CCS2, Type 2, GB/T',
      chargerPowerKw: '60',
      powerStatus: 'SOLAR_BESS',
    });
    setShowStationModal(true);
  };

  const openEditStationModal = (st: AdminFuelStationRecord) => {
    setEditingStation(st);
    const stType = ((st.stationType || 'FUEL').toUpperCase() as 'FUEL' | 'EV' | 'HYBRID');
    setStationForm({
      name: st.name,
      brand: st.brand,
      stationType: stType,
      state: st.state,
      city: st.city || '',
      location: st.location,
      pmsPrice: st.pmsPrice != null ? String(Math.round(Number(st.pmsPrice))) : '',
      agoPrice: st.agoPrice != null ? String(Math.round(Number(st.agoPrice))) : '',
      dpkPrice: st.dpkPrice != null ? String(Math.round(Number(st.dpkPrice))) : '',
      cngPrice: st.cngPrice != null ? String(Math.round(Number(st.cngPrice))) : '',
      evTariffPerKwh: st.evTariffPerKwh != null ? String(Math.round(Number(st.evTariffPerKwh))) : '',
      connectorTypes: st.connectorTypes || 'CCS2, Type 2, GB/T',
      chargerPowerKw: st.chargerPowerKw != null ? String(Number(st.chargerPowerKw)) : '60',
      powerStatus: st.powerStatus || 'SOLAR_BESS',
    });
    setShowStationModal(true);
  };

  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stationForm.name.trim() || !stationForm.state.trim() || !stationForm.location.trim()) {
      setBanner({ type: 'error', text: 'Station name, state, and street address are required.' });
      return;
    }
    const toOptNum = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
    setSavingStation(true);
    setBanner(null);
    try {
      const isEvOrHybrid = stationForm.stationType === 'EV' || stationForm.stationType === 'HYBRID';
      const payload = {
        name: stationForm.name.trim(),
        brand: stationForm.brand.trim() || (stationForm.stationType === 'EV' ? 'ESN Energy Network' : 'Independent'),
        stationType: stationForm.stationType,
        state: stationForm.state.trim(),
        city: stationForm.city.trim() || undefined,
        location: stationForm.location.trim(),
        pmsPrice: stationForm.stationType === 'EV' ? null : toOptNum(stationForm.pmsPrice),
        agoPrice: stationForm.stationType === 'EV' ? null : toOptNum(stationForm.agoPrice),
        dpkPrice: stationForm.stationType === 'EV' ? null : toOptNum(stationForm.dpkPrice),
        cngPrice: stationForm.stationType === 'EV' ? null : toOptNum(stationForm.cngPrice),
        evTariffPerKwh: isEvOrHybrid ? toOptNum(stationForm.evTariffPerKwh) : null,
        connectorTypes: isEvOrHybrid ? (stationForm.connectorTypes.trim() || null) : null,
        chargerPowerKw: isEvOrHybrid ? toOptNum(stationForm.chargerPowerKw) : null,
        powerStatus: isEvOrHybrid ? (stationForm.powerStatus || 'ONLINE') : null,
        source: editingStation?.isApproved ? editingStation.source : (stationForm.stationType === 'EV' ? 'Admin Verified EV Network' : 'Admin Directory'),
      };
      if (editingStation) {
        await apiService.updateAdminFuelStation(editingStation.id, payload);
        setBanner({ type: 'success', text: `Updated "${payload.name}" in approved directory.` });
      } else {
        await apiService.createAdminFuelStation(payload);
        setBanner({ type: 'success', text: `Added "${payload.name}" to approved ${stationForm.stationType === 'EV' ? 'EV Charging' : 'Filling'} Stations directory.` });
      }
      setShowStationModal(false);
      await loadStations();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to save station.' });
    } finally {
      setSavingStation(false);
    }
  };

  const handleApproveDirectoryStation = async (st: AdminFuelStationRecord) => {
    try {
      await apiService.updateAdminFuelStation(st.id, { source: 'Admin Directory' });
      setBanner({ type: 'success', text: `Approved "${st.name}" — now visible to clients.` });
      await loadStations();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to approve filling station.' });
    }
  };

  const handleDeleteStation = async (st: AdminFuelStationRecord) => {
    if (!window.confirm(`Remove "${st.name}" from the filling stations directory?`)) return;
    try {
      await apiService.deleteAdminFuelStation(st.id);
      setStations((prev) => prev.filter((item) => item.id !== st.id));
      setBanner({ type: 'success', text: `Removed "${st.name}" from directory.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to delete filling station.' });
    }
  };

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter((b) =>
      `${b.name} ${b.website || ''} ${b.notes || ''}`.toLowerCase().includes(q)
    );
  }, [brands, brandSearch]);

  const openAddBrandModal = () => {
    setEditingBrand(null);
    setBrandForm({
      name: '',
      logoUrl: '',
      website: '',
      notes: '',
      isActive: true,
    });
    setShowBrandModal(true);
  };

  const openEditBrandModal = (b: AdminFuelBrandRecord) => {
    setEditingBrand(b);
    setBrandForm({
      name: b.name,
      logoUrl: b.logoUrl || '',
      website: b.website || '',
      notes: b.notes || '',
      isActive: b.isActive,
    });
    setShowBrandModal(true);
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setBanner({ type: 'error', text: 'Please choose an image file (PNG, JPG, WebP, or SVG).' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (file.type === 'image/svg+xml' || file.size < 60 * 1024) {
        setBrandForm((prev) => ({ ...prev, logoUrl: dataUrl }));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 240;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setBrandForm((prev) => ({ ...prev, logoUrl: canvas.toDataURL('image/png') }));
        } else {
          setBrandForm((prev) => ({ ...prev, logoUrl: dataUrl }));
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandForm.name.trim()) {
      setBanner({ type: 'error', text: 'Brand name is required.' });
      return;
    }
    setSavingBrand(true);
    setBanner(null);
    try {
      const payload = {
        name: brandForm.name.trim(),
        logoUrl: brandForm.logoUrl.trim() || null,
        website: brandForm.website.trim() || null,
        notes: brandForm.notes.trim() || null,
        isActive: brandForm.isActive,
      };
      if (editingBrand) {
        await apiService.updateAdminFuelBrand(editingBrand.id, payload);
        setBanner({
          type: 'success',
          text: `Updated "${payload.name}" — logo and brand info synced to all ${payload.name} filling stations!`,
        });
      } else {
        await apiService.createAdminFuelBrand(payload);
        setBanner({ type: 'success', text: `Added "${payload.name}" to Filling Station Brands.` });
      }
      setShowBrandModal(false);
      await loadBrands();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || err?.message || 'Failed to save brand.' });
    } finally {
      setSavingBrand(false);
    }
  };

  const handleDeleteBrand = async (b: AdminFuelBrandRecord) => {
    if (!window.confirm(`Delete brand "${b.name}"?`)) return;
    try {
      await apiService.deleteAdminFuelBrand(b.id);
      setBrands((prev) => prev.filter((item) => item.id !== b.id));
      setBanner({ type: 'success', text: `Deleted brand "${b.name}".` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to delete brand.' });
    }
  };

  const filteredPrices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prices.filter((p) => {
      if (fuelFilter !== 'ALL' && p.fuelType !== fuelFilter) return false;
      if (!q) return true;
      return (
        p.state.toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q) ||
        p.fuelType.toLowerCase().includes(q)
      );
    });
  }, [prices, search, fuelFilter]);

  const stats = useMemo(() => {
    const uniqueStates = new Set(prices.filter((p) => p.state !== 'National Default').map((p) => p.state));
    const pmsRows = prices.filter((p) => p.fuelType === 'PMS' && p.state !== 'National Default');
    const agoRows = prices.filter((p) => p.fuelType === 'AGO' && p.state !== 'National Default');
    const avgPms = pmsRows.length > 0 ? pmsRows.reduce((s, r) => s + Number(r.pricePerLitre), 0) / pmsRows.length : 0;
    const avgAgo = agoRows.length > 0 ? agoRows.reduce((s, r) => s + Number(r.pricePerLitre), 0) / agoRows.length : 0;
    const latestUpdate = prices.reduce<Date | null>((max, r) => {
      const d = new Date(r.updatedAt);
      if (isNaN(d.getTime())) return max;
      return !max || d > max ? d : max;
    }, null);
    return {
      statesCount: uniqueStates.size,
      avgPms: Math.round(avgPms),
      avgAgo: Math.round(avgAgo),
      latestUpdate,
    };
  }, [prices]);

  const handleSaveInline = async (record: RegionalFuelPriceRecord) => {
    const parsed = Number(editValue);
    if (isNaN(parsed) || parsed <= 0) {
      setBanner({ type: 'error', text: 'Please enter a valid positive Naira price per litre.' });
      return;
    }
    setSavingId(record.id);
    setBanner(null);
    try {
      const updated = await apiService.updateRegionalFuelPrice(record.id, {
        pricePerLitre: parsed,
        source: 'Admin Updated',
      });
      setPrices((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setEditingId(null);
      setBanner({
        type: 'success',
        text: `Updated ${updated.state} (${updated.fuelType}) benchmark to ₦${Number(updated.pricePerLitre).toLocaleString()}/L.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to update price.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(newPrice);
    if (!newState.trim() || isNaN(parsed) || parsed <= 0) {
      setBanner({ type: 'error', text: 'State name and valid price per litre are required.' });
      return;
    }
    setAdding(true);
    setBanner(null);
    try {
      const saved = await apiService.upsertRegionalFuelPrice({
        state: newState.trim(),
        city: newCity.trim() || undefined,
        fuelType: newFuelType,
        pricePerLitre: parsed,
        source: 'Admin Benchmark',
      });
      setPrices((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
      });
      setShowAddModal(false);
      setNewState('');
      setNewCity('');
      setNewPrice('');
      setBanner({
        type: 'success',
        text: `Saved ${saved.state} (${saved.fuelType}) at ₦${Number(saved.pricePerLitre).toLocaleString()}/L.`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to save regional benchmark.' });
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (record: RegionalFuelPriceRecord) => {
    if (record.state === 'National Default') {
      setBanner({ type: 'error', text: 'National Default cannot be deleted (you can edit its price).' });
      return;
    }
    if (!window.confirm(`Delete ${record.state} (${record.fuelType}) benchmark?`)) return;
    try {
      await apiService.deleteRegionalFuelPrice(record.id);
      setPrices((prev) => prev.filter((p) => p.id !== record.id));
      setBanner({ type: 'success', text: `Deleted ${record.state} (${record.fuelType}).` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to delete entry.' });
    }
  };

  const handleTestResolve = async (latNum?: number, lngNum?: number) => {
    const lat = latNum ?? Number(testLat);
    const lng = lngNum ?? Number(testLng);
    if (isNaN(lat) || isNaN(lng)) return;
    setTestLoading(true);
    try {
      const res = await apiService.resolveRegionalFuelPrice({ lat, lng, fuelType: testFuel });
      setTestResult(res);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'GPS lookup failed.' });
    } finally {
      setTestLoading(false);
    }
  };

  const handleAutoLearnFleet = async () => {
    setLearningLoading(true);
    setBanner(null);
    try {
      const res = await apiService.recalculateRegionalPricesFromFleet(30);
      await loadPrices();
      if (res.statesUpdated > 0) {
        const summaryText = res.updated
          .map((u) => `${u.state} (${u.fuelType}): ₦${u.medianPrice.toLocaleString()}/L from ${u.sampleCount} refuels`)
          .join(' • ');
        setBanner({
          type: 'success',
          text: `Auto-Learned from ${res.samplesAnalyzed} verified fleet refuels — updated ${res.statesUpdated} state(s): ${summaryText}`,
        });
      } else {
        setBanner({
          type: 'success',
          text: `Analyzed ${res.samplesAnalyzed} verified fleet refuel(s) over the last 30 days. At least 2 GPS-matched refuels per state are needed before overwriting a state benchmark.`,
        });
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to run fleet auto-learning.' });
    } finally {
      setLearningLoading(false);
    }
  };

  const handleSyncExternalFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedSyncing(true);
    setBanner(null);
    try {
      const res = await apiService.syncRegionalPricesFromFeed({
        feedUrl: feedUrl.trim() || undefined,
        apiKey: feedApiKey.trim() || undefined,
      });
      await loadPrices();
      setShowFeedModal(false);
      setBanner({
        type: 'success',
        text: `Synced ${res.updatedCount} regional price(s) from external feed (${res.sourceUrl}).`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'External feed sync failed.',
      });
    } finally {
      setFeedSyncing(false);
    }
  };

  return (
    <div className="rfp-page">
      <div className="rfp-header">
        <div>
          <h1>Regional Fuel Price Benchmarks</h1>
          <p>
            Manage per-state petrol (PMS) and diesel (AGO) pump prices used for GPS-matched refuel benchmarking and fraud reconciliation.
          </p>
        </div>
        <div className="rfp-header-actions">
          <button
            className="rfp-btn rfp-btn-secondary"
            onClick={handleAutoLearnFleet}
            disabled={learningLoading}
            title="Compute rolling median ₦/L per state from verified fleet refuels (spend ÷ OBD tank ΔL)"
          >
            <i className="fi fi-rr-microchip" style={{ fontSize: 15, color: '#f97316', lineHeight: 1 }} aria-hidden="true" />
            <span>{learningLoading ? 'Learning...' : 'Auto-Learn from Fleet'}</span>
          </button>
          <button
            className="rfp-btn rfp-btn-secondary"
            onClick={() => setShowFeedModal(true)}
            title="Sync from Fuel Price Watch, PetroleumPrice.ng, or custom JSON API"
          >
            <CloudDownload size={15} />
            <span>Sync External Feed</span>
          </button>
          <button className="rfp-btn rfp-btn-secondary" onClick={loadPrices} disabled={loading}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
          <button className="rfp-btn rfp-btn-primary" onClick={() => setShowAddModal(true)}>
            <Plus size={16} />
            <span>Add State / City</span>
          </button>
        </div>
      </div>

      {banner && (
        <div className={`rfp-banner ${banner.type === 'success' ? 'rfp-banner-success' : 'rfp-banner-error'}`}>
          {banner.text}
        </div>
      )}

      {pendingObsCount > 0 && (() => {
        const latest = observations.find((o) => o.status === 'PENDING') || observations[0];
        return (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '12px 16px',
              marginBottom: '16px',
              borderRadius: '12px',
              background: '#fff7ed',
              border: '1px solid #fed7aa',
              color: '#9a3412',
              fontSize: '13px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Bell size={16} color="#ea580c" />
              <span>
                <strong>{pendingObsCount} fuel purchase{pendingObsCount > 1 ? 's' : ''} awaiting price verification</strong>
                {latest ? (
                  <> — Vehicle <strong>{latest.vehiclePlate}</strong> bought <strong>{Number(latest.litresAdded).toFixed(1)} L</strong> for <strong>₦{Math.round(Number(latest.amountPaid)).toLocaleString()}</strong> (<strong>₦{Math.round(Number(latest.calculatedPricePerLitre)).toLocaleString()}/L</strong>) at <strong>{latest.stationName}</strong>.</>
                ) : null}
              </span>
            </div>
            {activeTab !== 'verification' && (
              <button
                type="button"
                className="rfp-btn rfp-btn-primary"
                style={{ padding: '6px 12px', fontSize: '12px', whiteSpace: 'nowrap' }}
                onClick={() => setActiveTab('verification')}
              >
                Verify Prices
              </button>
            )}
          </div>
        );
      })()}

      {/* Section Tabs: State Benchmarks vs Price Verification Queue vs Filling Station Brands */}
      <div className="rfp-tabs">
        <button
          type="button"
          className={`rfp-tab-btn ${activeTab === 'benchmarks' ? 'active' : ''}`}
          onClick={() => setActiveTab('benchmarks')}
        >
          <Fuel size={15} />
          <span>State Benchmarks ({prices.length})</span>
        </button>
        <button
          type="button"
          className={`rfp-tab-btn ${activeTab === 'verification' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('verification');
            loadObservations(obsFilter);
          }}
        >
          <Bell size={15} />
          <span>Price Verification ({pendingObsCount > 0 ? `${pendingObsCount} Pending` : observations.length})</span>
        </button>
        <button
          type="button"
          className={`rfp-tab-btn ${activeTab === 'stations' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('stations');
            setStationStateFilter('All');
            loadStations();
          }}
        >
          <MapPin size={15} />
          <span>Filling Stations ({approvedStationsCount})</span>
        </button>
        <button
          type="button"
          className={`rfp-tab-btn ${activeTab === 'ev_stations' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('ev_stations');
            setStationStateFilter('All');
            loadStations();
          }}
        >
          <BatteryCharging size={15} />
          <span>EV Charging Stations ({approvedEvStationsCount})</span>
        </button>
        <button
          type="button"
          className={`rfp-tab-btn ${activeTab === 'brands' ? 'active' : ''}`}
          onClick={() => setActiveTab('brands')}
        >
          <Building2 size={15} />
          <span>Filling Station Brands ({brands.length})</span>
        </button>
      </div>

      {activeTab === 'stations' || activeTab === 'ev_stations' ? (
        <div className="rfp-card">
          <div className="rfp-toolbar">
            <div className="rfp-filters">
              <div style={{ display: 'inline-flex', gap: '6px' }}>
                <button
                  type="button"
                  className={`rfp-btn ${stationFilterMode === 'approved' ? 'rfp-btn-primary' : 'rfp-btn-secondary'}`}
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                  onClick={() => setStationFilterMode('approved')}
                >
                  Approved Only ({activeTab === 'ev_stations' ? approvedEvStationsCount : approvedStationsCount})
                </button>
                <button
                  type="button"
                  className={`rfp-btn ${stationFilterMode === 'all' ? 'rfp-btn-primary' : 'rfp-btn-secondary'}`}
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                  onClick={() => setStationFilterMode('all')}
                >
                  All ({activeStationsPool.length})
                </button>
              </div>
              <input
                type="text"
                className="rfp-input"
                style={{ minWidth: '220px' }}
                placeholder={activeTab === 'ev_stations' ? 'Search EV hub, operator, CCS2/GB/T...' : 'Search station, brand, street...'}
                value={stationSearch}
                onChange={(e) => setStationSearch(e.target.value)}
              />
              <select
                className="rfp-select"
                value={stationStateFilter}
                onChange={(e) => setStationStateFilter(e.target.value)}
              >
                <option value="All">All States</option>
                {stationStatesList.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="rfp-btn rfp-btn-primary"
              onClick={() => openAddStationModal(activeTab === 'ev_stations' ? 'EV' : 'FUEL')}
            >
              <Plus size={15} />
              <span>{activeTab === 'ev_stations' ? 'Add EV Charging Station' : 'Add Approved Station'}</span>
            </button>
          </div>

          <div className="rfp-table-wrap">
            <table className="rfp-table">
              <thead>
                <tr>
                  <th>{activeTab === 'ev_stations' ? 'EV Charging Station' : 'Filling Station'}</th>
                  <th>State / Location</th>
                  <th>{activeTab === 'ev_stations' ? 'Tariff (₦/kWh)' : 'PMS (₦/L)'}</th>
                  <th>{activeTab === 'ev_stations' ? 'Connectors & Output' : 'AGO / CNG'}</th>
                  <th>Status &amp; Source</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {stationsLoading && stations.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: '#6b7280' }}>
                      Loading filling stations directory...
                    </td>
                  </tr>
                ) : filteredStations.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: '#6b7280' }}>
                      {stationFilterMode === 'approved'
                        ? 'No approved filling stations yet. Approve a refuel on Price Verification or add a station manually.'
                        : 'No filling stations match your filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredStations.map((st) => (
                    <tr key={st.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: '#111827' }}>{st.name}</div>
                        <div style={{ fontSize: '11px', color: '#6b7280' }}>{st.brand}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '12px', color: '#374151' }}>{st.state}{st.city ? ` • ${st.city}` : ''}</div>
                        <div style={{ fontSize: '11px', color: '#6b7280', maxWidth: '260px' }}>{st.location}</div>
                      </td>
                      {activeTab === 'ev_stations' ? (
                        <>
                          <td style={{ fontWeight: 700, color: '#7c3aed' }}>
                            {st.evTariffPerKwh != null ? `₦${Math.round(Number(st.evTariffPerKwh)).toLocaleString()}/kWh` : '—'}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: '#111827' }}>
                              {st.connectorTypes || 'CCS2, Type 2'}
                            </div>
                            <div style={{ fontSize: '11px', color: '#059669' }}>
                              {st.chargerPowerKw != null ? `${Number(st.chargerPowerKw)} kW` : 'AC/DC'}
                              {st.powerStatus ? ` • ${st.powerStatus.replace(/_/g, ' ')}` : ''}
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td style={{ fontWeight: 700, color: '#ea580c' }}>
                            {st.pmsPrice != null ? `₦${Math.round(Number(st.pmsPrice)).toLocaleString()}` : '—'}
                          </td>
                          <td style={{ fontWeight: 600, color: '#1d4ed8' }}>
                            {st.agoPrice != null ? `₦${Math.round(Number(st.agoPrice)).toLocaleString()}` : '—'}
                            {st.cngPrice != null && (
                              <div style={{ fontSize: '11px', color: '#059669' }}>
                                CNG: ₦{Math.round(Number(st.cngPrice)).toLocaleString()}/SCM
                              </div>
                            )}
                          </td>
                        </>
                      )}
                      <td>
                        <span
                          className="rfp-badge"
                          style={
                            st.isApproved
                              ? { background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0' }
                              : { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' }
                          }
                        >
                          {st.isApproved ? 'Approved (Client Visible)' : 'Unverified / Hidden'}
                        </span>
                        <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '3px' }}>
                          {st.source}{st.lastUpdated ? ` • ${new Date(st.lastUpdated).toLocaleDateString()}` : ''}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          {!st.isApproved && (
                            <button
                              type="button"
                              className="rfp-btn rfp-btn-primary"
                              style={{ padding: '5px 10px', fontSize: '12px' }}
                              onClick={() => handleApproveDirectoryStation(st)}
                            >
                              <CheckCircle2 size={13} />
                              <span>Approve</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="rfp-btn rfp-btn-secondary"
                            style={{ padding: '5px 10px', fontSize: '12px' }}
                            onClick={() => openEditStationModal(st)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="rfp-btn rfp-btn-danger"
                            title="Remove station"
                            onClick={() => handleDeleteStation(st)}
                          >
                            <Trash2 size={13} />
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
      ) : activeTab === 'verification' ? (
        <div className="rfp-card">
          <div className="rfp-toolbar">
            <div className="rfp-filters">
              {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`rfp-btn ${obsFilter === st ? 'rfp-btn-primary' : 'rfp-btn-secondary'}`}
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                  onClick={() => {
                    setObsFilter(st);
                    loadObservations(st);
                  }}
                >
                  {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="rfp-btn rfp-btn-secondary"
              onClick={handleSweepAndRefresh}
              disabled={obsLoading}
            >
              <RefreshCw size={14} />
              <span>{obsLoading ? 'Scanning...' : 'Scan & Refresh Queue'}</span>
            </button>
          </div>

          <div className="rfp-table-wrap">
            <table className="rfp-table">
              <thead>
                <tr>
                  <th>Detected</th>
                  <th>Vehicle</th>
                  <th>Filling Station</th>
                  <th>Amount Paid</th>
                  <th>Litres Added (ΔL)</th>
                  <th>Calculated ₦/L</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {obsLoading && observations.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: '#6b7280' }}>
                      Loading detected station refuels...
                    </td>
                  </tr>
                ) : observations.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: '#6b7280' }}>
                      No station fuel purchases detected yet. When a tracked vehicle stops at a filling station and refuels with an Onafriq card, it will appear here automatically for price verification.
                    </td>
                  </tr>
                ) : (
                  observations.map((obs) => {
                    const defaultPrice = Math.round(Number(obs.calculatedPricePerLitre));
                    const rawInput = obsPriceOverrides[obs.id];
                    const effectivePrice =
                      obs.status === 'PENDING' && rawInput != null && rawInput.trim() !== '' && Number.isFinite(Number(rawInput))
                        ? Number(rawInput)
                        : Number(obs.calculatedPricePerLitre);
                    const effectiveLitres =
                      effectivePrice > 0 && Number(obs.amountPaid) > 0 && rawInput != null && rawInput.trim() !== ''
                        ? Number(obs.amountPaid) / effectivePrice
                        : Number(obs.litresAdded);
                    const bm = obs.benchmarkPriceAtTime != null ? Number(obs.benchmarkPriceAtTime) : 0;
                    const variance =
                      bm > 0 && effectivePrice > 0
                        ? ((effectivePrice - bm) / bm) * 100
                        : obs.variancePercent != null
                          ? Number(obs.variancePercent)
                          : null;
                    const busy = obsActionId === obs.id;
                    return (
                      <tr key={obs.id}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '12px', color: '#4b5563' }}>
                          {new Date(obs.detectedAt).toLocaleString()}
                        </td>
                        <td style={{ fontWeight: 600 }}>{obs.vehiclePlate}</td>
                        <td>
                          {obs.status === 'PENDING' ? (
                            <input
                              type="text"
                              value={obsStationOverrides[obs.id] ?? obs.stationName}
                              onChange={(e) =>
                                setObsStationOverrides((prev) => ({ ...prev, [obs.id]: e.target.value }))
                              }
                              title="Confirm or edit the filling station name before approving"
                              style={{
                                width: '100%',
                                minWidth: '210px',
                                padding: '4px 8px',
                                border: '1px solid #d1d5db',
                                borderRadius: '6px',
                                fontWeight: 600,
                                fontSize: '13px',
                                color: '#111827',
                                marginBottom: '3px',
                              }}
                            />
                          ) : (
                            <div style={{ fontWeight: 600 }}>{obs.stationName}</div>
                          )}
                          <div style={{ fontSize: '11px', color: '#6b7280' }}>{obs.stationState} • {obs.fuelType}</div>
                        </td>
                        <td style={{ fontWeight: 600 }}>₦{Math.round(Number(obs.amountPaid)).toLocaleString()}</td>
                        <td>{effectiveLitres.toFixed(1)} L</td>
                        <td>
                          {obs.status === 'PENDING' ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ fontWeight: 700, color: '#ea580c' }}>₦</span>
                              <input
                                type="number"
                                min={300}
                                max={5000}
                                value={rawInput ?? String(defaultPrice)}
                                onChange={(e) =>
                                  setObsPriceOverrides((prev) => ({ ...prev, [obs.id]: e.target.value }))
                                }
                                title="Adjust verified pump price (₦/L) if receipt differs"
                                style={{
                                  width: '74px',
                                  padding: '3px 6px',
                                  border: '1px solid #d1d5db',
                                  borderRadius: '6px',
                                  fontWeight: 700,
                                  color: '#ea580c',
                                  fontSize: '13px',
                                }}
                              />
                              <span style={{ fontSize: '12px', color: '#6b7280' }}>/L</span>
                            </div>
                          ) : (
                            <div style={{ fontWeight: 700, color: '#ea580c' }}>₦{Math.round(effectivePrice).toLocaleString()}/L</div>
                          )}
                          {variance != null && (
                            <div style={{ fontSize: '11px', color: Math.abs(variance) > 15 ? '#dc2626' : '#6b7280' }}>
                              {variance > 0 ? `+${variance.toFixed(1)}%` : `${variance.toFixed(1)}%`} vs benchmark
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: '12px',
                              fontWeight: 600,
                              color:
                                obs.status === 'APPROVED'
                                  ? '#15803d'
                                  : obs.status === 'REJECTED'
                                    ? '#b91c1c'
                                    : '#b45309',
                            }}
                          >
                            {obs.status === 'PENDING' ? 'Pending Verification' : obs.status === 'APPROVED' ? 'Approved' : 'Rejected'}
                          </span>
                          {obs.reviewedBy && (
                            <div style={{ fontSize: '11px', color: '#6b7280' }}>by {obs.reviewedBy}</div>
                          )}
                        </td>
                        <td>
                          {obs.status === 'PENDING' ? (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="rfp-btn rfp-btn-primary"
                                style={{ padding: '5px 10px', fontSize: '12px' }}
                                disabled={busy}
                                onClick={() => handleApproveObservation(obs, false)}
                                title="Approve and publish this pump price to the filling station"
                              >
                                <CheckCircle2 size={13} />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                className="rfp-btn rfp-btn-secondary"
                                style={{ padding: '5px 10px', fontSize: '12px' }}
                                disabled={busy}
                                onClick={() => handleApproveObservation(obs, true)}
                                title="Approve station price AND update the state benchmark"
                              >
                                <span>+ State</span>
                              </button>
                              <button
                                type="button"
                                className="rfp-btn rfp-btn-secondary"
                                style={{ padding: '5px 10px', fontSize: '12px', color: '#b91c1c' }}
                                disabled={busy}
                                onClick={() => handleRejectObservation(obs)}
                              >
                                <XCircle size={13} />
                                <span>Reject</span>
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: '#9ca3af' }}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'brands' ? (
        <div className="rfp-card">
          <div className="rfp-toolbar">
            <div className="rfp-filters">
              <input
                type="text"
                className="rfp-input"
                style={{ minWidth: '260px' }}
                placeholder="Search brand name, website, notes..."
                value={brandSearch}
                onChange={(e) => setBrandSearch(e.target.value)}
              />
            </div>
            <button className="rfp-btn rfp-btn-primary" onClick={openAddBrandModal}>
              <Plus size={15} />
              <span>Add Brand</span>
            </button>
          </div>

          <div className="rfp-table-wrap">
            <table className="rfp-table">
              <thead>
                <tr>
                  <th>Logo</th>
                  <th>Brand Name</th>
                  <th>Linked Stations</th>
                  <th>Website</th>
                  <th>Notes</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {brandsLoading ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: '#6b7280' }}>
                      Loading filling station brands...
                    </td>
                  </tr>
                ) : filteredBrands.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: '#6b7280' }}>
                      No filling station brands match your search.
                    </td>
                  </tr>
                ) : (
                  filteredBrands.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <div className={`rfp-logo-thumb ${!b.logoUrl ? 'rfp-logo-placeholder' : ''}`}>
                          {b.logoUrl ? (
                            <img src={b.logoUrl} alt={b.name} />
                          ) : (
                            <span>{b.name.slice(0, 2).toUpperCase()}</span>
                          )}
                        </div>
                      </td>
                      <td style={{ fontWeight: 700, color: '#111827', fontSize: '14px' }}>{b.name}</td>
                      <td style={{ fontWeight: 600, color: '#4b5563' }}>
                        {b.stationCount ?? 0} station{(b.stationCount ?? 0) === 1 ? '' : 's'}
                      </td>
                      <td style={{ fontSize: '12px' }}>
                        {b.website ? (
                          <a href={b.website} target="_blank" rel="noopener noreferrer" style={{ color: '#ea580c', textDecoration: 'none', fontWeight: 600 }}>
                            {b.website.replace(/^https?:\/\//, '')} ↗
                          </a>
                        ) : (
                          <span style={{ color: '#9ca3af' }}>—</span>
                        )}
                      </td>
                      <td style={{ fontSize: '12px', color: '#6b7280', maxWidth: '240px' }}>{b.notes || '—'}</td>
                      <td>
                        <span
                          className="rfp-badge"
                          style={
                            b.isActive
                              ? { background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0' }
                              : { background: '#f3f4f6', color: '#6b7280', border: '1px solid #e5e7eb' }
                          }
                        >
                          {b.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <button
                            className="rfp-btn rfp-btn-secondary"
                            style={{ padding: '6px 12px', fontSize: '12px' }}
                            onClick={() => openEditBrandModal(b)}
                          >
                            <ImagePlus size={13} />
                            <span>Edit / Logo</span>
                          </button>
                          <button
                            className="rfp-btn rfp-btn-danger"
                            title="Delete brand"
                            onClick={() => handleDeleteBrand(b)}
                          >
                            <Trash2 size={13} />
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
      ) : (
        <>
          {/* Summary KPIs */}
      <div className="rfp-stats-grid">
        <div className="rfp-stat-card">
          <div className="rfp-stat-label">States Configured</div>
          <div className="rfp-stat-value">{stats.statesCount}</div>
          <div className="rfp-stat-sub">Plus National Default fallback</div>
        </div>
        <div className="rfp-stat-card">
          <div className="rfp-stat-label">Avg PMS (Petrol)</div>
          <div className="rfp-stat-value" style={{ color: '#ea580c' }}>
            ₦{stats.avgPms.toLocaleString()}/L
          </div>
          <div className="rfp-stat-sub">Across configured states</div>
        </div>
        <div className="rfp-stat-card">
          <div className="rfp-stat-label">Avg AGO (Diesel)</div>
          <div className="rfp-stat-value" style={{ color: '#1d4ed8' }}>
            ₦{stats.avgAgo.toLocaleString()}/L
          </div>
          <div className="rfp-stat-sub">Across configured states</div>
        </div>
        <div className="rfp-stat-card">
          <div className="rfp-stat-label">Last Price Update</div>
          <div className="rfp-stat-value" style={{ fontSize: '18px', marginTop: '10px' }}>
            {stats.latestUpdate ? stats.latestUpdate.toLocaleDateString() : '—'}
          </div>
          <div className="rfp-stat-sub">
            {stats.latestUpdate ? stats.latestUpdate.toLocaleTimeString() : 'Not updated yet'}
          </div>
        </div>
      </div>

      {/* Live GPS Region Benchmark Tester */}
      <div className="rfp-card">
        <div className="rfp-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#111827' }}>
            <MapPin size={17} color="#f97316" />
            <span>GPS Refuel Region Tester</span>
          </div>
          <span style={{ fontSize: '12px', color: '#6b7280' }}>
            Verify which state benchmark applies when a vehicle refuels at any GPS coordinate
          </span>
        </div>
        <div className="rfp-tester-body">
          <div className="rfp-presets">
            {GPS_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="rfp-preset-btn"
                onClick={() => {
                  setTestLat(String(p.lat));
                  setTestLng(String(p.lng));
                  handleTestResolve(p.lat, p.lng);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="rfp-filters">
            <input
              className="rfp-input"
              value={testLat}
              onChange={(e) => setTestLat(e.target.value)}
              placeholder="Latitude (e.g. 7.3775)"
            />
            <input
              className="rfp-input"
              value={testLng}
              onChange={(e) => setTestLng(e.target.value)}
              placeholder="Longitude (e.g. 3.9470)"
            />
            <select
              className="rfp-select"
              value={testFuel}
              onChange={(e) => setTestFuel(e.target.value as 'PMS' | 'AGO')}
            >
              <option value="PMS">PMS (Petrol)</option>
              <option value="AGO">AGO (Diesel)</option>
            </select>
            <button
              className="rfp-btn rfp-btn-primary"
              onClick={() => handleTestResolve()}
              disabled={testLoading}
            >
              <Fuel size={14} />
              <span>{testLoading ? 'Resolving...' : 'Resolve Benchmark'}</span>
            </button>
          </div>
          {testResult && (
            <div className="rfp-tester-result">
              <div>
                <div style={{ fontSize: '12px', color: '#166534', fontWeight: 700 }}>
                  Matched Region: {testResult.state} {testResult.city ? `(${testResult.city})` : ''}
                </div>
                <div style={{ fontSize: '12px', color: '#4b5563', marginTop: '2px' }}>
                  GPS Address: {testResult.address || 'N/A'}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '20px', fontWeight: 800, color: '#15803d' }}>
                  ₦{Number(testResult.pricePerLitre).toLocaleString()}/L
                </div>
                <div style={{ fontSize: '11px', color: '#4b5563' }}>
                  {testResult.fuelType} • {testResult.matched ? 'Exact State Match' : 'National Fallback'}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Prices Table */}
      <div className="rfp-card">
        <div className="rfp-toolbar">
          <div className="rfp-filters">
            <input
              type="search"
              aria-label="Search state or city"
              className="rfp-input"
              style={{ minWidth: '290px' }}
              placeholder="Search state or city (e.g. Lagos, Ibadan)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="rfp-select"
              value={fuelFilter}
              onChange={(e) => setFuelFilter(e.target.value as 'ALL' | 'PMS' | 'AGO' | 'DPK')}
            >
              <option value="ALL">All Fuel Types</option>
              <option value="PMS">PMS (Petrol)</option>
              <option value="AGO">AGO (Diesel)</option>
              <option value="DPK">DPK (Kerosene)</option>
            </select>
          </div>
          <span style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>
            Showing {filteredPrices.length} of {prices.length} benchmarks
          </span>
        </div>

        <div className="rfp-table-wrap">
          <table className="rfp-table">
            <thead>
              <tr>
                <th>State / Region</th>
                <th>Major Cities</th>
                <th>Fuel Type</th>
                <th>Benchmark Price (₦/L)</th>
                <th>Source</th>
                <th>Updated By</th>
                <th>Last Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: '#6b7280' }}>
                    Loading regional fuel benchmarks...
                  </td>
                </tr>
              ) : filteredPrices.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: '#6b7280' }}>
                    No regional benchmarks match your filter.
                  </td>
                </tr>
              ) : (
                filteredPrices.map((row) => {
                  const isEditing = editingId === row.id;
                  return (
                    <tr key={row.id}>
                      <td style={{ fontWeight: 700, color: '#111827' }}>{row.state}</td>
                      <td style={{ color: '#6b7280' }}>{row.city || '—'}</td>
                      <td>
                        <span
                          className={`rfp-badge ${
                            row.fuelType === 'PMS'
                              ? 'rfp-badge-pms'
                              : row.fuelType === 'AGO'
                                ? 'rfp-badge-ago'
                                : 'rfp-badge-dpk'
                          }`}
                        >
                          {row.fuelType}
                        </span>
                      </td>
                      <td>
                        {isEditing ? (
                          <input
                            type="number"
                            step="1"
                            className="rfp-price-input"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            autoFocus
                          />
                        ) : (
                          <strong style={{ fontSize: '14px' }}>
                            ₦{Number(row.pricePerLitre).toLocaleString()}
                          </strong>
                        )}
                      </td>
                      <td style={{ color: '#6b7280', fontSize: '12px' }}>{row.source}</td>
                      <td style={{ color: '#6b7280', fontSize: '12px' }}>{row.updatedBy || 'System'}</td>
                      <td style={{ color: '#6b7280', fontSize: '12px' }}>
                        {row.updatedAt ? new Date(row.updatedAt).toLocaleString() : '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          {isEditing ? (
                            <>
                              <button
                                className="rfp-btn rfp-btn-save"
                                disabled={savingId === row.id}
                                onClick={() => handleSaveInline(row)}
                              >
                                <Save size={13} />
                                <span>{savingId === row.id ? 'Saving...' : 'Save'}</span>
                              </button>
                              <button
                                className="rfp-btn rfp-btn-secondary"
                                style={{ padding: '6px 10px', fontSize: '12px' }}
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                className="rfp-btn rfp-btn-secondary"
                                style={{ padding: '6px 12px', fontSize: '12px' }}
                                onClick={() => {
                                  setEditingId(row.id);
                                  setEditValue(String(Number(row.pricePerLitre)));
                                }}
                              >
                                Edit Price
                              </button>
                              {row.state !== 'National Default' && (
                                <button
                                  className="rfp-btn rfp-btn-danger"
                                  title="Delete benchmark"
                                  onClick={() => handleDelete(row)}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Add / Edit Filling Station Brand Modal */}
      {showBrandModal && (
        <div className="rfp-modal-backdrop" onClick={() => setShowBrandModal(false)}>
          <div className="rfp-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <h3>{editingBrand ? 'Edit Filling Station Brand' : 'Add Filling Station Brand'}</h3>
            <form onSubmit={handleSaveBrand}>
              <div className="rfp-form-group">
                <label>Brand Logo</label>
                <div className="rfp-logo-upload-box">
                  <div className={`rfp-logo-thumb ${!brandForm.logoUrl ? 'rfp-logo-placeholder' : ''}`} style={{ width: '58px', height: '58px' }}>
                    {brandForm.logoUrl ? (
                      <img src={brandForm.logoUrl} alt="Logo preview" />
                    ) : (
                      <span>{(brandForm.name || 'FS').slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileUpload}
                      style={{ fontSize: '12px', marginBottom: '6px', width: '100%' }}
                    />
                    <input
                      type="text"
                      className="rfp-input"
                      style={{ width: '100%', fontSize: '12px', padding: '6px 10px' }}
                      placeholder="Or paste logo image URL (https://...)"
                      value={brandForm.logoUrl.startsWith('data:') ? '' : brandForm.logoUrl}
                      onChange={(e) => setBrandForm({ ...brandForm, logoUrl: e.target.value })}
                    />
                  </div>
                  {brandForm.logoUrl && (
                    <button
                      type="button"
                      className="rfp-btn rfp-btn-danger"
                      onClick={() => setBrandForm({ ...brandForm, logoUrl: '' })}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <p style={{ fontSize: '11px', color: '#6b7280', marginTop: '6px', marginBottom: 0 }}>
                  Automatically updates the logo across every filling station of this brand on the Client Portal.
                </p>
              </div>

              <div className="rfp-form-group">
                <label>Brand Name</label>
                <input
                  type="text"
                  className="rfp-input"
                  value={brandForm.name}
                  onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                  placeholder="e.g. TotalEnergies, NNPC Retail, Mobil (11Plc)"
                  required
                />
              </div>

              <div className="rfp-form-group">
                <label>Official Website (optional)</label>
                <input
                  type="url"
                  className="rfp-input"
                  value={brandForm.website}
                  onChange={(e) => setBrandForm({ ...brandForm, website: e.target.value })}
                  placeholder="https://totalenergies.ng"
                />
              </div>

              <div className="rfp-form-group">
                <label>Notes / Description (optional)</label>
                <input
                  type="text"
                  className="rfp-input"
                  value={brandForm.notes}
                  onChange={(e) => setBrandForm({ ...brandForm, notes: e.target.value })}
                  placeholder="e.g. Major national retail network, accepts Onafriq cards"
                />
              </div>

              <div className="rfp-form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={brandForm.isActive}
                    onChange={(e) => setBrandForm({ ...brandForm, isActive: e.target.checked })}
                    style={{ width: 'auto' }}
                  />
                  <span>Active Brand</span>
                </label>
              </div>

              <div className="rfp-modal-actions">
                <button type="button" className="rfp-btn rfp-btn-secondary" onClick={() => setShowBrandModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="rfp-btn rfp-btn-primary" disabled={savingBrand}>
                  {savingBrand ? 'Saving...' : 'Save Brand'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Upsert Modal */}
      {showAddModal && (
        <div className="rfp-modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="rfp-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Add or Update State Benchmark</h3>
            <form onSubmit={handleAddSubmit}>
              <div className="rfp-form-group">
                <label>State / Region Name</label>
                <input
                  type="text"
                  className="rfp-input"
                  placeholder="e.g. Oyo, Lagos, FCT Abuja, Borno"
                  value={newState}
                  onChange={(e) => setNewState(e.target.value)}
                  required
                />
              </div>
              <div className="rfp-form-group">
                <label>Major City / Corridor (optional)</label>
                <input
                  type="text"
                  className="rfp-input"
                  placeholder="e.g. Ibadan, Ikeja, Port Harcourt"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                />
              </div>
              <div className="rfp-form-group">
                <label>Fuel Type</label>
                <select
                  className="rfp-select"
                  value={newFuelType}
                  onChange={(e) => setNewFuelType(e.target.value as 'PMS' | 'AGO' | 'DPK')}
                >
                  <option value="PMS">PMS (Petrol)</option>
                  <option value="AGO">AGO (Diesel)</option>
                  <option value="DPK">DPK (Kerosene)</option>
                </select>
              </div>
              <div className="rfp-form-group">
                <label>Benchmark Price per Litre (₦)</label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  className="rfp-input"
                  placeholder="e.g. 1385"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  required
                />
              </div>
              <div className="rfp-modal-actions">
                <button type="button" className="rfp-btn rfp-btn-secondary" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="rfp-btn rfp-btn-primary" disabled={adding}>
                  {adding ? 'Saving...' : 'Save Benchmark'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* External Feed Sync Modal */}
      {showFeedModal && (
        <div className="rfp-modal-backdrop" onClick={() => setShowFeedModal(false)}>
          <div className="rfp-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Sync External Nigerian Fuel Feed</h3>
            <p style={{ fontSize: '12px', color: '#6b7280', marginTop: 0, marginBottom: '16px', lineHeight: 1.5 }}>
              Connect a commercial Nigerian fuel price API (such as <strong>Fuel Price Watch</strong> or <strong>PetroleumPrice.ng</strong>) to pull live per-state PMS &amp; AGO prices. Leave blank to use the <code>FUEL_PRICE_FEED_URL</code> configured on the server.
            </p>
            <form onSubmit={handleSyncExternalFeed}>
              <div className="rfp-form-group">
                <label>External API Endpoint URL</label>
                <input
                  type="url"
                  className="rfp-input"
                  placeholder="https://api.fuelpricewatch.com/v1/prices"
                  value={feedUrl}
                  onChange={(e) => setFeedUrl(e.target.value)}
                />
              </div>
              <div className="rfp-form-group">
                <label>API Key / Bearer Token (optional)</label>
                <input
                  type="password"
                  className="rfp-input"
                  placeholder="Enter provider API key"
                  value={feedApiKey}
                  onChange={(e) => setFeedApiKey(e.target.value)}
                />
              </div>
              <div className="rfp-modal-actions">
                <button type="button" className="rfp-btn rfp-btn-secondary" onClick={() => setShowFeedModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="rfp-btn rfp-btn-primary" disabled={feedSyncing}>
                  {feedSyncing ? 'Syncing...' : 'Sync Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Station Create / Edit Modal */}
      {showStationModal && (
        <div className="rfp-modal-backdrop" onClick={() => setShowStationModal(false)}>
          <div className="rfp-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{editingStation ? `Edit ${stationForm.stationType === 'EV' ? 'EV Charging' : 'Filling'} Station` : `Add Approved ${stationForm.stationType === 'EV' ? 'EV Charging' : 'Filling'} Station`}</h3>
            <form onSubmit={handleSaveStation}>
              <div className="rfp-form-group">
                <label>Station Category</label>
                <select
                  className="rfp-select"
                  style={{ width: '100%' }}
                  value={stationForm.stationType}
                  onChange={(e) => setStationForm((p) => ({ ...p, stationType: e.target.value as 'FUEL' | 'EV' | 'HYBRID' }))}
                >
                  <option value="FUEL">Filling Station (PMS / Diesel / CNG)</option>
                  <option value="EV">EV Charging Station</option>
                  <option value="HYBRID">Hybrid Hub (Fuel + EV Charging)</option>
                </select>
              </div>
              <div className="rfp-form-group">
                <label>Station Name</label>
                <input
                  type="text"
                  className="rfp-input"
                  placeholder="e.g. Nepal Energies (Alcon Road, Woji)"
                  value={stationForm.name}
                  onChange={(e) => setStationForm((p) => ({ ...p, name: e.target.value }))}
                  required
                />
              </div>
              <div className="rfp-form-group">
                <label>Brand</label>
                <input
                  type="text"
                  className="rfp-input"
                  placeholder="e.g. TotalEnergies, Nepal Energies, NNPC Retail"
                  value={stationForm.brand}
                  onChange={(e) => setStationForm((p) => ({ ...p, brand: e.target.value }))}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="rfp-form-group">
                  <label>State</label>
                  <input
                    type="text"
                    className="rfp-input"
                    value={stationForm.state}
                    onChange={(e) => setStationForm((p) => ({ ...p, state: e.target.value }))}
                    required
                  />
                </div>
                <div className="rfp-form-group">
                  <label>City (optional)</label>
                  <input
                    type="text"
                    className="rfp-input"
                    value={stationForm.city}
                    onChange={(e) => setStationForm((p) => ({ ...p, city: e.target.value }))}
                  />
                </div>
              </div>
              <div className="rfp-form-group">
                <label>Street Address</label>
                <input
                  type="text"
                  className="rfp-input"
                  placeholder="e.g. Toyin Street, Ikeja, Lagos"
                  value={stationForm.location}
                  onChange={(e) => setStationForm((p) => ({ ...p, location: e.target.value }))}
                  required
                />
              </div>
              {stationForm.stationType !== 'EV' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                  <div className="rfp-form-group">
                    <label>PMS (₦/L)</label>
                    <input
                      type="number"
                      className="rfp-input"
                      value={stationForm.pmsPrice}
                      onChange={(e) => setStationForm((p) => ({ ...p, pmsPrice: e.target.value }))}
                    />
                  </div>
                  <div className="rfp-form-group">
                    <label>AGO (₦/L)</label>
                    <input
                      type="number"
                      className="rfp-input"
                      value={stationForm.agoPrice}
                      onChange={(e) => setStationForm((p) => ({ ...p, agoPrice: e.target.value }))}
                    />
                  </div>
                  <div className="rfp-form-group">
                    <label>CNG (₦/SCM)</label>
                    <input
                      type="number"
                      className="rfp-input"
                      value={stationForm.cngPrice}
                      onChange={(e) => setStationForm((p) => ({ ...p, cngPrice: e.target.value }))}
                    />
                  </div>
                  <div className="rfp-form-group">
                    <label>DPK (₦/L)</label>
                    <input
                      type="number"
                      className="rfp-input"
                      value={stationForm.dpkPrice}
                      onChange={(e) => setStationForm((p) => ({ ...p, dpkPrice: e.target.value }))}
                    />
                  </div>
                </div>
              )}
              {(stationForm.stationType === 'EV' || stationForm.stationType === 'HYBRID') && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                    <div className="rfp-form-group">
                      <label>EV Tariff (₦/kWh)</label>
                      <input
                        type="number"
                        className="rfp-input"
                        placeholder="e.g. 260"
                        value={stationForm.evTariffPerKwh}
                        onChange={(e) => setStationForm((p) => ({ ...p, evTariffPerKwh: e.target.value }))}
                      />
                    </div>
                    <div className="rfp-form-group">
                      <label>Max Power (kW)</label>
                      <input
                        type="number"
                        className="rfp-input"
                        placeholder="e.g. 60"
                        value={stationForm.chargerPowerKw}
                        onChange={(e) => setStationForm((p) => ({ ...p, chargerPowerKw: e.target.value }))}
                      />
                    </div>
                    <div className="rfp-form-group">
                      <label>Power Source / Status</label>
                      <select
                        className="rfp-select"
                        style={{ width: '100%' }}
                        value={stationForm.powerStatus}
                        onChange={(e) => setStationForm((p) => ({ ...p, powerStatus: e.target.value }))}
                      >
                        <option value="SOLAR_BESS">Solar + BESS (Online)</option>
                        <option value="ONLINE">Band A Grid (Online)</option>
                        <option value="GEN_BACKED">Generator Backed</option>
                        <option value="OFFLINE">Temporarily Offline</option>
                      </select>
                    </div>
                  </div>
                  <div className="rfp-form-group">
                    <label>Supported Connectors</label>
                    <input
                      type="text"
                      className="rfp-input"
                      placeholder="e.g. CCS2, Type 2, GB/T, Battery Swap"
                      value={stationForm.connectorTypes}
                      onChange={(e) => setStationForm((p) => ({ ...p, connectorTypes: e.target.value }))}
                    />
                  </div>
                </>
              )}
              <div className="rfp-modal-actions">
                <button type="button" className="rfp-btn rfp-btn-secondary" onClick={() => setShowStationModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="rfp-btn rfp-btn-primary" disabled={savingStation}>
                  {savingStation ? 'Saving...' : 'Save Station'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegionalFuelPricesPage;
