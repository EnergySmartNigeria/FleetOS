import React, { useEffect, useState } from 'react';
import { Sparkles, ArrowRight, X, ExternalLink } from 'lucide-react';
import { apiService } from '../../services/api';

interface InnovationDropInBannerProps {
  adminName?: string;
  onOpenRadar: () => void;
}

const DISMISS_KEY = 'esn_innovation_dropin_dismissed_week';

const InnovationDropInBanner: React.FC<InnovationDropInBannerProps> = ({
  adminName,
  onOpenRadar,
}) => {
  const [data, setData] = useState<any>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await apiService.getAdminInnovationRadar(adminName || 'Uche');
        if (!active || !res) return;
        const dismissedWeek = localStorage.getItem(DISMISS_KEY);
        if (dismissedWeek && dismissedWeek === res.editionWeek) {
          setDismissed(true);
          return;
        }
        setData(res);
      } catch {
        // non-blocking on overview
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [adminName]);

  if (dismissed || !data || !Array.isArray(data.highlights) || data.highlights.length === 0) {
    return null;
  }

  const handleDismiss = () => {
    if (data?.editionWeek) {
      localStorage.setItem(DISMISS_KEY, data.editionWeek);
    }
    setDismissed(true);
  };

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        border: '1px solid #334155',
        borderRadius: 12,
        padding: '16px 20px',
        marginBottom: 18,
        color: '#f8fafc',
        boxShadow: '0 4px 14px rgba(15, 23, 42, 0.14)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
          marginBottom: 12,
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              color: '#fb923c',
              marginBottom: 4,
            }}
          >
            <Sparkles size={13} /> ESN R&amp;E Intelligence · {data.editionWeek}
          </div>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#ffffff', lineHeight: 1.35 }}>
            Fleet Innovation &amp; Breakthrough Drop-In
          </div>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 2 }}>
            {data.subtitle || 'Curated fleet management trends, breakthroughs & actionable ideas that can impact or upgrade FleetOS.'}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            onClick={onOpenRadar}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 12px',
              borderRadius: 7,
              border: 'none',
              background: '#ea580c',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Open Innovation Radar <ArrowRight size={13} />
          </button>
          <button
            onClick={handleDismiss}
            title="Dismiss until next week's edition"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 30,
              height: 30,
              borderRadius: 7,
              border: '1px solid #334155',
              background: 'rgba(255,255,255,0.05)',
              color: '#94a3b8',
              cursor: 'pointer',
            }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 10,
        }}
      >
        {data.highlights.slice(0, 3).map((item: any) => (
          <div
            key={item.id}
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              borderRadius: 8,
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: '#fdba74', letterSpacing: '0.04em' }}>
                {item.category} · {item.targetModule}
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#34d399' }}>
                {item.impactScore}/100
              </span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#f8fafc', lineHeight: 1.35 }}>
              {item.title}
            </div>
            <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.45 }}>
              {item.fleetosImpact.length > 130 ? `${item.fleetosImpact.slice(0, 127)}...` : item.fleetosImpact}
            </div>
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11,
                  color: '#fb923c',
                  textDecoration: 'none',
                  fontWeight: 600,
                  marginTop: 2,
                }}
              >
                {item.sourceName} <ExternalLink size={11} />
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default InnovationDropInBanner;
