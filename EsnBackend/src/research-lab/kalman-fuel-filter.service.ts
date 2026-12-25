import { Injectable } from '@nestjs/common';

export interface RawFuelTelemetrySample {
  timestamp: string | Date;
  rawFuelPct: number;
  speedKmh?: number | null;
  voltageV?: number | null;
  isBufferedOffline?: boolean;
}

export interface FilteredFuelSample {
  timestamp: string;
  rawFuelPct: number;
  kalmanFuelPct: number;
  sloshRejected: boolean;
  innovationPct: number;
  speedKmh: number;
  voltageV: number | null;
  voltageAnomaly: 'NONE' | 'BROWNOUT' | 'SURGE';
  offlineGapMinutes: number;
}

export interface KalmanFilterSummary {
  samplesProcessed: number;
  sloshSpikesRejected: number;
  offlineBufferRecoveries: number;
  voltageSurgeEvents: number;
  voltageBrownoutEvents: number;
  rawNoiseStdDevPct: number;
  kalmanNoiseStdDevPct: number;
  noiseReductionPct: number;
  series: FilteredFuelSample[];
}

/**
 * 1D Discrete Kalman Tank-Slosh Filter & Edge Telemetry Hardening Engine.
 * Designed for capacitive & ultrasonic fuel probes on Nigerian roads:
 * - Rejects pothole/braking slosh transients using Mahalanobis innovation gating.
 * - Preserves legitimate refueling jumps (sustained upward step while speed < 5 km/h).
 * - Detects offline edge-buffer re-syncs (gaps > 10 min) and 12V/24V alternator surges.
 */
@Injectable()
export class KalmanFuelFilterService {
  /**
   * Run 1D Kalman filter over a chronologically ordered stream of raw fuel readings.
   */
  filterSeries(samples: RawFuelTelemetrySample[]): KalmanFilterSummary {
    if (!samples || samples.length === 0) {
      return {
        samplesProcessed: 0,
        sloshSpikesRejected: 0,
        offlineBufferRecoveries: 0,
        voltageSurgeEvents: 0,
        voltageBrownoutEvents: 0,
        rawNoiseStdDevPct: 0,
        kalmanNoiseStdDevPct: 0,
        noiseReductionPct: 0,
        series: [],
      };
    }

    const ordered = [...samples]
      .map((s) => ({
        ...s,
        tsMs: new Date(s.timestamp).getTime(),
        rawFuelPct: Number(s.rawFuelPct),
      }))
      .filter((s) => Number.isFinite(s.tsMs) && Number.isFinite(s.rawFuelPct))
      .sort((a, b) => a.tsMs - b.tsMs);

    if (ordered.length === 0) {
      return {
        samplesProcessed: 0,
        sloshSpikesRejected: 0,
        offlineBufferRecoveries: 0,
        voltageSurgeEvents: 0,
        voltageBrownoutEvents: 0,
        rawNoiseStdDevPct: 0,
        kalmanNoiseStdDevPct: 0,
        noiseReductionPct: 0,
        series: [],
      };
    }

    // Kalman state parameters
    let xHat = ordered[0].rawFuelPct; // estimated fuel %
    let P = 4.0; // estimation error covariance
    const Q_BASE = 0.25; // process noise variance per step
    const R_STATIONARY = 1.5; // measurement noise variance when stationary
    const R_MOVING = 9.0; // higher measurement noise when moving on rough roads

    let sloshSpikesRejected = 0;
    let offlineBufferRecoveries = 0;
    let voltageSurgeEvents = 0;
    let voltageBrownoutEvents = 0;

    const series: FilteredFuelSample[] = [];
    const rawDeltas: number[] = [];
    const kalmanDeltas: number[] = [];

    for (let i = 0; i < ordered.length; i++) {
      const curr = ordered[i];
      const prev = i > 0 ? ordered[i - 1] : null;
      const speed = Number(curr.speedKmh ?? 0);
      const dtMin = prev ? Math.max(0, (curr.tsMs - prev.tsMs) / 60000) : 0;

      // Offline buffer recovery detection (gap > 10 minutes or flagged buffered)
      const offlineGapMinutes = dtMin > 10 ? Math.round(dtMin) : 0;
      if (offlineGapMinutes > 0 || curr.isBufferedOffline) {
        offlineBufferRecoveries++;
      }

      // Voltage surge / brownout hardening check (supports 12V & 24V automotive buses)
      const v = curr.voltageV != null && Number.isFinite(Number(curr.voltageV)) ? Number(curr.voltageV) : null;
      let voltageAnomaly: 'NONE' | 'BROWNOUT' | 'SURGE' = 'NONE';
      if (v != null && v > 0) {
        const is24V = v >= 20;
        if ((!is24V && v > 15.2) || (is24V && v > 29.5)) {
          voltageAnomaly = 'SURGE';
          voltageSurgeEvents++;
        } else if ((!is24V && v < 11.4) || (is24V && v < 22.8)) {
          voltageAnomaly = 'BROWNOUT';
          voltageBrownoutEvents++;
        }
      }

      // 1. Predict step
      const qStep = Q_BASE * Math.min(10, Math.max(1, dtMin / 2));
      const pPred = P + qStep;
      const innovation = curr.rawFuelPct - xHat;

      // Check if this is a legitimate stationary refuel jump (sustained in next sample if present)
      const next = i + 1 < ordered.length ? ordered[i + 1] : null;
      const isSustainedRefuel =
        speed < 5 &&
        innovation >= 6 &&
        (!next || next.rawFuelPct - xHat >= 4.5);

      // 2. Innovation gating for pothole / braking slosh spikes
      const sloshThreshold = speed >= 5 ? 4.5 : 8.0;
      let sloshRejected = false;

      if (!isSustainedRefuel && Math.abs(innovation) > sloshThreshold) {
        // Reject transient slosh spike — keep predicted state with mild damping
        sloshRejected = true;
        sloshSpikesRejected++;
        xHat = xHat + innovation * 0.08;
        P = pPred;
      } else if (isSustainedRefuel) {
        // Rapidly track verified stationary refueling event
        xHat = curr.rawFuelPct;
        P = 1.0;
      } else {
        // Standard Kalman update
        const R = speed >= 5 ? R_MOVING : R_STATIONARY;
        const K = pPred / (pPred + R);
        xHat = xHat + K * innovation;
        P = (1 - K) * pPred;
      }

      xHat = Math.max(0, Math.min(100, xHat));

      if (i > 0) {
        rawDeltas.push(Math.abs(curr.rawFuelPct - ordered[i - 1].rawFuelPct));
        kalmanDeltas.push(Math.abs(xHat - series[i - 1].kalmanFuelPct));
      }

      series.push({
        timestamp: new Date(curr.tsMs).toISOString(),
        rawFuelPct: Number(curr.rawFuelPct.toFixed(2)),
        kalmanFuelPct: Number(xHat.toFixed(2)),
        sloshRejected,
        innovationPct: Number(innovation.toFixed(2)),
        speedKmh: Number(speed.toFixed(1)),
        voltageV: v != null ? Number(v.toFixed(2)) : null,
        voltageAnomaly,
        offlineGapMinutes,
      });
    }

    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    const rawNoise = avg(rawDeltas);
    const kalmanNoise = avg(kalmanDeltas);
    const noiseReductionPct =
      rawNoise > 0.01 ? Math.max(0, Math.min(99, Math.round(((rawNoise - kalmanNoise) / rawNoise) * 100))) : 0;

    return {
      samplesProcessed: series.length,
      sloshSpikesRejected,
      offlineBufferRecoveries,
      voltageSurgeEvents,
      voltageBrownoutEvents,
      rawNoiseStdDevPct: Number(rawNoise.toFixed(2)),
      kalmanNoiseStdDevPct: Number(kalmanNoise.toFixed(2)),
      noiseReductionPct,
      series: series.slice(-80),
    };
  }
}
