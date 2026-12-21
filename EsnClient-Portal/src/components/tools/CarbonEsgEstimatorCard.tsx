import React, { useMemo, useState } from 'react';
import { Leaf, Download } from 'lucide-react';

// IPCC standard emission factors (kg CO2 per litre)
const CO2_KG_PER_LITRE_PMS = 2.31;
const CO2_KG_PER_LITRE_AGO = 2.68;
const KG_CO2_PER_TREE_YEAR = 21.77;

const CarbonEsgEstimatorCard: React.FC = () => {
  const [pmsLitres, setPmsLitres] = useState<string>('2400');
  const [agoLitres, setAgoLitres] = useState<string>('1600');
  const [periodLabel, setPeriodLabel] = useState<string>('Monthly');

  const calc = useMemo(() => {
    const pms = Math.max(0, Number(pmsLitres) || 0);
    const ago = Math.max(0, Number(agoLitres) || 0);
    const pmsKg = pms * CO2_KG_PER_LITRE_PMS;
    const agoKg = ago * CO2_KG_PER_LITRE_AGO;
    const totalKg = pmsKg + agoKg;
    const totalTonnes = totalKg / 1000;
    const treesNeeded = Math.ceil(totalKg / KG_CO2_PER_TREE_YEAR);
    return { pms, ago, pmsKg, agoKg, totalKg, totalTonnes, treesNeeded };
  }, [pmsLitres, agoLitres]);

  const handleExportCsv = () => {
    const lines = [
      'FleetOS ESG & Carbon Emissions Summary',
      `Period,${periodLabel}`,
      `Generated At,${new Date().toLocaleString()}`,
      '',
      'Fuel Type,Litres Consumed,Emission Factor (kg CO2/L),CO2 Emissions (kg),CO2 Emissions (tonnes)',
      `Petrol (PMS),${calc.pms},${CO2_KG_PER_LITRE_PMS},${calc.pmsKg.toFixed(1)},${(calc.pmsKg / 1000).toFixed(3)}`,
      `Diesel (AGO),${calc.ago},${CO2_KG_PER_LITRE_AGO},${calc.agoKg.toFixed(1)},${(calc.agoKg / 1000).toFixed(3)}`,
      `Total,${calc.pms + calc.ago},-,${calc.totalKg.toFixed(1)},${calc.totalTonnes.toFixed(3)}`,
      '',
      `Tree Offset Equivalent (1 year),${calc.treesNeeded} trees`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fleetos_esg_co2_${periodLabel.toLowerCase()}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
            <Leaf className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900">Carbon Emissions (CO₂) &amp; ESG Estimator</h3>
            <p className="text-xs text-gray-500">
              Convert fleet Petrol (2.31 kg/L) &amp; Diesel (2.68 kg/L) consumption into Scope 1 CO₂ emissions for ESG reporting
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          Export ESG CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Reporting Period</label>
          <select
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="Weekly">Weekly</option>
            <option value="Monthly">Monthly</option>
            <option value="Quarterly">Quarterly</option>
            <option value="Annual">Annual</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Petrol (PMS) Consumed (L)</label>
          <input
            type="number"
            min="0"
            value={pmsLitres}
            onChange={(e) => setPmsLitres(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Diesel (AGO) Consumed (L)</label>
          <input
            type="number"
            min="0"
            value={agoLitres}
            onChange={(e) => setAgoLitres(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Total Scope 1 CO₂</p>
          <p className="text-xl font-extrabold text-emerald-800 mt-1 tabular-nums">
            {calc.totalTonnes.toFixed(2)} <span className="text-xs font-semibold">tCO₂e</span>
          </p>
          <p className="text-[11px] text-emerald-700/80 mt-0.5">{Math.round(calc.totalKg).toLocaleString()} kg</p>
        </div>
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">From Petrol (PMS)</p>
          <p className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">
            {(calc.pmsKg / 1000).toFixed(2)} <span className="text-xs font-semibold">t</span>
          </p>
        </div>
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">From Diesel (AGO)</p>
          <p className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">
            {(calc.agoKg / 1000).toFixed(2)} <span className="text-xs font-semibold">t</span>
          </p>
        </div>
        <div className="rounded-xl bg-gray-900 text-white p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-300">Offset Equivalent</p>
          <p className="text-lg font-extrabold text-emerald-400 mt-1 tabular-nums">
            {calc.treesNeeded.toLocaleString()} <span className="text-xs font-semibold">trees/yr</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default CarbonEsgEstimatorCard;
