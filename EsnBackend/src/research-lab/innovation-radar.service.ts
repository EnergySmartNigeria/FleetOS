import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { EmailService } from '../email/email.service';

export type InnovationStatus = 'NEW' | 'SAVED' | 'BUILD_NEXT' | 'DISMISSED';

export interface InnovationRadarItem {
  id: string;
  title: string;
  category: string;
  sourceName: string;
  sourceUrl: string | null;
  summary: string;
  fleetosImpact: string;
  targetModule: string;
  impactScore: number;
  status: InnovationStatus;
  editionWeek: string;
  isLiveWeb: boolean;
  createdAt: string;
  updatedAt: string;
}

const RSS_FEEDS: Array<{ name: string; url: string; defaultCategory: string }> = [
  { name: 'Electrek', url: 'https://electrek.co/feed/', defaultCategory: 'EV & Battery Tech' },
  { name: 'CleanTechnica', url: 'https://cleantechnica.com/feed/', defaultCategory: 'Clean Energy & CNG/EV' },
  { name: 'FleetOwner', url: 'https://www.fleetowner.com/rss', defaultCategory: 'Commercial Fleet Ops' },
  { name: 'TechCrunch Mobility', url: 'https://techcrunch.com/category/transportation/feed/', defaultCategory: 'AI & Mobility Tech' },
];

const FLEET_KEYWORDS = [
  'fleet', 'telematics', 'fuel', 'diesel', 'petrol', 'cng', 'electric', 'ev ', 'battery',
  'charging', 'charger', 'route', 'routing', 'dispatch', 'driver', 'dashcam', 'safety',
  'maintenance', 'predictive', 'sensor', 'gps', 'logistics', 'truck', 'van', 'commercial',
  'carbon', 'emissions', 'microgrid', 'solar', 'theft', 'fraud', 'ai ', 'autonomous', 'hybrid',
];

const CURATED_FRONTIER_IDEAS: Array<{
  title: string;
  category: string;
  sourceName: string;
  sourceUrl: string | null;
  summary: string;
  fleetosImpact: string;
  targetModule: string;
  impactScore: number;
}> = [
  {
    title: 'Predictive Alternator & Starter Failure Detection via Voltage-Ripple Telemetry',
    category: 'Predictive Maintenance',
    sourceName: 'ESN R&E Frontier',
    sourceUrl: null,
    summary:
      'Modern telematics platforms detect battery and alternator degradation 14–21 days before roadside breakdown by monitoring cranking voltage dips (<10.2V) and charging ripple (>14.8V or <13.1V) already sent by GPS trackers.',
    fleetosImpact:
      'FleetOS already ingests external battery voltage from Tracksolid/Teltonika devices. Adding a rolling 7-day cranking-voltage anomaly rule can prevent costly roadside tow-outs for Nigerian inter-state fleets with zero extra hardware.',
    targetModule: 'Maintenance & Vehicle Health',
    impactScore: 94,
  },
  {
    title: 'WhatsApp Voice-First Driver Assistant for Dispatch, Receipts & SOS',
    category: 'AI & Driver Experience',
    sourceName: 'ESN R&E Frontier',
    sourceUrl: null,
    summary:
      'Commercial fleets in emerging markets are adopting WhatsApp voice-note bots that let drivers snap fuel receipts, confirm trip arrivals, and report breakdowns without downloading or learning a heavy mobile app.',
    fleetosImpact:
      'Integrating a WhatsApp Business webhook into FleetOS Trip Management & Card Reconciliation lets drivers photograph pump receipts after card spend — closing the last-mile fraud gap on non-IoT cards.',
    targetModule: 'Fraud Center & Driver App',
    impactScore: 92,
  },
  {
    title: 'Dynamic Fuel-Station Price Arbitrage Routing (Corridor Cheapest-Pump Guidance)',
    category: 'Fuel & Card Governance',
    sourceName: 'ESN R&E Frontier',
    sourceUrl: null,
    summary:
      'Enterprise fuel-card networks now combine live state/corridor pump pricing with vehicle range to route drivers to verified lower-cost stations along their active corridor, saving 4–7% on monthly fuel spend.',
    fleetosImpact:
      'Using ESN Regional Fuel Benchmarks + Filling Station Purity Index, FleetOS can alert drivers when their tank drops below 25% and suggest the highest-purity, lowest-₦/L partner station within 5 km.',
    targetModule: 'Cards & Regional Fuel Prices',
    impactScore: 91,
  },
  {
    title: 'AI Dashcam + IMU Event Fusion for Automated Driver Coaching Clips',
    category: 'Safety & Telematics',
    sourceName: 'ESN R&E Frontier',
    sourceUrl: null,
    summary:
      'Leading global fleet platforms pair harsh-braking/cornering IMU triggers with 10-second edge video clips to separate defensive emergency stops from reckless driving — cutting false coaching alerts by 60%.',
    fleetosImpact:
      'When FleetOS rolls out dual-facing dashcams, linking 10s event clips directly into Driver Intelligence & the ESN Simulator Bridge turns harsh events into undeniable visual coaching moments.',
    targetModule: 'Driver Intelligence & Simulator',
    impactScore: 89,
  },
  {
    title: 'Solar + BESS + Depot EV Tariff Arbitrage (Smart Time-of-Use Charging)',
    category: 'Clean Energy & CNG/EV',
    sourceName: 'ESN R&E Frontier',
    sourceUrl: null,
    summary:
      'Depot charging controllers now dynamically throttle OCPP charger power based on live solar inverter output and diesel-generator load, preventing generator overload while slashing blended ₦/kWh cost by 30%+.',
    fleetosImpact:
      'Extends FleetOS OCPP & Depot Energy with automated load-shedding rules so chargers pause during diesel-gen peaks and ramp up during daytime solar surplus.',
    targetModule: 'Energy & Transition (OCPP)',
    impactScore: 88,
  },
  {
    title: 'Hybrid Satellite / Store-and-Forward Dead-Zone Geofence Verification',
    category: 'Edge Hardware & IoT',
    sourceName: 'ESN R&E Frontier',
    sourceUrl: null,
    summary:
      'Long-haul African logistics operators face 40–120 km GSM dead zones. Next-gen edge firmware buffers encrypted 5-second GPS+fuel packets and verifies corridor integrity upon GSM reconnection.',
    fleetosImpact:
      'Strengthens FleetOS Kalman Edge Lab & Fraud Center so sudden fuel drops inside GSM dead zones are reconstructed accurately instead of being missed or misclassified.',
    targetModule: 'ESN R&E Lab (Edge Kalman)',
    impactScore: 86,
  },
];

@Injectable()
export class InnovationRadarService implements OnModuleInit {
  private readonly logger = new Logger(InnovationRadarService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly emailService: EmailService,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS innovation_radar_items (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          title VARCHAR(320) NOT NULL,
          category VARCHAR(100) NOT NULL,
          source_name VARCHAR(120) NOT NULL,
          source_url TEXT,
          summary TEXT NOT NULL,
          fleetos_impact TEXT NOT NULL,
          target_module VARCHAR(140) NOT NULL,
          impact_score INT NOT NULL DEFAULT 85,
          status VARCHAR(24) NOT NULL DEFAULT 'NEW',
          edition_week VARCHAR(20) NOT NULL,
          is_live_web BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await this.dataSource.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_innovation_radar_title_unique
        ON innovation_radar_items (LOWER(title));
      `);
      await this.seedFrontierIdeasIfEmpty();
    } catch (err: any) {
      this.logger.warn(`InnovationRadar init warning: ${err?.message}`);
    }
  }

  private getIsoWeekLabel(date = new Date()): string {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  private async seedFrontierIdeasIfEmpty() {
    const countRes = await this.dataSource.query(`SELECT COUNT(*)::int AS cnt FROM innovation_radar_items`);
    if ((countRes?.[0]?.cnt ?? 0) > 0) return;

    const week = this.getIsoWeekLabel();
    for (const idea of CURATED_FRONTIER_IDEAS) {
      await this.dataSource.query(
        `
        INSERT INTO innovation_radar_items
          (title, category, source_name, source_url, summary, fleetos_impact, target_module, impact_score, status, edition_week, is_live_web)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'NEW', $9, FALSE)
        ON CONFLICT (LOWER(title)) DO NOTHING
        `,
        [
          idea.title,
          idea.category,
          idea.sourceName,
          idea.sourceUrl,
          idea.summary,
          idea.fleetosImpact,
          idea.targetModule,
          idea.impactScore,
          week,
        ],
      );
    }
    this.logger.log(`Seeded ${CURATED_FRONTIER_IDEAS.length} ESN Frontier Innovation Radar items.`);
  }

  /**
   * Weekly Monday 07:00 UTC (08:00 WAT) automatic live-web fleet innovation scan
   */
  @Cron('0 7 * * 1')
  async scheduledWeeklyScan() {
    this.logger.log('Running weekly FleetOS Innovation Radar live web scan...');
    await this.scanLiveTrends();
  }

  private stripHtml(raw: string): string {
    return (raw || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#8217;/g, "'")
      .replace(/&#8220;|&#8221;/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private parseRssItems(xml: string): Array<{ title: string; link: string; description: string }> {
    const items: Array<{ title: string; link: string; description: string }> = [];
    const itemRegex = /<item[\s>]([\s\S]*?)<\/item>/gi;
    let match: RegExpExecArray | null;
    while ((match = itemRegex.exec(xml)) !== null) {
      const block = match[1];
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(block);
      const linkMatch = /<link[^>]*>([\s\S]*?)<\/link>/i.exec(block);
      const descMatch = /<description[^>]*>([\s\S]*?)<\/description>/i.exec(block);
      const title = this.stripHtml(titleMatch?.[1] || '');
      const link = this.stripHtml(linkMatch?.[1] || '');
      const description = this.stripHtml(descMatch?.[1] || '').slice(0, 340);
      if (title && title.length > 12) {
        items.push({ title, link, description });
      }
      if (items.length >= 12) break;
    }
    return items;
  }

  private classifyTrend(title: string, desc: string, fallbackCategory: string): {
    category: string;
    targetModule: string;
    fleetosImpact: string;
    impactScore: number;
  } {
    const text = `${title} ${desc}`.toLowerCase();

    if (text.includes('theft') || text.includes('fraud') || text.includes('siphon') || text.includes('card')) {
      return {
        category: 'Fuel & Card Governance',
        targetModule: 'Fraud Center & Cards',
        fleetosImpact:
          'Directly applicable to ESN Fraud Center & Fuel Card reconciliation — evaluate whether this detection pattern or governance control can tighten unauthorized spend across Nigerian commercial fleets.',
        impactScore: 91,
      };
    }
    if (text.includes('battery') || text.includes('lfp') || text.includes('charger') || text.includes('charging') || text.includes('ev ') || text.includes('electric')) {
      return {
        category: 'EV & Battery Tech',
        targetModule: 'Energy & Transition (EV / OCPP)',
        fleetosImpact:
          'Relevant to FleetOS EV/CNG Readiness Audit, OCPP Depot Energy, and the 35–45°C Tropical EV Battery Study — benchmark how this affects TCO payback or depot charging economics in Nigeria.',
        impactScore: 87,
      };
    }
    if (text.includes('route') || text.includes('dispatch') || text.includes('logistics') || text.includes('optimize') || text.includes('ai')) {
      return {
        category: 'Operations Research & AI',
        targetModule: 'Trip Management (OR Engine)',
        fleetosImpact:
          'Opportunity to extend FleetOS Trip Management Operations Research (Assignment, Transport & Multi-Stop VRP) with smarter automated dispatch or predictive ETA/cost optimization.',
        impactScore: 89,
      };
    }
    if (text.includes('driver') || text.includes('safety') || text.includes('dashcam') || text.includes('crash') || text.includes('fatigue')) {
      return {
        category: 'Safety & Telematics',
        targetModule: 'Driver Intelligence & Simulator',
        fleetosImpact:
          'Can strengthen FleetOS Driver Intelligence scoring and the Simulator → FleetOS Bridge to cut harsh driving incidents, insurance claims, and wasted fuel.',
        impactScore: 88,
      };
    }
    if (text.includes('maintenance') || text.includes('predictive') || text.includes('diagnostic') || text.includes('downtime')) {
      return {
        category: 'Predictive Maintenance',
        targetModule: 'Maintenance & Vehicle Health',
        fleetosImpact:
          'Can feed into FleetOS Maintenance Guardrails and vehicle health scoring to catch failures before breakdowns stall client deliveries.',
        impactScore: 86,
      };
    }
    return {
      category: fallbackCategory,
      targetModule: 'ESN R&E Lab & FleetOS Core',
      fleetosImpact:
        'Emerging global mobility trend worth evaluating in ESN R&E Lab for potential adaptation to Nigerian enterprise fleets and FleetOS Lite.',
      impactScore: 82,
    };
  }

  async scanLiveTrends(): Promise<{ addedCount: number; scannedFeeds: number; errors: string[] }> {
    const week = this.getIsoWeekLabel();
    let addedCount = 0;
    let scannedFeeds = 0;
    const errors: string[] = [];

    for (const feed of RSS_FEEDS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6500);
        const res = await fetch(feed.url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'FleetOS-InnovationRadar/1.0 (+https://energysmartng.com)' },
        });
        clearTimeout(timer);

        if (!res.ok) {
          errors.push(`${feed.name}: HTTP ${res.status}`);
          continue;
        }
        const xml = await res.text();
        scannedFeeds++;
        const parsed = this.parseRssItems(xml);

        let insertedForFeed = 0;
        for (const entry of parsed) {
          const combined = `${entry.title} ${entry.description}`.toLowerCase();
          const isRelevant = FLEET_KEYWORDS.some((kw) => combined.includes(kw));
          if (!isRelevant) continue;

          const analysis = this.classifyTrend(entry.title, entry.description, feed.defaultCategory);
          const result = await this.dataSource.query(
            `
            INSERT INTO innovation_radar_items
              (title, category, source_name, source_url, summary, fleetos_impact, target_module, impact_score, status, edition_week, is_live_web)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'NEW', $9, TRUE)
            ON CONFLICT (LOWER(title)) DO NOTHING
            RETURNING id
            `,
            [
              entry.title.slice(0, 315),
              analysis.category,
              feed.name,
              entry.link || null,
              entry.description || entry.title,
              analysis.fleetosImpact,
              analysis.targetModule,
              analysis.impactScore,
              week,
            ],
          );
          if (result && result.length > 0) {
            addedCount++;
            insertedForFeed++;
          }
          if (insertedForFeed >= 3) break;
        }
      } catch (err: any) {
        errors.push(`${feed.name}: ${err?.name === 'AbortError' ? 'timeout' : err?.message || 'fetch failed'}`);
      }
    }

    return { addedCount, scannedFeeds, errors };
  }

  private mapRow(r: any): InnovationRadarItem {
    return {
      id: r.id,
      title: r.title,
      category: r.category,
      sourceName: r.source_name,
      sourceUrl: r.source_url,
      summary: r.summary,
      fleetosImpact: r.fleetos_impact,
      targetModule: r.target_module,
      impactScore: Number(r.impact_score || 85),
      status: (r.status || 'NEW') as InnovationStatus,
      editionWeek: r.edition_week,
      isLiveWeb: Boolean(r.is_live_web),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  async getRadarFeed(adminName = 'Uche') {
    await this.seedFrontierIdeasIfEmpty();
    const rows = await this.dataSource.query(`
      SELECT * FROM innovation_radar_items
      ORDER BY
        CASE status
          WHEN 'BUILD_NEXT' THEN 1
          WHEN 'NEW' THEN 2
          WHEN 'SAVED' THEN 3
          ELSE 4
        END,
        impact_score DESC,
        created_at DESC
      LIMIT 60
    `);

    const items = rows.map((r: any) => this.mapRow(r));
    const newItems = items.filter((i: InnovationRadarItem) => i.status === 'NEW');
    const buildNextItems = items.filter((i: InnovationRadarItem) => i.status === 'BUILD_NEXT');
    const savedItems = items.filter((i: InnovationRadarItem) => i.status === 'SAVED');
    const liveWebCount = items.filter((i: InnovationRadarItem) => i.isLiveWeb).length;

    const currentWeek = this.getIsoWeekLabel();

    return {
      greeting: 'Fleet Innovation & Breakthrough Drop-In',
      subtitle: 'Curated fleet management trends, breakthroughs & actionable ideas that can impact or upgrade FleetOS.',
      editionWeek: currentWeek,
      unreadCount: newItems.length,
      stats: {
        total: items.length,
        newCount: newItems.length,
        buildNextCount: buildNextItems.length,
        savedCount: savedItems.length,
        liveWebCount,
      },
      highlights: (newItems.length > 0 ? newItems : items).slice(0, 3),
      items,
    };
  }

  async updateItemStatus(id: string, status: InnovationStatus) {
    const allowed: InnovationStatus[] = ['NEW', 'SAVED', 'BUILD_NEXT', 'DISMISSED'];
    const safeStatus = allowed.includes(status) ? status : 'SAVED';
    const rows = await this.dataSource.query(
      `
      UPDATE innovation_radar_items
      SET status = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *
      `,
      [safeStatus, id],
    );
    return rows?.[0] ? this.mapRow(rows[0]) : null;
  }

  async addCustomIdea(payload: {
    title: string;
    category?: string;
    summary: string;
    fleetosImpact: string;
    targetModule?: string;
    sourceUrl?: string;
    impactScore?: number;
  }) {
    const week = this.getIsoWeekLabel();
    const rows = await this.dataSource.query(
      `
      INSERT INTO innovation_radar_items
        (title, category, source_name, source_url, summary, fleetos_impact, target_module, impact_score, status, edition_week, is_live_web)
      VALUES ($1, $2, 'ESN Executive Idea', $3, $4, $5, $6, $7, 'BUILD_NEXT', $8, FALSE)
      ON CONFLICT (LOWER(title)) DO UPDATE SET
        summary = EXCLUDED.summary,
        fleetos_impact = EXCLUDED.fleetos_impact,
        updated_at = NOW()
      RETURNING *
      `,
      [
        payload.title.trim().slice(0, 315),
        payload.category || 'Executive Idea',
        payload.sourceUrl || null,
        payload.summary.trim(),
        payload.fleetosImpact.trim(),
        payload.targetModule || 'FleetOS Core',
        Math.min(100, Math.max(50, Number(payload.impactScore) || 90)),
        week,
      ],
    );
    return this.mapRow(rows[0]);
  }

  async emailRadarBrief(toEmail: string, adminName = 'Admin') {
    const feed = await this.getRadarFeed(adminName);
    const topItems = feed.items.filter((i: InnovationRadarItem) => i.status !== 'DISMISSED').slice(0, 5);

    const itemsHtml = topItems
      .map(
        (item: InnovationRadarItem, idx: number) => `
        <div style="border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 14px; background: #ffffff;">
          <div style="font-size: 11px; font-weight: 700; color: #ea580c; text-transform: uppercase; letter-spacing: 0.05em;">
            #${idx + 1} · ${item.category} · Impact ${item.impactScore}/100 · ${item.targetModule}
          </div>
          <h3 style="margin: 6px 0 8px 0; font-size: 16px; color: #0f172a;">${item.title}</h3>
          <p style="margin: 0 0 8px 0; font-size: 13px; color: #475569; line-height: 1.5;">${item.summary}</p>
          <div style="background: #fff7ed; border: 1px solid #fed7aa; border-radius: 6px; padding: 10px 12px; font-size: 13px; color: #9a3412;">
            <strong>How this upgrades FleetOS:</strong> ${item.fleetosImpact}
          </div>
          ${item.sourceUrl ? `<div style="margin-top: 8px; font-size: 12px;"><a href="${item.sourceUrl}" style="color: #ea580c;">Read source (${item.sourceName}) →</a></div>` : ''}
        </div>
      `,
      )
      .join('');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 660px; margin: 0 auto; background: #f8fafc; padding: 24px;">
        <div style="background: #0f172a; color: #ffffff; padding: 24px; border-radius: 10px 10px 0 0;">
          <div style="font-size: 11px; font-weight: 700; color: #fb923c; text-transform: uppercase; letter-spacing: 0.08em;">
            ESN Research & Engineering · Innovation Radar (${feed.editionWeek})
          </div>
          <h1 style="margin: 8px 0 6px 0; font-size: 22px;">Fleet Innovation &amp; Breakthrough Drop-In</h1>
          <p style="margin: 0; font-size: 14px; color: #cbd5e1; line-height: 1.5;">
            Here are the latest fleet management trends, breakthroughs, and high-impact ideas to keep FleetOS ahead of the market.
          </p>
        </div>
        <div style="background: #f8fafc; padding: 20px 0;">
          ${itemsHtml}
        </div>
        <div style="text-align: center; padding: 12px 0; font-size: 12px; color: #64748b;">
          Open the <strong>ESN Admin Portal → ESN R&amp;E Lab → Innovation Radar</strong> to mark items as <em>Build Next</em> or scan live web trends.
        </div>
      </div>
    `;

    await this.emailService.sendMail(
      toEmail,
      `Fleet Innovation & Breakthrough Drop-In (${feed.editionWeek})`,
      html,
    );

    return { sent: true, to: toEmail, itemCount: topItems.length, editionWeek: feed.editionWeek };
  }
}
