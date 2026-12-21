import React, { useMemo, useState } from 'react';
import { Flame, TrendingDown } from 'lucide-react';

interface Props {
  totalIdleMinutes: number;
  vehicleCount: number;
  defaultBurnRateLph?: number;
  defaultFuelPrice?: number;
}

const IdlingWasteCalculatorCard: React.FC<Props> = ({
  totalIdleMinutes,
  vehicleCount,
  defaultBurnRateLph = 1.2,
  defaultFuelPrice = 1350,
}) => {
  const [dailyIdleMinsPerVeh, setDailyIdleMinsPerVeh] = useState<string>(() => {
    const avg = vehicleCount > 0 && totalIdleMinutes > 0 ? Math.round(totalIdleMinutes / Math.max(1, vehicleCount) / 7) : 45;
    return String(Math.max(10, avg));
  });
  const [vehicles, setVehicles] = useState<string>(String(Math.max(1, vehicleCount || 5)));
  const [burnRateLph, setBurnRateLph] = useState<string>(String(defaultBurnRateLph));
  const [fuelPrice, setFuelPrice] = useState<string>(String(defaultFuelPrice));
  const [reductionTargetPct, setReductionTargetPct] = useState<number>(40);

  React.useEffect(() => {
    if (vehicleCount > 0) setVehicles(String(vehicleCount));
  }, [vehicleCount]);

  const calc = useMemo(() => {
    const mins = Math.max(0, Number(dailyIdleMinsPerVeh) || 0);
    const vCount = Math.max(1, Number(vehicles) || 1);
    const lph = Math.max(0.2, Number(burnRateLph) || 1.2);
    const price = Math.max(0, Number(fuelPrice) || 1350);

    const dailyLitres = (mins / 60) * lph * vCount;
    const dailyCost = dailyLitres * price;
    const monthlyCost = dailyCost * 26; // 26 operating days/month
    const annualCost = monthlyCost * 12;
    const monthlySavings = monthlyCost * (reductionTargetPct / 100);
    const annualSavings = annualCost * (reductionTargetPct / 100);
    return { dailyLitres, dailyCost, monthlyCost, annualCost, monthlySavings, annualSavings };
  }, [dailyIdleMinsPerVeh, vehicles, burnRateLph, fuelPrice, reductionTargetPct]);

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
          <Flame className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-gray-900">Idling &amp; Fuel Waste Cost Calculator</h3>
          <p className="text-xs text-gray-500">
            Convert engine-idling minutes into Naira lost per month and estimate savings from anti-idling policies
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Fleet Vehicles</label>
          <input
            type="number"
            min="1"
            value={vehicles}
            onChange={(e) => setVehicles(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Idle Mins / Vehicle / Day</label>
          <input
            type="number"
            min="0"
            value={dailyIdleMinsPerVeh}
            onChange={(e) => setDailyIdleMinsPerVeh(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Idle Burn (L / hr)</label>
          <input
            type="number"
            min="0.3"
            step="0.1"
            value={burnRateLph}
            onChange={(e) => setBurnRateLph(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Fuel Price (₦ / L)</label>
          <input
            type="number"
            min="0"
            step="10"
            value={fuelPrice}
            onChange={(e) => setFuelPrice(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-xs font-semibold text-gray-700 mb-1">
          <span className="flex items-center gap-1.5">
            <TrendingDown className="w-3.5 h-3.5 text-emerald-600" />
            Target Idling Reduction
          </span>
          <span className="text-emerald-700 font-bold">{reductionTargetPct}% reduction</span>
        </div>
        <input
          type="range"
          min={10}
          max={80}
          step={5}
          value={reductionTargetPct}
          onChange={(e) => setReductionTargetPct(Number(e.target.value))}
          className="w-full accent-emerald-600 cursor-pointer"
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-red-50/70 border border-red-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-red-700">Daily Fuel Wasted</p>
          <p className="text-lg font-extrabold text-red-700 mt-1 tabular-nums">
            {calc.dailyLitres.toFixed(1)} L <span className="text-xs font-semibold">(₦{Math.round(calc.dailyCost).toLocaleString()})</span>
          </p>
        </div>
        <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Monthly Waste (26d)</p>
          <p className="text-lg font-extrabold text-amber-900 mt-1 tabular-nums">
            ₦{Math.round(calc.monthlyCost).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Est. Monthly Saving</p>
          <p className="text-lg font-extrabold text-emerald-700 mt-1 tabular-nums">
            ₦{Math.round(calc.monthlySavings).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl bg-gray-900 text-white p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-300">Annual Savings</p>
          <p className="text-lg font-extrabold text-orange-400 mt-1 tabular-nums">
            ₦{Math.round(calc.annualSavings).toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
};

export default IdlingWasteCalculatorCard;
