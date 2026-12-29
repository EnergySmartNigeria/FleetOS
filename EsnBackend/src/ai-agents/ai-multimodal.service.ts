import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { AiClaudeService } from './ai-claude.service';

export type AllowedImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

@Injectable()
export class AiMultimodalService {
  private readonly logger = new Logger(AiMultimodalService.name);

  constructor(private readonly claude: AiClaudeService) {}

  private parseDataUrl(dataUrlOrBase64: string, fallbackMediaType: AllowedImageMediaType = 'image/jpeg'): {
    base64: string;
    mediaType: AllowedImageMediaType;
  } {
    const trimmed = String(dataUrlOrBase64 || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Image data is required');
    }
    const match = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,(.+)$/is.exec(trimmed);
    if (match) {
      const rawType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
      return {
        mediaType: rawType as AllowedImageMediaType,
        base64: match[2].replace(/\s+/g, ''),
      };
    }
    return {
      mediaType: fallbackMediaType,
      base64: trimmed.replace(/\s+/g, ''),
    };
  }

  private safeJsonExtract<T = Record<string, any>>(raw: string, fallback: T): T {
    try {
      const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
      const candidate = fenced ? fenced[1].trim() : raw.trim();
      const firstBrace = candidate.indexOf('{');
      const lastBrace = candidate.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      }
      return JSON.parse(candidate);
    } catch {
      return fallback;
    }
  }

  /**
   * 1. Fuel Receipt / Pump-Meter Photo Audit
   */
  async analyzeFuelReceipt(params: {
    companyId: string;
    userId: string;
    imageDataUrl: string;
    vehiclePlate?: string;
    cardDebitAmountNgn?: number;
    expectedFuelType?: string;
  }) {
    const { base64, mediaType } = this.parseDataUrl(params.imageDataUrl);
    const contextLines = [
      params.vehiclePlate ? `Vehicle Plate: ${params.vehiclePlate}` : null,
      params.cardDebitAmountNgn ? `Onafriq Card Debit Recorded: ₦${Number(params.cardDebitAmountNgn).toLocaleString()}` : null,
      params.expectedFuelType ? `Expected Fuel Type: ${params.expectedFuelType}` : null,
    ].filter(Boolean);

    const systemPrompt =
      'You are FleetOS Multimodal Fuel Audit AI for Nigerian commercial fleets. ' +
      'Inspect the uploaded fuel receipt or pump meter photo carefully and return ONLY valid JSON with no extra prose.';

    const userPrompt = [
      'Analyze this Nigerian filling station receipt or fuel pump meter photo.',
      ...contextLines,
      'Return strictly JSON matching this schema:',
      '{',
      '  "stationName": string | null,',
      '  "fuelType": "PMS" | "AGO" | "CNG" | "UNKNOWN",',
      '  "litresDispensed": number | null,',
      '  "pricePerLitreNgn": number | null,',
      '  "totalAmountNgn": number | null,',
      '  "receiptDate": string | null,',
      '  "receiptTime": string | null,',
      '  "confidenceScore": number (0-100),',
      '  "cardMatchVerdict": "VERIFIED_MATCH" | "AMOUNT_MISMATCH" | "SUSPICIOUS_RECEIPT" | "UNVERIFIED",',
      '  "varianceNgn": number | null,',
      '  "fraudFlags": string[],',
      '  "summary": string',
      '}',
    ].join('\n');

    const res = await this.claude.analyzeImage({
      companyId: params.companyId,
      userId: params.userId,
      agentName: 'Multimodal Fuel Receipt Audit',
      tier: 'FAST',
      systemPrompt,
      userPrompt,
      imageBase64: base64,
      mediaType,
      maxTokens: 700,
    });

    const parsed = this.safeJsonExtract(res.text, {
      stationName: null,
      fuelType: 'UNKNOWN',
      litresDispensed: null,
      pricePerLitreNgn: null,
      totalAmountNgn: null,
      receiptDate: null,
      receiptTime: null,
      confidenceScore: 50,
      cardMatchVerdict: 'UNVERIFIED',
      varianceNgn: null,
      fraudFlags: [],
      summary: res.text,
    });

    return {
      mode: 'FUEL_RECEIPT',
      model: res.model,
      creditsDeducted: res.creditsDeducted,
      usedByok: res.usedByok,
      analysis: parsed,
    };
  }

  /**
   * 2. JC181 Dashcam Event-Frame Vision Triage (Road / Cabin / Refuel Proof)
   */
  async analyzeDashcamFrame(params: {
    companyId: string;
    userId: string;
    imageDataUrl: string;
    vehiclePlate?: string;
    alarmType?: string;
    speedKmh?: number;
  }) {
    const { base64, mediaType } = this.parseDataUrl(params.imageDataUrl);
    const contextLines = [
      params.vehiclePlate ? `Vehicle Plate: ${params.vehiclePlate}` : null,
      params.alarmType ? `Triggered Hardware Alarm: ${params.alarmType}` : null,
      params.speedKmh != null ? `Vehicle Speed at Frame: ${params.speedKmh} km/h` : null,
    ].filter(Boolean);

    const systemPrompt =
      'You are FleetOS JC181 Dashcam Vision Triage AI for Nigerian commercial fleets. ' +
      'Inspect road or cabin camera keyframes to separate genuine safety risks (phone use, fatigue/eyes closed, no seatbelt, tailgating, unsafe overtaking) ' +
      'from false alarms (glare, sunglasses, pothole/danfo avoidance), and note if a filling station is visible. Return ONLY valid JSON.';

    const userPrompt = [
      'Inspect this dashcam snapshot from a commercial fleet vehicle.',
      ...contextLines,
      'Return strictly JSON matching this schema:',
      '{',
      '  "cameraView": "CABIN" | "ROAD" | "DUAL" | "UNKNOWN",',
      '  "verdict": "TRUE_SAFETY_RISK" | "FALSE_ALARM" | "NEEDS_REVIEW",',
      '  "riskLevel": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",',
      '  "detectedBehaviors": string[],',
      '  "roadConditions": string,',
      '  "fuelStationVisible": boolean,',
      '  "detectedStationBrand": string | null,',
      '  "coachingRecommendation": string,',
      '  "simulatorModuleSuggested": string | null,',
      '  "summary": string',
      '}',
    ].join('\n');

    const res = await this.claude.analyzeImage({
      companyId: params.companyId,
      userId: params.userId,
      agentName: 'Multimodal Dashcam Triage',
      tier: 'FAST',
      systemPrompt,
      userPrompt,
      imageBase64: base64,
      mediaType,
      maxTokens: 700,
    });

    const parsed = this.safeJsonExtract(res.text, {
      cameraView: 'UNKNOWN',
      verdict: 'NEEDS_REVIEW',
      riskLevel: 'MEDIUM',
      detectedBehaviors: [],
      roadConditions: 'Unknown',
      fuelStationVisible: false,
      detectedStationBrand: null,
      coachingRecommendation: res.text,
      simulatorModuleSuggested: null,
      summary: res.text,
    });

    return {
      mode: 'DASHCAM_FRAME',
      model: res.model,
      creditsDeducted: res.creditsDeducted,
      usedByok: res.usedByok,
      analysis: parsed,
    };
  }

  /**
   * 3. Workshop Mechanic Invoice OCR & Vehicle Damage Photo Inspection
   */
  async analyzeWorkshopScan(params: {
    companyId: string;
    userId: string;
    imageDataUrl: string;
    vehiclePlate?: string;
    vehicleModel?: string;
  }) {
    const { base64, mediaType } = this.parseDataUrl(params.imageDataUrl);
    const contextLines = [
      params.vehiclePlate ? `Vehicle Plate: ${params.vehiclePlate}` : null,
      params.vehicleModel ? `Vehicle Make/Model: ${params.vehicleModel}` : null,
    ].filter(Boolean);

    const systemPrompt =
      'You are FleetOS Multimodal Maintenance & Workshop Audit AI for Nigerian commercial fleets. ' +
      'Inspect either a handwritten/printed Nigerian mechanic invoice OR a vehicle damage/wear photo, extract structured line items & costs in Naira, ' +
      'and flag any potentially inflated or duplicate charges. Return ONLY valid JSON.';

    const userPrompt = [
      'Analyze this workshop invoice or vehicle damage/component photo.',
      ...contextLines,
      'Return strictly JSON matching this schema:',
      '{',
      '  "documentType": "MECHANIC_INVOICE" | "VEHICLE_DAMAGE_PHOTO" | "UNKNOWN",',
      '  "vendorName": string | null,',
      '  "suggestedWorkOrderTitle": string,',
      '  "workOrderType": "PREVENTIVE" | "CORRECTIVE" | "INSPECTION" | "BREAKDOWN",',
      '  "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",',
      '  "estimatedTotalNgn": number | null,',
      '  "lineItems": [{ "item": string, "qty": number, "costNgn": number | null }],',
      '  "overpricingFlags": string[],',
      '  "recommendedAction": string,',
      '  "summary": string',
      '}',
    ].join('\n');

    const res = await this.claude.analyzeImage({
      companyId: params.companyId,
      userId: params.userId,
      agentName: 'Multimodal Workshop & Damage Scan',
      tier: 'SMART',
      systemPrompt,
      userPrompt,
      imageBase64: base64,
      mediaType,
      maxTokens: 900,
    });

    const parsed = this.safeJsonExtract(res.text, {
      documentType: 'UNKNOWN',
      vendorName: null,
      suggestedWorkOrderTitle: 'Workshop Inspection',
      workOrderType: 'CORRECTIVE',
      severity: 'MEDIUM',
      estimatedTotalNgn: null,
      lineItems: [],
      overpricingFlags: [],
      recommendedAction: res.text,
      summary: res.text,
    });

    return {
      mode: 'WORKSHOP_SCAN',
      model: res.model,
      creditsDeducted: res.creditsDeducted,
      usedByok: res.usedByok,
      analysis: parsed,
    };
  }
}
