import React, { useMemo, useState } from 'react';
import { Zap } from 'lucide-react';

interface Props {
  defaultFleetSize?: number;
  defaultFuelPrice?: number;
}

const CngRoiCalculatorCard: React.FC<Props> = ({ defaultFleetSize = 5, defaultFuelPrice = 1350 }) => {
  const [vehicles, setVehicles] = useState<string>(String(Math.max(1, defaultFleetSize || 5)));
  const [monthlyLitresPerVeh, setMonthlyLitresPerVeh] = useState<string>('320');
  const [currentFuelPrice, setCurrentFuelPrice] = useState<string>(String(Math.max(500, defaultFuelPrice || 1350)));
  const [cngScmPrice, setCngScmPrice] = useState<string>('280');
  const [conversionCostPerVeh, setConversionCostPerVeh] = useState<string>('1200000');

  const calc = useMemo(() => {
    const vCount = Math.max(1, Number(vehicles) || 1);
    const litres = Math.max(0, Number(monthlyLitresPerVeh) || 0);
    const pmsPrice = Math.max(0, Number(currentFuelPrice) || 0);
    const cngPrice = Math.max(0, Number(cngScmPrice) || 0);
    const kitCost = Math.max(0, Number(conversionCostPerVeh) || 0);

    // 1 SCM CNG ~= 1.1L petrol energy equivalent
    const currentMonthlyBill = vCount * litres * pmsPrice;
    const cngMonthlyBill = vCount * (litres / 1.1) * cngPrice;
    const monthlySavings = Math.max(0, currentMonthlyBill - cngMonthlyBill);
    const annualSavings = monthlySavings * 12;
    const totalConversionInvestment = vCount * kitCost;
    const paybackMonths = monthlySavings > 0 ? totalConversionInvestment / monthlySavings : 0;

    return {
      currentMonthlyBill,
      cngMonthlyBill,
      monthlySavings,
      annualSavings,
      totalConversionInvestment,
      paybackMonths,
    };
  }, [vehicles, monthlyLitresPerVeh, currentFuelPrice, cngScmPrice, conversionCostPerVeh]);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
          <Zap className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-gray-900">CNG / Dual-Fuel Conversion ROI Calculator</h3>
          <p className="text-xs text-gray-500">
            Compare current Petrol/Diesel monthly spend against Compressed Natural Gas (CNG) and calculate payback period
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Vehicles to Convert</label>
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
          <label className="block text-xs font-semibold text-gray-700 mb-1">PMS/AGO (₦ / L)</label>
          <input
            type="number"
            min="0"
            value={currentFuelPrice}
            onChange={(e) => setCurrentFuelPrice(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">CNG Price (₦ / SCM)</label>
          <input
            type="number"
            min="0"
            value={cngScmPrice}
            onChange={(e) => setCngScmPrice(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Kit Cost / Veh (₦)</label>
          <input
            type="number"
            min="0"
            step="50000"
            value={conversionCostPerVeh}
            onChange={(e) => setConversionCostPerVeh(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Current Monthly Spend</p>
          <p className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">
            ₦{Math.round(calc.currentMonthlyBill).toLocaleString()}
          </p>
          <p className="text-[11px] text-gray-500 mt-0.5">CNG: ₦{Math.round(calc.cngMonthlyBill).toLocaleString()}/mo</p>
        </div>
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Monthly Savings</p>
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
        <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-orange-700">Payback Period</p>
          <p className="text-lg font-extrabold text-orange-700 mt-1 tabular-nums">
            {calc.paybackMonths > 0 ? `${calc.paybackMonths.toFixed(1)} months` : '—'}
          </p>
          <p className="text-[11px] text-orange-700/80 mt-0.5">
            CapEx: ₦{Math.round(calc.totalConversionInvestment).toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
};

export default CngRoiCalculatorCard;
