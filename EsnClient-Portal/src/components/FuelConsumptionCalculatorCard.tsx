import React, { useMemo, useState } from 'react';
import { Calculator, Fuel, Gauge, ArrowLeftRight } from 'lucide-react';

interface VehicleOption {
  id: string;
  plate: string;
  type?: string | undefined;
  fuelBaseline?: number | undefined;
  currentFuelConsumption?: number | undefined;
}

interface Props {
  vehicles: VehicleOption[];
  benchmarkFuelPrice: number;
}

const FuelConsumptionCalculatorCard: React.FC<Props> = ({ vehicles, benchmarkFuelPrice }) => {
  const [mode, setMode] = useState<'estimate' | 'actual'>('estimate');
  const [selectedPlate, setSelectedPlate] = useState<string>('');

  // Mode 1: Estimate fuel & cost from distance + L/100km
  const [distanceKm, setDistanceKm] = useState<string>('120');
  const [rateLPer100Km, setRateLPer100Km] = useState<string>('12.5');
  const [pricePerLitre, setPricePerLitre] = useState<string>(String(Math.round(benchmarkFuelPrice || 1350)));
  const [roundTrip, setRoundTrip] = useState<boolean>(false);

  // Mode 2: Calculate actual consumption from distance + litres pumped
  const [actualDistanceKm, setActualDistanceKm] = useState<string>('250');
  const [actualLitresUsed, setActualLitresUsed] = useState<string>('32');
  const [actualSpendNgn, setActualSpendNgn] = useState<string>('');

  React.useEffect(() => {
    if (benchmarkFuelPrice > 200) {
      setPricePerLitre(String(Math.round(benchmarkFuelPrice)));
    }
  }, [benchmarkFuelPrice]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.plate === selectedPlate) || null,
    [vehicles, selectedPlate],
  );

  const handleVehicleSelect = (plate: string) => {
    setSelectedPlate(plate);
    const v = vehicles.find((item) => item.plate === plate);
    if (v) {
      const rate = Number(v.currentFuelConsumption || v.fuelBaseline || 0);
      if (rate > 0 && rate <= 60) {
        setRateLPer100Km(rate.toFixed(1));
      }
    }
  };

  // Mode 1 outputs
  const estCalc = useMemo(() => {
    const rawDist = Math.max(0, Number(distanceKm) || 0);
    const totalDist = roundTrip ? rawDist * 2 : rawDist;
    const rate = Math.max(0, Number(rateLPer100Km) || 0);
    const price = Math.max(0, Number(pricePerLitre) || 0);
    const litres = (totalDist * rate) / 100;
    const totalCost = litres * price;
    const costPerKm = totalDist > 0 ? totalCost / totalDist : 0;
    const kmPerLitre = rate > 0 ? 100 / rate : 0;
    return { totalDist, litres, totalCost, costPerKm, kmPerLitre };
  }, [distanceKm, rateLPer100Km, pricePerLitre, roundTrip]);

  // Mode 2 outputs
  const actualCalc = useMemo(() => {
    const dist = Math.max(0, Number(actualDistanceKm) || 0);
    const litres = Math.max(0, Number(actualLitresUsed) || 0);
    const price = Math.max(0, Number(pricePerLitre) || 0);
    const spend = Number(actualSpendNgn) > 0 ? Number(actualSpendNgn) : litres * price;
    const lPer100Km = dist > 0 ? (litres / dist) * 100 : 0;
    const kmPerLitre = litres > 0 ? dist / litres : 0;
    const costPerKm = dist > 0 ? spend / dist : 0;
    const effectivePrice = litres > 0 ? spend / litres : 0;
    const baseline = Number(selectedVehicle?.fuelBaseline || 0);
    const variancePct = baseline > 0 && lPer100Km > 0 ? ((lPer100Km - baseline) / baseline) * 100 : null;
    return { dist, litres, spend, lPer100Km, kmPerLitre, costPerKm, effectivePrice, baseline, variancePct };
  }, [actualDistanceKm, actualLitresUsed, actualSpendNgn, pricePerLitre, selectedVehicle]);

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-base font-bold text-gray-900">Instant Fuel Consumption Calculator</h4>
            <p className="text-xs text-gray-500">
              Estimate trip fuel &amp; budget or audit actual L/100km consumption using live regional pump prices
            </p>
          </div>
        </div>

        <div className="inline-flex items-center bg-gray-100 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('estimate')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              mode === 'estimate' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Trip Cost Estimator
          </button>
          <button
            type="button"
            onClick={() => setMode('actual')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              mode === 'actual' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Actual Rate Audit
          </button>
        </div>
      </div>

      {/* Optional Vehicle Preset */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Pre-fill from Fleet Vehicle (optional)
          </label>
          <select
            value={selectedPlate}
            onChange={(e) => handleVehicleSelect(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            <option value="">Custom / Manual Entry</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.plate}>
                {v.plate} {v.type ? `— ${v.type}` : ''}
                {v.fuelBaseline ? ` (${v.fuelBaseline} L/100km)` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            Fuel Price (₦ / Litre)
          </label>
          <input
            type="number"
            min="0"
            step="10"
            value={pricePerLitre}
            onChange={(e) => setPricePerLitre(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      {mode === 'estimate' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Distance (km)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Rate (L / 100km)</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={rateLPer100Km}
                  onChange={(e) => setRateLPer100Km(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={roundTrip}
                onChange={(e) => setRoundTrip(e.target.checked)}
                className="rounded border-gray-300 accent-orange-500"
              />
              <ArrowLeftRight className="w-3.5 h-3.5 text-orange-500" />
              <span>Include return journey (×2 distance = {estCalc.totalDist.toLocaleString()} km)</span>
            </label>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-orange-700 flex items-center gap-1">
                <Fuel className="w-3 h-3" /> Fuel Required
              </p>
              <p className="text-xl font-extrabold text-gray-900 mt-1 tabular-nums">
                {estCalc.litres.toFixed(1)} <span className="text-xs font-semibold text-gray-500">L</span>
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Est. Cost</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                ₦{Math.round(estCalc.totalCost).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Cost / km</p>
              <p className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">
                ₦{estCalc.costPerKm.toFixed(0)}
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1">
                <Gauge className="w-3 h-3" /> Efficiency
              </p>
              <p className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">
                {estCalc.kmPerLitre.toFixed(1)} <span className="text-xs font-semibold text-gray-500">km/L</span>
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Distance (km)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={actualDistanceKm}
                onChange={(e) => setActualDistanceKm(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Fuel Used (L)</label>
              <input
                type="number"
                min="0"
                step="0.1"
                value={actualLitresUsed}
                onChange={(e) => setActualLitresUsed(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">Spend (₦ opt.)</label>
              <input
                type="number"
                min="0"
                step="100"
                placeholder="Auto"
                value={actualSpendNgn}
                onChange={(e) => setActualSpendNgn(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-orange-700">Consumption</p>
              <p className="text-xl font-extrabold text-gray-900 mt-1 tabular-nums">
                {actualCalc.lPer100Km.toFixed(1)} <span className="text-xs font-semibold text-gray-500">L/100km</span>
              </p>
              {actualCalc.variancePct != null && (
                <p className={`text-[10px] font-bold mt-0.5 ${actualCalc.variancePct > 10 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {actualCalc.variancePct > 0 ? '+' : ''}
                  {actualCalc.variancePct.toFixed(0)}% vs baseline
                </p>
              )}
            </div>
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Efficiency</p>
              <p className="text-xl font-extrabold text-gray-900 mt-1 tabular-nums">
                {actualCalc.kmPerLitre.toFixed(1)} <span className="text-xs font-semibold text-gray-500">km/L</span>
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Cost / km</p>
              <p className="text-xl font-extrabold text-gray-900 mt-1 tabular-nums">
                ₦{actualCalc.costPerKm.toFixed(0)}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Total Spend</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                ₦{Math.round(actualCalc.spend).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FuelConsumptionCalculatorCard;
