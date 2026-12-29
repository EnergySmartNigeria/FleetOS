import React, { useEffect, useState, useCallback } from 'react';
import { Play, Plus, RefreshCw, Route, Send, ShieldAlert, Users } from 'lucide-react';
import { researchLabApi } from '@/services/researchLabApi';

const fmtNgn = (n: number) => `₦${Math.round(Number(n || 0)).toLocaleString()}`;

const DispatchTransportOptimizerPanel: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [orVehicles, setOrVehicles] = useState<any[]>([]);
  const [orTrips, setOrTrips] = useState<Array<{ id: string; title: string; distanceKm: number; terrainFactor: number }>>([]);
  const [assignResult, setAssignResult] = useState<any>(null);
  const [orSources, setOrSources] = useState<Array<{ name: string; supply: number }>>([]);
  const [orDests, setOrDests] = useState<Array<{ name: string; demand: number }>>([]);
  const [orCostMatrix, setOrCostMatrix] = useState<number[][]>([]);
  const [transportResult, setTransportResult] = useState<any>(null);
  const [excludedVehicles, setExcludedVehicles] = useState<Array<{ id: string; plateNumber: string; reason: string }>>([]);
  const [dispatching, setDispatching] = useState(false);
  const [driverAssignResult, setDriverAssignResult] = useState<any>(null);
  const [vrpDepot, setVrpDepot] = useState<{ name: string; lat: number; lng: number }>({
    name: 'Ikeja HQ Depot',
    lat: 6.6018,
    lng: 3.3515,
  });
  const [vrpStops, setVrpStops] = useState<Array<{ name: string; lat: number; lng: number }>>([]);
  const [vrpResult, setVrpResult] = useState<any>(null);

  const loadDefaultsAndSolve = useCallback(async () => {
    setLoading(true);
    try {
      const defs = await researchLabApi.getOptimizationDefaults();
      setOrVehicles(defs.vehicles || []);
      setExcludedVehicles(defs.excludedVehicles || []);
      setOrTrips(defs.trips || []);
      setOrSources(defs.transport?.sources || []);
      setOrDests(defs.transport?.destinations || []);
      setOrCostMatrix(defs.transport?.costMatrix || []);
      if (defs.vrpDefaults?.depot) setVrpDepot(defs.vrpDefaults.depot);
      const stopsList = defs.vrpDefaults?.stops || [];
      setVrpStops(stopsList);

      const [aRes, tRes, dRes, vRes] = await Promise.all([
        researchLabApi.solveVehicleTripAssignment({ vehicles: defs.vehicles, trips: defs.trips }),
        researchLabApi.solveTransportDistribution({
          sources: defs.transport?.sources || [],
          destinations: defs.transport?.destinations || [],
          costMatrix: defs.transport?.costMatrix || [],
          unitLabel: defs.transport?.unitLabel || 'Litres',
        }),
        researchLabApi.getDriverVehicleAssignment().catch(() => null),
        stopsList.length > 0
          ? researchLabApi
              .solveMultiStopVrp({
                depot: defs.vrpDefaults.depot,
                stops: stopsList,
                consumptionPer100km: defs.vrpDefaults.consumptionPer100km,
                fuelPricePerLitre: defs.vrpDefaults.fuelPricePerLitre,
              })
              .catch(() => null)
          : Promise.resolve(null),
      ]);
      setAssignResult(aRes);
      setTransportResult(tRes);
      setDriverAssignResult(dRes);
      setVrpResult(vRes);
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Could not load fleet optimization data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDefaultsAndSolve();
  }, [loadDefaultsAndSolve]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Dispatch &amp; Transport Operations Research</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Exact mathematical optimization for Vehicle → Trip assignment (Hungarian Algorithm) and Multi-Depot → Site fuel/cargo distribution.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDefaultsAndSolve}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Solving...' : 'Reload Live Fleet'}
        </button>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-lg text-xs font-semibold flex items-center justify-between border ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="ml-4 font-bold">
            ✕
          </button>
        </div>
      )}

      {/* 1. Assignment Problem (Hungarian Algorithm: Vehicle -> Trip Dispatch) */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-gray-900">1. Assignment Problem — Optimal Vehicle → Trip Dispatch</h4>
            <p className="text-xs text-gray-500 mt-0.5">
              Exact Hungarian Algorithm matching your live fleet vehicles to scheduled trips to minimize total Naira energy cost.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setOrTrips((prev) => [
                  ...prev,
                  { id: `trip-${Date.now()}`, title: `Route #${prev.length + 1}`, distanceKm: 65, terrainFactor: 1.1 },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              <Plus className="w-3.5 h-3.5" /> Add Trip
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await researchLabApi.solveVehicleTripAssignment({ vehicles: orVehicles, trips: orTrips });
                setAssignResult(res);
                setBanner({
                  type: 'success',
                  text: `Solved optimal dispatch: ${fmtNgn(res.savingsNgn)} saved (${res.savingsPct}%) vs sequential assignment.`,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
            >
              <Play className="w-3.5 h-3.5" /> Solve Assignment
            </button>
            {assignResult?.assignments?.length > 0 && (
              <button
                type="button"
                disabled={dispatching}
                onClick={async () => {
                  setDispatching(true);
                  try {
                    const res = await researchLabApi.dispatchOptimalPlan(assignResult.assignments);
                    setBanner({
                      type: 'success',
                      text: `Dispatched ${res.dispatchedCount} scheduled trip(s) directly into Trip Management.`,
                    });
                  } catch (err: any) {
                    setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to dispatch plan.' });
                  } finally {
                    setDispatching(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> {dispatching ? 'Dispatching...' : 'Dispatch Optimal Plan'}
              </button>
            )}
          </div>
        </div>

        {/* Maintenance & Compliance Guardrails Notice */}
        {excludedVehicles.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-800 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <div className="font-bold">Maintenance &amp; Compliance Guardrail Active ({excludedVehicles.length} vehicle(s) auto-excluded):</div>
              <div className="mt-0.5">
                {excludedVehicles.map((ev) => `${ev.plateNumber} (${ev.reason})`).join(' · ')}
              </div>
            </div>
          </div>
        )}

        {/* Editable Trips List */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {orTrips.map((trip, idx) => (
            <div key={trip.id} className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-2">
              <input
                type="text"
                value={trip.title}
                onChange={(e) =>
                  setOrTrips((prev) => prev.map((t, i) => (i === idx ? { ...t, title: e.target.value } : t)))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-gray-500">
                  Distance (km)
                  <input
                    type="number"
                    min={5}
                    value={trip.distanceKm}
                    onChange={(e) =>
                      setOrTrips((prev) =>
                        prev.map((t, i) => (i === idx ? { ...t, distanceKm: Number(e.target.value) || 10 } : t)),
                      )
                    }
                    className="mt-1 w-full px-2 py-1 rounded-lg border border-gray-200 text-xs"
                  />
                </label>
                <label className="text-[11px] text-gray-500">
                  Route Type
                  <select
                    value={trip.terrainFactor}
                    onChange={(e) =>
                      setOrTrips((prev) =>
                        prev.map((t, i) => (i === idx ? { ...t, terrainFactor: Number(e.target.value) } : t)),
                      )
                    }
                    className="mt-1 w-full px-2 py-1 rounded-lg border border-gray-200 text-xs"
                  >
                    <option value={1.0}>Highway (1.0×)</option>
                    <option value={1.15}>Urban Traffic (1.15×)</option>
                    <option value={1.25}>Heavy / Hilly (1.25×)</option>
                  </select>
                </label>
              </div>
            </div>
          ))}
        </div>

        {assignResult && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="text-[11px] text-gray-500">Optimal Dispatch Cost</div>
                <div className="text-xl font-bold text-emerald-600 mt-0.5">{fmtNgn(assignResult.optimalCostNgn)}</div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="text-[11px] text-gray-500">Naive Sequential Cost</div>
                <div className="text-xl font-bold text-gray-900 mt-0.5">{fmtNgn(assignResult.naiveCostNgn)}</div>
              </div>
              <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3.5">
                <div className="text-[11px] text-orange-700 font-semibold">Verified Savings</div>
                <div className="text-xl font-bold text-orange-900 mt-0.5">
                  {fmtNgn(assignResult.savingsNgn)} <span className="text-xs font-semibold">({assignResult.savingsPct}%)</span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-left text-gray-500">
                    <th className="px-3.5 py-2.5">Assigned Vehicle</th>
                    <th className="px-3.5 py-2.5">Fuel / Rate</th>
                    <th className="px-3.5 py-2.5">Optimal Trip</th>
                    <th className="px-3.5 py-2.5 text-right">Distance</th>
                    <th className="px-3.5 py-2.5 text-right">Est. Energy</th>
                    <th className="px-3.5 py-2.5 text-right">Est. Cost (₦)</th>
                  </tr>
                </thead>
                <tbody>
                  {(assignResult.assignments || []).map((row: any) => (
                    <tr key={`${row.vehiclePlate}-${row.tripTitle}`} className="border-b border-gray-100">
                      <td className="px-3.5 py-2.5 font-bold text-gray-900">{row.vehiclePlate}</td>
                      <td className="px-3.5 py-2.5 text-gray-600">{row.fuelType} · {row.consumptionPer100km}/100km</td>
                      <td className="px-3.5 py-2.5 font-medium text-gray-900">{row.tripTitle}</td>
                      <td className="px-3.5 py-2.5 text-right">{row.distanceKm} km</td>
                      <td className="px-3.5 py-2.5 text-right">{row.energyNeeded} {row.energyUnit}</td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-orange-600">{fmtNgn(row.estimatedCostNgn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 1-to-1 Constraint Verification Matrix (Supply = 1, Demand = 1) + Explanatory Note */}
            {assignResult.constraintCheck && (
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-gray-900">
                    1-to-1 Constraint Verification (Supply = 1 · Demand = 1)
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-600">
                    {assignResult.constraintCheck.isBalanced
                      ? `Balanced (${assignResult.constraintCheck.vehicleCount} × ${assignResult.constraintCheck.tripCount}) — Every Supply & Demand = 1 Met`
                      : `Unbalanced (${assignResult.constraintCheck.vehicleCount} Vehicles vs ${assignResult.constraintCheck.tripCount} Trips) — Auto-Padded · ${assignResult.constraintCheck.matchedCount} Matched`}
                  </div>
                </div>

                <p className="text-[11.5px] leading-relaxed text-gray-600">
                  <strong>Note:</strong> In the Assignment Problem, every vehicle has <strong>Supply = 1</strong> (assigned to at most one trip) and every trip has <strong>Demand = 1</strong> (covered by at most one vehicle), with binary decision values <code className="font-mono">x = 1</code> (assigned) or <code className="font-mono">0</code> (not assigned). When the number of vehicles does not equal the number of trips, FleetOS automatically pads the cost matrix to square so the Hungarian solver stays balanced, then flags any standby vehicles or unassigned trips below.
                </p>

                <div className="overflow-x-auto border border-gray-200 rounded-lg bg-white">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-left text-gray-500">
                        <th className="px-3 py-2">Vehicle (Supply = 1)</th>
                        {(assignResult.constraintCheck.tripLabels || []).map((tLabel: string, j: number) => (
                          <th key={j} className="px-3 py-2 text-center max-w-[140px] truncate" title={tLabel}>
                            {tLabel}
                          </th>
                        ))}
                        <th className="px-3 py-2 text-right">Row Sum (Supply)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(assignResult.constraintCheck.binaryMatrix || []).map((row: number[], i: number) => {
                        const rowSum = assignResult.constraintCheck.rowSums?.[i] ?? 0;
                        return (
                          <tr key={i} className="border-b border-gray-100">
                            <td className="px-3 py-2 font-bold text-gray-900">
                              {assignResult.constraintCheck.vehicleLabels?.[i]}
                            </td>
                            {row.map((val, j) => (
                              <td
                                key={j}
                                className={`px-3 py-2 text-center font-mono ${
                                  val === 1 ? 'font-extrabold text-emerald-600 bg-emerald-50/70' : 'text-gray-400'
                                }`}
                              >
                                {val === 1 ? '1 ✓' : '0'}
                              </td>
                            ))}
                            <td
                              className={`px-3 py-2 text-right font-bold ${
                                rowSum === 1 ? 'text-emerald-600' : 'text-amber-600'
                              }`}
                            >
                              {rowSum} / 1 {rowSum === 1 ? 'Met' : '(Standby)'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-gray-50 border-t border-gray-200 font-bold">
                        <td className="px-3 py-2 text-gray-600">Col Sum (Demand = 1)</td>
                        {(assignResult.constraintCheck.colSums || []).map((cSum: number, j: number) => (
                          <td
                            key={j}
                            className={`px-3 py-2 text-center ${
                              cSum === 1 ? 'text-emerald-600' : 'text-amber-600'
                            }`}
                          >
                            {cSum} / 1 {cSum === 1 ? 'Met' : '(Open)'}
                          </td>
                        ))}
                        <td className="px-3 py-2 text-right text-gray-700">
                          {assignResult.constraintCheck.matchedCount} / {Math.max(assignResult.constraintCheck.vehicleCount, assignResult.constraintCheck.tripCount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {((assignResult.constraintCheck.unassignedVehicles || []).length > 0 ||
                  (assignResult.constraintCheck.unassignedTrips || []).length > 0) && (
                  <div className="flex flex-wrap gap-4 text-[11px] pt-1">
                    {(assignResult.constraintCheck.unassignedVehicles || []).length > 0 && (
                      <div className="text-amber-700 font-medium">
                        <strong>Standby Vehicles (0 trips):</strong>{' '}
                        {assignResult.constraintCheck.unassignedVehicles.join(', ')}
                      </div>
                    )}
                    {(assignResult.constraintCheck.unassignedTrips || []).length > 0 && (
                      <div className="text-amber-700 font-medium">
                        <strong>Unassigned Trips (needs vehicle):</strong>{' '}
                        {assignResult.constraintCheck.unassignedTrips.join(', ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* 2. Transportation Problem (Multi-Depot -> Site Fuel / Cargo Distribution) */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-gray-900">2. Transportation Problem — Multi-Depot → Site Distribution</h4>
            <p className="text-xs text-gray-500 mt-0.5">
              Vogel&apos;s Approximation + Stepping-Stone optimization minimizing total delivered fuel/haulage cost across depots and sites.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await researchLabApi.solveTransportDistribution({
                sources: orSources,
                destinations: orDests,
                costMatrix: orCostMatrix,
                unitLabel: 'Litres',
              });
              setTransportResult(res);
              setBanner({
                type: 'success',
                text: `Optimal distribution computed: ${fmtNgn(res.savingsNgn)} saved (${res.savingsPct}%) vs naive allocation.`,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Play className="w-3.5 h-3.5" /> Solve Transport Plan
          </button>
        </div>

        {orSources.length > 0 && orDests.length > 0 && (
          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-left text-gray-500">
                  <th className="px-3 py-2.5">Source Depot (₦/L delivered)</th>
                  {orDests.map((d, j) => (
                    <th key={j} className="px-3 py-2.5">
                      <div className="font-bold text-gray-900">{d.name}</div>
                      <div className="flex items-center gap-1 mt-1">
                        <span className="text-[10px]">Demand:</span>
                        <input
                          type="number"
                          min={0}
                          value={d.demand}
                          onChange={(e) =>
                            setOrDests((prev) =>
                              prev.map((item, idx) => (idx === j ? { ...item, demand: Number(e.target.value) || 0 } : item)),
                            )
                          }
                          className="w-20 px-1.5 py-0.5 rounded border border-gray-200 text-[11px]"
                        />
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-2.5">Supply (L)</th>
                </tr>
              </thead>
              <tbody>
                {orSources.map((s, i) => (
                  <tr key={i} className="border-b border-gray-100">
                    <td className="px-3 py-2 font-bold text-gray-900">{s.name}</td>
                    {orDests.map((_, j) => (
                      <td key={j} className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          value={orCostMatrix[i]?.[j] ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setOrCostMatrix((prev) =>
                              prev.map((row, ri) => (ri === i ? row.map((c, ci) => (ci === j ? val : c)) : row)),
                            );
                          }}
                          className="w-24 px-2 py-1 rounded-lg border border-gray-200 text-xs"
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        value={s.supply}
                        onChange={(e) =>
                          setOrSources((prev) =>
                            prev.map((item, idx) => (idx === i ? { ...item, supply: Number(e.target.value) || 0 } : item)),
                          )
                        }
                        className="w-24 px-2 py-1 rounded-lg border border-gray-200 text-xs font-semibold"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {transportResult && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="text-[11px] text-gray-500">Minimum Transport Cost</div>
                <div className="text-xl font-bold text-emerald-600 mt-0.5">{fmtNgn(transportResult.optimalCostNgn)}</div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="text-[11px] text-gray-500">Naive (Northwest) Cost</div>
                <div className="text-xl font-bold text-gray-900 mt-0.5">{fmtNgn(transportResult.naiveCostNgn)}</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div className="text-[11px] text-emerald-700 font-semibold">Cost Saved</div>
                <div className="text-xl font-bold text-emerald-900 mt-0.5">
                  {fmtNgn(transportResult.savingsNgn)} <span className="text-xs font-semibold">({transportResult.savingsPct}%)</span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-left text-gray-500">
                    <th className="px-3.5 py-2.5">From Source</th>
                    <th className="px-3.5 py-2.5">To Destination</th>
                    <th className="px-3.5 py-2.5 text-right">Optimal Volume</th>
                    <th className="px-3.5 py-2.5 text-right">Unit Cost</th>
                    <th className="px-3.5 py-2.5 text-right">Line Total (₦)</th>
                  </tr>
                </thead>
                <tbody>
                  {(transportResult.allocations || []).map((a: any, idx: number) => (
                    <tr key={`${a.source}-${a.destination}-${idx}`} className="border-b border-gray-100">
                      <td className="px-3.5 py-2.5 font-bold text-gray-900">{a.source}</td>
                      <td className="px-3.5 py-2.5 font-medium text-gray-900">{a.destination}</td>
                      <td className="px-3.5 py-2.5 text-right font-semibold">{Number(a.quantity).toLocaleString()} L</td>
                      <td className="px-3.5 py-2.5 text-right">₦{Number(a.unitCostNgn).toLocaleString()}/L</td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-emerald-600">{fmtNgn(a.lineCostNgn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 3. Driver -> Vehicle Efficiency Assignment (Hungarian Solver) */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Users className="w-4 h-4 text-orange-500 mt-1 shrink-0" />
            <div>
              <h4 className="text-base font-bold text-gray-900">3. Driver → Vehicle Efficiency Assignment</h4>
              <p className="text-xs text-gray-500 mt-0.5">
                Pairs your smoothest, lowest-incident drivers onto your heaviest / highest-burn vehicles to minimize monthly fuel waste.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await researchLabApi.getDriverVehicleAssignment();
              setDriverAssignResult(res);
              setBanner({
                type: 'success',
                text: `Driver-to-vehicle pairing solved: projected ${fmtNgn(res.monthlySavingsNgn)}/mo savings.`,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
          >
            <Play className="w-3.5 h-3.5" /> Re-Solve Pairings
          </button>
        </div>

        {driverAssignResult && driverAssignResult.pairings?.length > 0 ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="text-[11px] text-gray-500">Optimal Monthly Fuel</div>
                <div className="text-xl font-bold text-emerald-600 mt-0.5">{fmtNgn(driverAssignResult.optimalMonthlyFuelNgn)}</div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="text-[11px] text-gray-500">Naive Pairing Fuel</div>
                <div className="text-xl font-bold text-gray-900 mt-0.5">{fmtNgn(driverAssignResult.naiveMonthlyFuelNgn)}</div>
              </div>
              <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-3.5">
                <div className="text-[11px] text-orange-700 font-semibold">Projected Monthly Savings</div>
                <div className="text-xl font-bold text-orange-900 mt-0.5">
                  {fmtNgn(driverAssignResult.monthlySavingsNgn)}{' '}
                  <span className="text-xs font-semibold">({driverAssignResult.savingsPct}%)</span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-left text-gray-500">
                    <th className="px-3.5 py-2.5">Driver</th>
                    <th className="px-3.5 py-2.5 text-right">Smoothness Score</th>
                    <th className="px-3.5 py-2.5 text-right">30d Harsh Events</th>
                    <th className="px-3.5 py-2.5">Optimal Vehicle</th>
                    <th className="px-3.5 py-2.5 text-right">Projected Fuel / Mo</th>
                    <th className="px-3.5 py-2.5">Rationale</th>
                  </tr>
                </thead>
                <tbody>
                  {driverAssignResult.pairings.map((p: any) => (
                    <tr key={`${p.driverName}-${p.vehiclePlate}`} className="border-b border-gray-100">
                      <td className="px-3.5 py-2.5 font-bold text-gray-900">{p.driverName}</td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-emerald-600">{p.smoothnessScore}/100</td>
                      <td className="px-3.5 py-2.5 text-right">{p.harshEvents30d}</td>
                      <td className="px-3.5 py-2.5 font-bold text-gray-900">
                        {p.vehiclePlate} <span className="text-gray-500 font-normal">({p.fuelType} · {p.consumptionPer100km}/100km)</span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-orange-600">{fmtNgn(p.projectedMonthlyFuelNgn)}</td>
                      <td className="px-3.5 py-2.5 text-gray-500">{p.rationale}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="text-xs text-gray-500">Assign drivers to vehicles to run Driver → Vehicle efficiency optimization.</p>
        )}
      </div>

      {/* 4. Multi-Stop Vehicle Routing Problem (VRP / 2-Opt Sequencer) */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Route className="w-4 h-4 text-emerald-500 mt-1 shrink-0" />
            <div>
              <h4 className="text-base font-bold text-gray-900">4. Multi-Stop Route Sequencer (VRP · 2-Opt Local Search)</h4>
              <p className="text-xs text-gray-500 mt-0.5">
                Orders multi-drop delivery stops from <strong>{vrpDepot.name}</strong> to eliminate backtracking and cut route km &amp; fuel burn.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await researchLabApi.solveMultiStopVrp({ depot: vrpDepot, stops: vrpStops });
              setVrpResult(res);
              setBanner({
                type: 'success',
                text: `Multi-stop route optimized: ${res.savedKm} km (${res.savedPct}%) and ${fmtNgn(res.savedFuelNgn)} fuel saved.`,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Play className="w-3.5 h-3.5" /> Optimize Stop Order
          </button>
        </div>

        {vrpResult && vrpResult.orderedStops?.length > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="text-[11px] text-gray-500">Optimized Route Distance</div>
                <div className="text-xl font-bold text-emerald-600 mt-0.5">
                  {vrpResult.optimizedKm} km <span className="text-xs font-normal text-gray-500">(vs {vrpResult.originalKm} km)</span>
                </div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <div className="text-[11px] text-gray-500">Distance Cut</div>
                <div className="text-xl font-bold text-gray-900 mt-0.5">
                  -{vrpResult.savedKm} km <span className="text-xs font-semibold text-emerald-600">({vrpResult.savedPct}%)</span>
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div className="text-[11px] text-emerald-700 font-semibold">Fuel Saved per Run</div>
                <div className="text-xl font-bold text-emerald-900 mt-0.5">
                  {fmtNgn(vrpResult.savedFuelNgn)} <span className="text-xs font-normal">({fmtNgn(vrpResult.optimizedFuelNgn)} est.)</span>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-left text-gray-500">
                    <th className="px-3.5 py-2.5">Stop #</th>
                    <th className="px-3.5 py-2.5">Optimal Drop-Off Sequence</th>
                    <th className="px-3.5 py-2.5 text-right">Leg Distance</th>
                    <th className="px-3.5 py-2.5 text-right">Cumulative Distance</th>
                  </tr>
                </thead>
                <tbody>
                  {vrpResult.orderedStops.map((st: any) => (
                    <tr key={st.sequence} className="border-b border-gray-100">
                      <td className="px-3.5 py-2.5 font-bold text-emerald-600">#{st.sequence}</td>
                      <td className="px-3.5 py-2.5 font-semibold text-gray-900">{st.name}</td>
                      <td className="px-3.5 py-2.5 text-right">{st.legKm} km</td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-gray-900">{st.cumulativeKm} km</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default DispatchTransportOptimizerPanel;
