import React, { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';

interface VehicleLike {
  vehicleId?: string;
  id?: string;
  plateNumber?: string;
  make?: string;
  model?: string;
  currentMileage?: number;
  deviceAccumulatedMileage?: number;
  fuelBaseline?: number;
}

interface Props {
  vehicles: VehicleLike[];
}

const FleetTcoCalculatorCard: React.FC<Props> = ({ vehicles }) => {
  const [selectedPlate, setSelectedPlate] = useState<string>('');
  const [monthlyKm, setMonthlyKm] = useState<string>('2500');
  const [monthlyFuelNgn, setMonthlyFuelNgn] = useState<string>('420000');
  const [monthlyMaintenanceNgn, setMonthlyMaintenanceNgn] = useState<string>('85000');
  const [monthlyComplianceNgn, setMonthlyComplianceNgn] = useState<string>('25000');
  const [monthlySubNgn, setMonthlySubNgn] = useState<string>('7000');
  const [vehicleValueNgn, setVehicleValueNgn] = useState<string>('18000000');

  const handleSelectVehicle = (plate: string) => {
    setSelectedPlate(plate);
    const v = vehicles.find((item) => item.plateNumber === plate);
    if (v) {
      const rate = Number(v.fuelBaseline || 12.5);
      const km = Number(monthlyKm) || 2500;
      const estFuel = Math.round(((km * rate) / 100) * 1350);
      setMonthlyFuelNgn(String(estFuel));
    }
  };

  const calc = useMemo(() => {
    const km = Math.max(1, Number(monthlyKm) || 1);
    const fuel = Math.max(0, Number(monthlyFuelNgn) || 0);
    const maint = Math.max(0, Number(monthlyMaintenanceNgn) || 0);
    const comp = Math.max(0, Number(monthlyComplianceNgn) || 0);
    const sub = Math.max(0, Number(monthlySubNgn) || 0);
    const val = Math.max(0, Number(vehicleValueNgn) || 0);

    const monthlyTco = fuel + maint + comp + sub;
    const annualTco = monthlyTco * 12;
    const costPerKm = monthlyTco / km;
    const maintRatioPct = val > 0 ? ((maint * 12) / val) * 100 : 0;
    const status =
      maintRatioPct >= 25
        ? { label: 'Consider Replacement', cls: 'text-red-700 bg-red-50 border-red-200' }
        : maintRatioPct >= 12
        ? { label: 'Monitor Maintenance', cls: 'text-amber-700 bg-amber-50 border-amber-200' }
        : { label: 'Economical to Operate', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' };

    return { monthlyTco, annualTco, costPerKm, maintRatioPct, status };
  }, [monthlyKm, monthlyFuelNgn, monthlyMaintenanceNgn, monthlyComplianceNgn, monthlySubNgn, vehicleValueNgn]);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900">Total Cost of Ownership (TCO) &amp; Cost-per-KM</h3>
            <p className="text-xs text-gray-500">
              Combine fuel, maintenance, compliance &amp; subscription costs to evaluate true vehicle cost per kilometre
            </p>
          </div>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-bold border self-start sm:self-auto ${calc.status.cls}`}>
          {calc.status.label}
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3">
        <div className="col-span-2 md:col-span-1">
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Vehicle</label>
          <select
            value={selectedPlate}
            onChange={(e) => handleSelectVehicle(e.target.value)}
            className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            <option value="">Custom Vehicle</option>
            {vehicles.map((v, idx) => (
              <option key={v.vehicleId || v.id || idx} value={v.plateNumber || ''}>
                {v.plateNumber || 'Vehicle'}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Monthly KM</label>
          <input
            type="number"
            min="1"
            value={monthlyKm}
            onChange={(e) => setMonthlyKm(e.target.value)}
            className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Fuel / Mo (₦)</label>
          <input
            type="number"
            min="0"
            value={monthlyFuelNgn}
            onChange={(e) => setMonthlyFuelNgn(e.target.value)}
            className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Maint. / Mo (₦)</label>
          <input
            type="number"
            min="0"
            value={monthlyMaintenanceNgn}
            onChange={(e) => setMonthlyMaintenanceNgn(e.target.value)}
            className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Ins./Docs (₦)</label>
          <input
            type="number"
            min="0"
            value={monthlyComplianceNgn}
            onChange={(e) => setMonthlyComplianceNgn(e.target.value)}
            className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Sub. / Mo (₦)</label>
          <input
            type="number"
            min="0"
            value={monthlySubNgn}
            onChange={(e) => setMonthlySubNgn(e.target.value)}
            className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Asset Value (₦)</label>
          <input
            type="number"
            min="0"
            value={vehicleValueNgn}
            onChange={(e) => setVehicleValueNgn(e.target.value)}
            className="w-full px-2.5 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Monthly TCO</p>
          <p className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">
            ₦{Math.round(calc.monthlyTco).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Annual TCO</p>
          <p className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">
            ₦{Math.round(calc.annualTco).toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-orange-700">True Cost / KM</p>
          <p className="text-lg font-extrabold text-orange-700 mt-1 tabular-nums">
            ₦{calc.costPerKm.toFixed(0)} <span className="text-xs font-semibold">/ km</span>
          </p>
        </div>
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Annual Maint / Asset</p>
          <p className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">
            {calc.maintRatioPct.toFixed(1)}%
          </p>
        </div>
      </div>
    </div>
  );
};

export default FleetTcoCalculatorCard;
