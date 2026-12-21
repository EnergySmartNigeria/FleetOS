import React, { useMemo, useState } from 'react';
import { CreditCard, Download } from 'lucide-react';

interface CardItem {
  id: string;
  vehiclePlate?: string | null;
  cardReference?: string | null;
  maskedCardNumber?: string | null;
  balance?: number | null;
  status?: string | null;
}

interface Props {
  cards: CardItem[];
  lowBalanceThreshold?: number;
}

const CardBudgetPlannerCard: React.FC<Props> = ({ cards, lowBalanceThreshold = 25000 }) => {
  const [targetBalance, setTargetBalance] = useState<string>(String(Math.max(100000, lowBalanceThreshold * 4)));
  const [onlyLowCards, setOnlyLowCards] = useState<boolean>(false);

  const assignedCards = useMemo(
    () =>
      (cards || []).filter(
        (c) => c.vehiclePlate && String(c.vehiclePlate).trim() !== '' && String(c.status || '').toUpperCase() !== 'CANCELLED',
      ),
    [cards],
  );

  const planRows = useMemo(() => {
    const target = Math.max(0, Number(targetBalance) || 0);
    return assignedCards
      .map((c) => {
        const bal = Number(c.balance || 0);
        const topUp = Math.max(0, Math.round((target - bal) / 1000) * 1000);
        const last4 = String(c.maskedCardNumber || '').replace(/\D/g, '').slice(-4) || '0000';
        return {
          id: c.id,
          vehicle: String(c.vehiclePlate || '').trim(),
          cid: String(c.cardReference || '').trim(),
          last4,
          balance: bal,
          topUp,
          isLow: bal <= lowBalanceThreshold,
        };
      })
      .filter((r) => (!onlyLowCards || r.isLow) && r.topUp > 0);
  }, [assignedCards, targetBalance, onlyLowCards, lowBalanceThreshold]);

  const totalLoadAmount = useMemo(() => planRows.reduce((s, r) => s + r.topUp, 0), [planRows]);

  const handleDownloadScheduleCsv = () => {
    if (planRows.length === 0) return;
    const headers = ['Vehicle', 'CID', 'Last Four Digit', 'Amount'];
    const lines = [
      headers.join(','),
      ...planRows.map((r) => `"${r.vehicle}","${r.cid}","${r.last4}",${r.topUp}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fleetos_card_load_plan_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900">Card Budget &amp; Top-Up Schedule Planner</h3>
            <p className="text-xs text-gray-500">
              Auto-calculate top-ups to bring active cards to your target balance and download a ready-to-upload CSV schedule
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDownloadScheduleCsv}
          disabled={planRows.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors disabled:opacity-40 self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          Download Load Schedule CSV ({planRows.length})
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Target Balance per Card (₦)
          </label>
          <input
            type="number"
            min="0"
            step="5000"
            value={targetBalance}
            onChange={(e) => setTargetBalance(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer pb-2.5">
          <input
            type="checkbox"
            checked={onlyLowCards}
            onChange={(e) => setOnlyLowCards(e.target.checked)}
            className="rounded border-gray-300 accent-orange-500"
          />
          <span>Only include cards at or below ₦{lowBalanceThreshold.toLocaleString()}</span>
        </label>
        <div className="rounded-xl bg-orange-50/70 border border-orange-200 p-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-orange-700">Total Planned Load</p>
            <p className="text-lg font-extrabold text-gray-900 tabular-nums">
              ₦{totalLoadAmount.toLocaleString()}
            </p>
          </div>
          <span className="text-xs font-bold text-orange-700">{planRows.length} card{planRows.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
};

export default CardBudgetPlannerCard;
