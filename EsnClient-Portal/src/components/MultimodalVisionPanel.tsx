import React, { useState } from 'react';
import { Camera, Fuel, Wrench, Upload, Sparkles, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  analyzeFuelReceiptImage,
  analyzeDashcamFrameImage,
  analyzeWorkshopScanImage,
  type MultimodalVisionResponse,
} from '@/services/aiAgentsService';

type VisionMode = 'fuel' | 'dashcam' | 'workshop';

const MultimodalVisionPanel: React.FC = () => {
  const [mode, setMode] = useState<VisionMode>('fuel');
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');

  const [vehiclePlate, setVehiclePlate] = useState('');
  const [cardDebitAmount, setCardDebitAmount] = useState('');
  const [expectedFuelType, setExpectedFuelType] = useState('PMS');
  const [alarmType, setAlarmType] = useState('Fatigue / Distraction (DMS)');
  const [speedKmh, setSpeedKmh] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MultimodalVisionResponse | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setError('Image is too large. Please upload an image under 6 MB.');
      return;
    }
    setError(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!imageDataUrl) {
      setError('Please upload a photo or dashcam frame first.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      let res: MultimodalVisionResponse;
      if (mode === 'fuel') {
        res = await analyzeFuelReceiptImage({
          imageDataUrl,
          vehiclePlate: vehiclePlate.trim() || undefined,
          cardDebitAmountNgn: cardDebitAmount ? Number(cardDebitAmount) : undefined,
          expectedFuelType,
        });
      } else if (mode === 'dashcam') {
        res = await analyzeDashcamFrameImage({
          imageDataUrl,
          vehiclePlate: vehiclePlate.trim() || undefined,
          alarmType: alarmType.trim() || undefined,
          speedKmh: speedKmh ? Number(speedKmh) : undefined,
        });
      } else {
        res = await analyzeWorkshopScanImage({
          imageDataUrl,
          vehiclePlate: vehiclePlate.trim() || undefined,
          vehicleModel: vehicleModel.trim() || undefined,
        });
      }
      setResult(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Multimodal analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const a: any = result?.analysis || {};

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
            Claude Vision · Multimodal Fleet Intelligence
          </div>
          <h2 className="text-lg font-extrabold text-gray-900 mt-0.5">
            Multimodal Vision Analyzer
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Inspect fuel receipts &amp; pump meters, verify JC181 dashcam safety/refuel frames, and audit mechanic invoices or vehicle damage photos.
          </p>
        </div>
      </div>

      {/* Clean Underline Mode Selector (No Pills) */}
      <div className="flex flex-wrap gap-6 border-b border-gray-200 text-sm font-bold">
        {[
          { key: 'fuel' as const, label: 'Fuel Receipt / Pump Audit', icon: Fuel },
          { key: 'dashcam' as const, label: 'JC181 Dashcam Frame Triage', icon: Camera },
          { key: 'workshop' as const, label: 'Workshop Invoice & Damage Scan', icon: Wrench },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMode(tab.key);
                setResult(null);
                setError(null);
              }}
              className={`pb-3 inline-flex items-center gap-2 border-b-2 transition-colors ${
                active
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Upload + Context Inputs */}
        <div className="space-y-4">
          <label className="block border-2 border-dashed border-gray-300 hover:border-orange-400 rounded-xl p-5 text-center cursor-pointer transition-colors bg-gray-50">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            {imageDataUrl ? (
              <div className="space-y-2">
                <img
                  src={imageDataUrl}
                  alt="Uploaded preview"
                  className="max-h-52 mx-auto rounded-lg object-contain border border-gray-200"
                />
                <p className="text-xs font-semibold text-gray-600">{fileName} — click to replace</p>
              </div>
            ) : (
              <div className="py-6 space-y-2">
                <Upload className="w-7 h-7 text-orange-500 mx-auto" />
                <p className="text-sm font-bold text-gray-800">
                  {mode === 'fuel'
                    ? 'Upload Filling Station Receipt or Pump Meter Photo'
                    : mode === 'dashcam'
                      ? 'Upload JC181 Road or Cabin Dashcam Snapshot'
                      : 'Upload Mechanic Invoice or Vehicle Damage Photo'}
                </p>
                <p className="text-xs text-gray-500">JPEG, PNG or WebP · Max 6 MB</p>
              </div>
            )}
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Vehicle Plate (Optional)</label>
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder="e.g. EKY 48 DN"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-900"
              />
            </div>

            {mode === 'fuel' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Onafriq Card Debit (₦)</label>
                  <input
                    type="number"
                    value={cardDebitAmount}
                    onChange={(e) => setCardDebitAmount(e.target.value)}
                    placeholder="e.g. 40000"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Expected Fuel Type</label>
                  <select
                    value={expectedFuelType}
                    onChange={(e) => setExpectedFuelType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-900"
                  >
                    <option value="PMS">PMS (Petrol)</option>
                    <option value="AGO">AGO (Diesel)</option>
                    <option value="CNG">CNG</option>
                  </select>
                </div>
              </>
            )}

            {mode === 'dashcam' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Triggered Alarm</label>
                  <input
                    type="text"
                    value={alarmType}
                    onChange={(e) => setAlarmType(e.target.value)}
                    placeholder="e.g. Harsh Braking / DMS Fatigue"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Vehicle Speed (km/h)</label>
                  <input
                    type="number"
                    value={speedKmh}
                    onChange={(e) => setSpeedKmh(e.target.value)}
                    placeholder="e.g. 68"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-900"
                  />
                </div>
              </>
            )}

            {mode === 'workshop' && (
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Vehicle Make / Model</label>
                <input
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="e.g. Toyota Hiace 2021"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-900"
                />
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loading || !imageDataUrl}
            className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? 'Analyzing Image with Claude Vision...' : 'Run Multimodal Analysis'}
          </button>
        </div>

        {/* Right: Structured AI Result */}
        <div className="border border-gray-200 rounded-xl p-5 bg-gray-50 flex flex-col justify-between">
          {!result ? (
            <div className="my-auto text-center py-10 space-y-2">
              <p className="text-sm font-bold text-gray-700">Structured Vision Output</p>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Upload a photo on the left and click <strong>Run Multimodal Analysis</strong> to extract verified figures, safety verdicts, or workshop line items.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-200">
                <div className="inline-flex items-center gap-2 text-sm font-extrabold text-gray-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Analysis Complete
                </div>
                <span className="text-[11px] font-semibold text-gray-500">
                  {result.model} · {result.usedByok ? 'BYOK' : `${result.creditsDeducted} credit(s)`}
                </span>
              </div>

              {/* Mode 1: Fuel Receipt Output */}
              {result.mode === 'FUEL_RECEIPT' && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <div className="text-gray-500">Station</div>
                      <div className="font-bold text-gray-900 mt-0.5">{a.stationName || 'Not detected'}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <div className="text-gray-500">Verdict</div>
                      <div className={`font-extrabold mt-0.5 ${a.cardMatchVerdict === 'VERIFIED_MATCH' ? 'text-emerald-600' : 'text-orange-600'}`}>
                        {a.cardMatchVerdict || 'UNVERIFIED'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <div className="text-gray-500">Litres &amp; Rate</div>
                      <div className="font-bold text-gray-900 mt-0.5">
                        {a.litresDispensed != null ? `${a.litresDispensed} L` : '—'}
                        {a.pricePerLitreNgn != null ? ` @ ₦${Number(a.pricePerLitreNgn).toLocaleString()}/L` : ''}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <div className="text-gray-500">Receipt Total</div>
                      <div className="font-extrabold text-gray-900 mt-0.5">
                        {a.totalAmountNgn != null ? `₦${Number(a.totalAmountNgn).toLocaleString()}` : '—'}
                      </div>
                    </div>
                  </div>
                  {Array.isArray(a.fraudFlags) && a.fraudFlags.length > 0 && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">
                      <strong>Fraud / Audit Flags:</strong> {a.fraudFlags.join(' · ')}
                    </div>
                  )}
                  <p className="text-gray-700 leading-relaxed">{a.summary}</p>
                </div>
              )}

              {/* Mode 2: Dashcam Output */}
              {result.mode === 'DASHCAM_FRAME' && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <div className="text-gray-500">Triage Verdict</div>
                      <div className={`font-extrabold mt-0.5 ${a.verdict === 'FALSE_ALARM' ? 'text-emerald-600' : 'text-red-600'}`}>
                        {a.verdict || 'NEEDS_REVIEW'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <div className="text-gray-500">Risk Level &amp; View</div>
                      <div className="font-bold text-gray-900 mt-0.5">{a.riskLevel} · {a.cameraView}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200 col-span-2">
                      <div className="text-gray-500">Filling Station Visual Proof</div>
                      <div className="font-bold text-gray-900 mt-0.5">
                        {a.fuelStationVisible ? `Yes (${a.detectedStationBrand || 'Filling Station Visible'})` : 'No filling station visible in frame'}
                      </div>
                    </div>
                  </div>
                  {Array.isArray(a.detectedBehaviors) && a.detectedBehaviors.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <strong>Observed Behaviors:</strong> {a.detectedBehaviors.join(', ')}
                    </div>
                  )}
                  <div className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-orange-900">
                    <strong>Driver Coaching:</strong> {a.coachingRecommendation}
                    {a.simulatorModuleSuggested && (
                      <div className="mt-1 font-bold">Suggested ESN Simulator Module: {a.simulatorModuleSuggested}</div>
                    )}
                  </div>
                </div>
              )}

              {/* Mode 3: Workshop Output */}
              {result.mode === 'WORKSHOP_SCAN' && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <div className="text-gray-500">Suggested Work Order</div>
                      <div className="font-bold text-gray-900 mt-0.5">{a.suggestedWorkOrderTitle || 'Inspection'}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                      <div className="text-gray-500">Estimated Total</div>
                      <div className="font-extrabold text-orange-600 mt-0.5">
                        {a.estimatedTotalNgn != null ? `₦${Number(a.estimatedTotalNgn).toLocaleString()}` : '—'}
                      </div>
                    </div>
                  </div>
                  {Array.isArray(a.lineItems) && a.lineItems.length > 0 && (
                    <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-100 text-gray-600">
                          <tr>
                            <th className="px-2.5 py-1.5">Part / Service</th>
                            <th className="px-2.5 py-1.5 text-right">Qty</th>
                            <th className="px-2.5 py-1.5 text-right">Cost</th>
                          </tr>
                        </thead>
                        <tbody>
                          {a.lineItems.map((li: any, idx: number) => (
                            <tr key={idx} className="border-t border-gray-100">
                              <td className="px-2.5 py-1.5 font-medium text-gray-900">{li.item}</td>
                              <td className="px-2.5 py-1.5 text-right">{li.qty ?? 1}</td>
                              <td className="px-2.5 py-1.5 text-right font-bold">
                                {li.costNgn != null ? `₦${Number(li.costNgn).toLocaleString()}` : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {Array.isArray(a.overpricingFlags) && a.overpricingFlags.length > 0 && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">
                      <strong>Audit Flags:</strong> {a.overpricingFlags.join(' · ')}
                    </div>
                  )}
                  <p className="text-gray-700 leading-relaxed">{a.recommendedAction || a.summary}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MultimodalVisionPanel;
