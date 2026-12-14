import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/shadcn-button';
import { Input } from '@/components/ui/input';
import {
  createWorkOrder,
  dispatchWorkOrderToVendor,
  type DispatchWorkOrderResponse,
} from '@/services/vehicleService';
import type { MaintenanceVendor } from '@/services/settingsApi';

interface ReportBreakdownModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicles: any[];
  vendors: MaintenanceVendor[];
  onCreated: () => void;
}

const FAULT_CATEGORIES = [
  'Engine Failure',
  'Flat / Burst Tyre',
  'Dead Battery',
  'Accident / Collision',
  'Transmission / Clutch',
  'Electrical / Alternator',
  'Out of Fuel',
  'Other',
];

const isTowingPartner = (v: MaintenanceVendor) => {
  const hay = `${v.specialty || ''} ${v.name || ''} ${(v as any).notes || ''}`.toLowerCase();
  return hay.includes('tow') || hay.includes('rescue') || hay.includes('recovery') || hay.includes('roadside');
};

const ReportBreakdownModal: React.FC<ReportBreakdownModalProps> = ({
  isOpen,
  onClose,
  vehicles,
  vendors,
  onCreated,
}) => {
  const [vehicleId, setVehicleId] = useState('');
  const [category, setCategory] = useState('Engine Failure');
  const [description, setDescription] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [requiresTowing, setRequiresTowing] = useState(true);
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [customVendorName, setCustomVendorName] = useState('');
  const [customVendorPhone, setCustomVendorPhone] = useState('');
  const [customVendorEmail, setCustomVendorEmail] = useState('');
  const [dropoffWorkshop, setDropoffWorkshop] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dispatchResult, setDispatchResult] = useState<{
    plate: string;
    magicLink: string;
    vendorName: string;
    vendorPhone?: string | null;
    mapsUrl?: string | null;
    dropoff?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedVehicle = useMemo(
    () => (vehicles || []).find((v) => v.id === vehicleId) || null,
    [vehicles, vehicleId]
  );

  const liveLat = selectedVehicle?.lastLatitude != null ? Number(selectedVehicle.lastLatitude) : null;
  const liveLng = selectedVehicle?.lastLongitude != null ? Number(selectedVehicle.lastLongitude) : null;
  const liveAddress = selectedVehicle?.lastLocation || null;
  const mapsUrl =
    liveLat != null && liveLng != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${liveLat},${liveLng}`
      : null;

  const sortedTowVendors = useMemo(() => {
    const active = (vendors || []).filter((v) => (v as any).isActive !== false);
    return [...active].sort((a, b) => Number(isTowingPartner(b)) - Number(isTowingPartner(a)));
  }, [vendors]);

  const workshopOptions = useMemo(
    () => (vendors || []).filter((v) => (v as any).isActive !== false && !isTowingPartner(v)),
    [vendors]
  );

  const resetAndClose = () => {
    setVehicleId('');
    setCategory('Engine Failure');
    setDescription('');
    setDriverPhone('');
    setRequiresTowing(true);
    setSelectedVendorId('');
    setCustomVendorName('');
    setCustomVendorPhone('');
    setCustomVendorEmail('');
    setDropoffWorkshop('');
    setError(null);
    setDispatchResult(null);
    setCopied(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleId) {
      setError('Please select the affected vehicle.');
      return;
    }

    const pickedVendor = sortedTowVendors.find((v) => v.id === selectedVendorId) || null;
    const vendorName = pickedVendor?.name || customVendorName.trim() || '';
    const vendorPhone = pickedVendor?.phone || customVendorPhone.trim() || undefined;
    const vendorEmail = pickedVendor?.email || customVendorEmail.trim() || undefined;

    setSubmitting(true);
    setError(null);
    try {
      const wo = await createWorkOrder({
        vehicleId,
        type: 'BREAKDOWN',
        title: `${requiresTowing ? 'Breakdown & Tow' : 'Roadside Breakdown'}: ${category}`,
        description: description.trim() || `${category} reported for ${selectedVehicle?.plateNumber || 'vehicle'}.`,
        ...(vendorName ? { serviceCenter: vendorName } : {}),
        ...(vendorEmail ? { vendorEmail } : {}),
        ...(vendorPhone ? { vendorPhone } : {}),
        isBreakdown: true,
        breakdownCategory: category,
        ...(liveLat != null ? { breakdownLat: liveLat } : {}),
        ...(liveLng != null ? { breakdownLng: liveLng } : {}),
        ...(liveAddress ? { breakdownAddress: liveAddress } : {}),
        requiresTowing,
        ...(requiresTowing && dropoffWorkshop.trim() ? { dropoffWorkshop: dropoffWorkshop.trim() } : {}),
        ...(driverPhone.trim() ? { driverPhone: driverPhone.trim() } : {}),
      });

      let dispatchRes: DispatchWorkOrderResponse | null = null;
      if (vendorName || vendorEmail || vendorPhone) {
        try {
          dispatchRes = await dispatchWorkOrderToVendor(wo.id, {
            vendorName: vendorName || 'Roadside / Tow Partner',
            ...(vendorEmail ? { vendorEmail } : {}),
            ...(vendorPhone ? { vendorPhone } : {}),
            sendEmail: Boolean(vendorEmail),
          });
        } catch {
          // Work order still created even if email fails
        }
      }

      onCreated();

      if (dispatchRes?.magicLink) {
        setDispatchResult({
          plate: selectedVehicle?.plateNumber || 'Fleet Vehicle',
          magicLink: dispatchRes.magicLink,
          vendorName: vendorName || 'Tow / Rescue Partner',
          vendorPhone: vendorPhone || null,
          mapsUrl,
          ...(dropoffWorkshop.trim() ? { dropoff: dropoffWorkshop.trim() } : {}),
        });
      } else {
        resetAndClose();
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to log breakdown.');
    } finally {
      setSubmitting(false);
    }
  };

  const buildWhatsAppUrl = () => {
    if (!dispatchResult) return '#';
    const lines = [
      `🚨 *ESN FleetOS Tow / Breakdown Dispatch*`,
      `Vehicle: *${dispatchResult.plate}*`,
      `Issue: ${category}`,
      dispatchResult.mapsUrl ? `📍 Pickup GPS: ${dispatchResult.mapsUrl}` : '',
      dispatchResult.dropoff ? `🔧 Drop-off Workshop: ${dispatchResult.dropoff}` : '',
      driverPhone ? `📞 Driver Phone: ${driverPhone}` : '',
      ``,
      `👉 Open Live Tow Job Card (No login needed):`,
      dispatchResult.magicLink,
    ]
      .filter(Boolean)
      .join('\n');
    const cleanPhone = (dispatchResult.vendorPhone || '').replace(/[^\d]/g, '');
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines)}`
      : `https://wa.me/?text=${encodeURIComponent(lines)}`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) resetAndClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0">
        <div className="px-6 py-4 border-b border-slate-200 bg-red-50/60">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-950">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              <span>Report Vehicle Breakdown &amp; Tow Dispatch</span>
            </DialogTitle>
            <DialogDescription className="text-red-800/80">
              Automatically attaches live JimiIoT GPS coordinates and dispatches a magic-link job card to your tow truck or roadside mechanic.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-6">
          {dispatchResult ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-900 space-y-1">
                  <div className="font-bold text-sm">Breakdown Logged &amp; Tow Job Card Ready</div>
                  <p>
                    Dispatched to <strong>{dispatchResult.vendorName}</strong> for vehicle{' '}
                    <strong>{dispatchResult.plate}</strong>. Share the link below via WhatsApp so the tow driver gets 1-tap GPS navigation and status buttons.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Live Tow Job Card Magic Link
                </div>
                <div className="flex items-center gap-2">
                  <Input readOnly value={dispatchResult.magicLink} className="text-xs bg-white font-mono" />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(dispatchResult.magicLink);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild className="bg-emerald-600 hover:bg-emerald-700 text-white">
                    <a href={buildWhatsAppUrl()} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="w-4 h-4" />
                      Send to Tow Driver on WhatsApp
                    </a>
                  </Button>
                  <Button asChild variant="outline">
                    <a href={dispatchResult.magicLink} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="w-3.5 h-3.5" />
                      Preview Job Card
                    </a>
                  </Button>
                </div>
                <Button type="button" variant="dark" onClick={resetAndClose}>
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Vehicle & Live GPS */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Affected Vehicle <span className="text-red-500">*</span>
                </label>
                <select
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                  required
                >
                  <option value="">Select vehicle...</option>
                  {(vehicles || []).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plateNumber} — {v.make} {v.model}
                      {v.assignedDriver ? ` (${v.assignedDriver})` : ''}
                    </option>
                  ))}
                </select>

                {selectedVehicle && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-start gap-2 min-w-0">
                      <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          {liveAddress || (liveLat != null ? `GPS: ${liveLat.toFixed(5)}, ${liveLng?.toFixed(5)}` : 'No recent GPS lock')}
                        </div>
                        {liveLat != null && liveLng != null && (
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            Live Tracker Pin: {liveLat.toFixed(5)}, {liveLng.toFixed(5)}
                          </div>
                        )}
                      </div>
                    </div>
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:underline shrink-0"
                      >
                        View on Google Maps
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Fault Category */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Breakdown Cause</label>
                <div className="flex flex-wrap gap-1.5">
                  {FAULT_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCategory(c)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        category === c
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tow Truck vs Roadside Mechanic */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRequiresTowing(true)}
                  className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                    requiresTowing
                      ? 'border-orange-500 bg-orange-50/60'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <Truck className={`w-5 h-5 shrink-0 mt-0.5 ${requiresTowing ? 'text-orange-600' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Dispatch Tow Truck</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Recover vehicle on flatbed to drop-off workshop &amp; auto-open repair job.
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRequiresTowing(false)}
                  className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-start gap-3 ${
                    !requiresTowing
                      ? 'border-orange-500 bg-orange-50/60'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <Wrench className={`w-5 h-5 shrink-0 mt-0.5 ${!requiresTowing ? 'text-orange-600' : 'text-slate-400'}`} />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Roadside Mechanic Only</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Send mobile technician to fix on-site (tyre, battery, minor fault).
                    </div>
                  </div>
                </button>
              </div>

              {/* Tow / Rescue Partner */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    {requiresTowing ? 'Towing Partner' : 'Roadside Vendor'}
                  </label>
                  <select
                    value={selectedVendorId}
                    onChange={(e) => setSelectedVendorId(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                  >
                    <option value="">Custom / Enter below...</option>
                    {sortedTowVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {isTowingPartner(v) ? '🚚 ' : ''}
                        {v.name} ({v.city})
                      </option>
                    ))}
                  </select>
                </div>

                {requiresTowing && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Drop-off Workshop (Auto-opens repair order on delivery)
                    </label>
                    <input
                      list="workshop-dropoff-list"
                      value={dropoffWorkshop}
                      onChange={(e) => setDropoffWorkshop(e.target.value)}
                      placeholder="e.g. Automedics Limited, Ketu"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                    />
                    <datalist id="workshop-dropoff-list">
                      {workshopOptions.map((w) => (
                        <option key={w.id} value={`${w.name} (${w.city})`} />
                      ))}
                    </datalist>
                  </div>
                )}
              </div>

              {!selectedVendorId && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Tow / Vendor Name
                    </label>
                    <Input
                      value={customVendorName}
                      onChange={(e) => setCustomVendorName(e.target.value)}
                      placeholder="e.g. AA Rescue"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      WhatsApp / Phone
                    </label>
                    <Input
                      value={customVendorPhone}
                      onChange={(e) => setCustomVendorPhone(e.target.value)}
                      placeholder="+234 80..."
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Email (optional)
                    </label>
                    <Input
                      type="email"
                      value={customVendorEmail}
                      onChange={(e) => setCustomVendorEmail(e.target.value)}
                      placeholder="dispatch@tow.com"
                    />
                  </div>
                </div>
              )}

              {/* Driver Phone & Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Driver Phone</label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      value={driverPhone}
                      onChange={(e) => setDriverPhone(e.target.value)}
                      className="pl-8"
                      placeholder="+234 80..."
                    />
                  </div>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Situation Notes (visible to tow driver)
                  </label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Parked on Third Mainland Bridge shoulder, engine smoking"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button type="button" variant="outline" onClick={resetAndClose}>
                  Cancel
                </Button>
                <Button type="submit" variant="destructive" disabled={submitting}>
                  <Truck className="w-4 h-4" />
                  {submitting
                    ? 'Dispatching...'
                    : requiresTowing
                      ? 'Log Breakdown & Dispatch Tow'
                      : 'Log Roadside Breakdown'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ReportBreakdownModal;
