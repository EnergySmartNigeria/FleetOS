import React from 'react';

interface FuelClusterGaugeProps {
  percentage: number;
  litres: number;
  capacity?: number;
}

const FuelClusterGauge: React.FC<FuelClusterGaugeProps> = ({
  percentage,
  litres,
  capacity = 70,
}) => {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
  const isLow = clamped < 20;
  const isMedium = clamped >= 20 && clamped < 50;

  // Sweep from -90 deg (Empty / left) to +90 deg (Full / right)
  const needleAngle = -90 + (clamped / 100) * 180;

  // Semi-circle arc geometry: center (140, 128), radius 92
  const cx = 140;
  const cy = 128;
  const r = 92;
  const arcLength = Math.PI * r;
  const filledLength = (clamped / 100) * arcLength;
  const reserveLength = 0.2 * arcLength;

  const activeStroke = isLow ? '#EF4444' : isMedium ? '#F59E0B' : '#22C55E';

  // Generate major (0, 25, 50, 75, 100) and minor (12.5, 37.5, 62.5, 87.5) tick marks
  const ticks = [0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100].map((val) => {
    const rad = Math.PI - (val / 100) * Math.PI; // PI (left) -> 0 (right)
    const isMajor = val % 25 === 0;
    const outerR = r + 3;
    const innerR = isMajor ? r - 14 : r - 8;
    const x1 = cx + outerR * Math.cos(rad);
    const y1 = cy - outerR * Math.sin(rad);
    const x2 = cx + innerR * Math.cos(rad);
    const y2 = cy - innerR * Math.sin(rad);
    return { val, isMajor, x1, y1, x2, y2 };
  });

  return (
    <div className="flex flex-col items-center">
      {/* Automotive Instrument Cluster Bezel */}
      <div className="w-full max-w-[300px] rounded-2xl bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-slate-700/80 shadow-inner px-4 pt-3 pb-2.5">
        <svg viewBox="0 0 280 154" className="w-full h-auto block">
          {/* Background track arc */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="#1E293B"
            strokeWidth="12"
            strokeLinecap="round"
          />

          {/* Red low-fuel reserve zone (0% - 20%) */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke="#7F1D1D"
            strokeWidth="12"
            strokeDasharray={`${reserveLength} ${arcLength}`}
            strokeLinecap="butt"
          />

          {/* Active fuel level arc */}
          {clamped > 0 && (
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
              fill="none"
              stroke={activeStroke}
              strokeWidth="12"
              strokeDasharray={`${filledLength} ${arcLength}`}
              strokeLinecap="round"
              style={{ transition: 'stroke-dasharray 0.7s ease' }}
            />
          )}

          {/* Tick marks */}
          {ticks.map((t) => (
            <line
              key={t.val}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.val <= 20 ? '#F87171' : t.isMajor ? '#F1F5F9' : '#64748B'}
              strokeWidth={t.isMajor ? 2.5 : 1.5}
              strokeLinecap="round"
            />
          ))}

          {/* Cluster Labels: E, 1/4, 1/2, 3/4, F */}
          <text x="26" y="135" fill="#F87171" fontSize="15" fontWeight="800" fontFamily="sans-serif">
            E
          </text>
          <text x="64" y="69" fill="#94A3B8" fontSize="10" fontWeight="700" fontFamily="sans-serif">
            ¼
          </text>
          <text x="134" y="25" fill="#CBD5E1" fontSize="11" fontWeight="700" fontFamily="sans-serif">
            ½
          </text>
          <text x="203" y="69" fill="#94A3B8" fontSize="10" fontWeight="700" fontFamily="sans-serif">
            ¾
          </text>
          <text x="242" y="135" fill="#4ADE80" fontSize="15" fontWeight="800" fontFamily="sans-serif">
            F
          </text>

          {/* Fuel Pump Icon (glows red when low) */}
          <g transform="translate(128, 66)">
            <rect
              x="2"
              y="3"
              width="14"
              height="18"
              rx="2.5"
              fill={isLow ? '#EF4444' : '#E2E8F0'}
            />
            <rect x="4.5" y="6" width="9" height="5.5" rx="1" fill="#0F172A" />
            <path
              d="M16 8 L20 11 L20 18 C20 19.5 22.5 19.5 22.5 18 L22.5 9 L19.5 5.5"
              fill="none"
              stroke={isLow ? '#EF4444' : '#E2E8F0'}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Pivoting Cluster Needle */}
          <g
            style={{
              transformOrigin: `${cx}px ${cy}px`,
              transform: `rotate(${needleAngle}deg)`,
              transition: 'transform 0.75s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <polygon
              points={`${cx - 3.5},${cy + 4} ${cx + 3.5},${cy + 4} ${cx},${cy - 76}`}
              fill={isLow ? '#EF4444' : '#F97316'}
            />
          </g>

          {/* Center Pivot Cap */}
          <circle cx={cx} cy={cy} r="10" fill="#334155" stroke="#CBD5E1" strokeWidth="2" />
          <circle cx={cx} cy={cy} r="3.5" fill="#0F172A" />
        </svg>

        {/* Digital Cluster Sub-bar */}
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 border-t border-slate-800 pt-2 mt-1">
          <span className={isLow ? 'text-red-400' : 'text-slate-200'}>
            {litres.toFixed(1)} L remaining
          </span>
          <span>{capacity} L tank</span>
        </div>
      </div>
    </div>
  );
};

export default FuelClusterGauge;
