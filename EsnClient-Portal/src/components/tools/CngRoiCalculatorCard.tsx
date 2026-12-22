import React, { useMemo, useState } from 'react';
import { BatteryCharging, Flame, Fuel, Zap } from 'lucide-react';

interface Props {
  defaultFleetSize?: number | undefined;
  defaultFuelPrice?: number | undefined;
}

const EV_TARIFF_PRESETS = [
  { id: 'grid', label: 'Band A Grid (₦225/kWh)', rate: 225 },
  { id: 'solar', label: 'Depot Solar + BESS (₦140/kWh)', rate: 140 },
  { id: 'public', label: 'Public Fast Charger (₦320/kWh)', rate: 320 },
  { id: 'gen', label: 'Diesel-Gen Blended (₦420/kWh)', rate: 420 },
] as const;

const CngRoiCalculatorCard: React.FC<Props> = ({ defaultFleetSize = 5, defaultFuelPrice = 1100 }) => {
  const [vehicles, setVehicles] = useState<string>(String(Math.max(1, defaultFleetSize || 5)));
  const [fuelBaseline, setFuelBaseline] = useState<'pms' | 'ago'>('pms');
  const [monthlyLitresPerVeh, setMonthlyLitresPerVeh] = useState<string>('320');
  const [currentFuelPrice, setCurrentFuelPrice] = useState<string>(String(Math.max(500, defaultFuelPrice || 1100)));
  const [cngScmPrice, setCngScmPrice] = useState<string>('280');
  const [conversionCostPerVeh, setConversionCostPerVeh] = useState<string>('1200000');
  const [evTariffPreset, setEvTariffPreset] = useState<string>('grid');
  const [evCapexPerVeh, setEvCapexPerVeh] = useState<string>('6500000');

  const calc = useMemo(() => {
    const vCount = Math.max(1, Number(vehicles) || 1);
    const litres = Math.max(0, Number(monthlyLitresPerVeh) || 0);
    const fuelPrice = Math.max(0, Number(currentFuelPrice) || 0);
    const cngPrice = Math.max(0, Number(cngScmPrice) || 0);
    const kitCost = Math.max(0, Number(conversionCostPerVeh) || 0);
    const evCapex = Math.max(0, Number(evCapexPerVeh) || 0);
    const evRate = EV_TARIFF_PRESETS.find((p) => p.id === evTariffPreset)?.rate ?? 225;

    const isDiesel = fuelBaseline === 'ago';
    const lPer100 = isDiesel ? 16 : 12;
    const kwhPer100 = isDiesel ? 28 : 18;
    const co2PerL = isDiesel ? 2.68 : 2.31;

    const totalLitresMo = vCount * litres;
    const estMonthlyKm = lPer100 > 0 ? (totalLitresMo / lPer100) * 100 : 0;

    // Current ICE baseline
    const currentMonthlyBill = totalLitresMo * fuelPrice;
    const iceCostPerKm = estMonthlyKm > 0 ? currentMonthlyBill / estMonthlyKm : 0;
    const iceCo2TonnesYr = (totalLitresMo * 12 * co2PerL) / 1000;

    // CNG: 1 SCM CNG ~= 1.1L petrol energy equivalent
    const cngMonthlyBill = (totalLitresMo / 1.1) * cngPrice;
    const cngCostPerKm = estMonthlyKm > 0 ? cngMonthlyBill / estMonthlyKm : 0;
    const cngMonthlySavings = Math.max(0, currentMonthlyBill - cngMonthlyBill);
    const cngAnnualSavings = cngMonthlySavings * 12;
    const cngTotalCapex = vCount * kitCost;
    const cngPaybackMonths = cngMonthlySavings > 0 ? cngTotalCapex / cngMonthlySavings : 0;
    const cngCo2SavedYr = iceCo2TonnesYr * 0.25;

    // EV: kWh consumed (incl. 10% charging loss)
    const totalKwhMo = (estMonthlyKm / 100) * kwhPer100 * 1.1;
    const evMonthlyBill = totalKwhMo * evRate;
    const evCostPerKm = estMonthlyKm > 0 ? evMonthlyBill / estMonthlyKm : 0;
    const evMonthlySavings = Math.max(0, currentMonthlyBill - evMonthlyBill);
    const evAnnualSavings = evMonthlySavings * 12;
    const evTotalCapex = vCount * evCapex;
    const evPaybackMonths = evMonthlySavings > 0 ? evTotalCapex / evMonthlySavings : 0;

    return {
      estMonthlyKm,
      currentMonthlyBill,
      iceCostPerKm,
      iceCo2TonnesYr,
      cngMonthlyBill,
      cngCostPerKm,
      cngMonthlySavings,
      cngAnnualSavings,
      cngTotalCapex,
      cngPaybackMonths,
      cngCo2SavedYr,
      evMonthlyBill,
      evCostPerKm,
      evMonthlySavings,
      evAnnualSavings,
      evTotalCapex,
      evPaybackMonths,
      totalKwhMo,
    };
  }, [vehicles, fuelBaseline, monthlyLitresPerVeh, currentFuelPrice, cngScmPrice, conversionCostPerVeh, evTariffPreset, evCapexPerVeh]);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900">ICE vs. CNG vs. EV Fleet Transition Calculator</h3>
            <p className="text-xs text-gray-500">
              Compare Petrol/Diesel against CNG and Electric Vehicles (Grid, Solar+BESS, Public, or Gen-Blended kWh) with payback &amp; Scope 1 CO₂ savings
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-lg border border-gray-200 p-0.5 bg-gray-50 self-start">
          <button
            type="button"
            onClick={() => {
              setFuelBaseline('pms');
              if (Number(currentFuelPrice) >= 1350) setCurrentFuelPrice('1100');
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
              fuelBaseline === 'pms' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Petrol (PMS)
          </button>
          <button
            type="button"
            onClick={() => {
              setFuelBaseline('ago');
              if (Number(currentFuelPrice) <= 1150) setCurrentFuelPrice('1450');
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
              fuelBaseline === 'ago' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Diesel (AGO)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Vehicles</label>
          <input
            type="number"
            min="1"
            value={vehicles}
            onChange={(e) => setVehicles(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Litres / Veh / Mo</label>
          <input
            type="number"
            min="0"
            value={monthlyLitresPerVeh}
            onChange={(e) => setMonthlyLitresPerVeh(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">{fuelBaseline === 'ago' ? 'AGO' : 'PMS'} (₦ / L)</label>
          <input
            type="number"
            min="0"
            value={currentFuelPrice}
            onChange={(e) => setCurrentFuelPrice(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">CNG (₦ / SCM)</label>
          <input
            type="number"
            min="0"
            value={cngScmPrice}
            onChange={(e) => setCngScmPrice(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">CNG Kit / Veh (₦)</label>
          <input
            type="number"
            min="0"
            step="50000"
            value={conversionCostPerVeh}
            onChange={(e) => setConversionCostPerVeh(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">EV Charging Source</label>
          <select
            value={evTariffPreset}
            onChange={(e) => setEvTariffPreset(e.target.value)}
            className="w-full px-2.5 py-2 text-sm border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            {EV_TARIFF_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">EV CapEx / Veh (₦)</label>
          <input
            type="number"
            min="0"
            step="500000"
            value={evCapexPerVeh}
            onChange={(e) => setEvCapexPerVeh(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Current ICE */}
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-600">
              <Fuel className="w-3.5 h-3.5" /> Current {fuelBaseline === 'ago' ? 'Diesel' : 'Petrol'} Baseline
            </span>
            <span className="text-xs font-semibold text-gray-500">₦{Math.round(calc.iceCostPerKm).toLocaleString()}/km</span>
          </div>
          <p className="text-2xl font-extrabold text-gray-900 tabular-nums">
            ₦{Math.round(calc.currentMonthlyBill).toLocaleString()}
            <span className="text-xs font-medium text-gray-500"> /mo</span>
          </p>
          <p className="text-xs text-gray-500">
            Est. {Math.round(calc.estMonthlyKm).toLocaleString()} km/mo · {calc.iceCo2TonnesYr.toFixed(1)} t CO₂/yr
          </p>
        </div>

        {/* CNG */}
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <Flame className="w-3.5 h-3.5" /> CNG Dual-Fuel
            </span>
            <span className="text-xs font-semibold text-emerald-700">₦{Math.round(calc.cngCostPerKm).toLocaleString()}/km</span>
          </div>
          <p className="text-2xl font-extrabold text-emerald-800 tabular-nums">
            ₦{Math.round(calc.cngMonthlyBill).toLocaleString()}
            <span className="text-xs font-medium text-emerald-700/80"> /mo</span>
          </p>
          <div className="text-xs text-emerald-800 space-y-0.5">
            <p className="font-semibold">
              Saves ₦{Math.round(calc.cngAnnualSavings).toLocaleString()}/yr · Payback:{' '}
              {calc.cngPaybackMonths > 0 ? `${calc.cngPaybackMonths.toFixed(1)} mo` : '—'}
            </p>
            <p className="text-emerald-700/80">
              CapEx: ₦{Math.round(calc.cngTotalCapex).toLocaleString()} · -{calc.cngCo2SavedYr.toFixed(1)} t CO₂/yr
            </p>
          </div>
        </div>

        {/* EV */}
        <div className="rounded-xl bg-gray-900 text-white border border-gray-800 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-400">
              <BatteryCharging className="w-3.5 h-3.5" /> Electric Fleet (EV)
            </span>
            <span className="text-xs font-semibold text-orange-300">₦{Math.round(calc.evCostPerKm).toLocaleString()}/km</span>
          </div>
          <p className="text-2xl font-extrabold text-white tabular-nums">
            ₦{Math.round(calc.evMonthlyBill).toLocaleString()}
            <span className="text-xs font-medium text-gray-400"> /mo</span>
          </p>
          <div className="text-xs text-gray-300 space-y-0.5">
            <p className="font-semibold text-orange-400">
              Saves ₦{Math.round(calc.evAnnualSavings).toLocaleString()}/yr · Payback:{' '}
              {calc.evPaybackMonths > 0 ? `${calc.evPaybackMonths.toFixed(1)} mo` : '—'}
            </p>
            <p className="text-gray-400">
              ~{Math.round(calc.totalKwhMo).toLocaleString()} kWh/mo · -{calc.iceCo2TonnesYr.toFixed(1)} t tailpipe CO₂/yr
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CngRoiCalculatorCard;
