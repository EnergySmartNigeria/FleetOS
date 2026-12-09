import React from 'react';

interface StationBrandLogoProps {
  brand: string;
  logoUrl?: string | null | undefined;
  size?: 'sm' | 'md';
}

const StationBrandLogo: React.FC<StationBrandLogoProps> = ({ brand, logoUrl, size = 'md' }) => {
  const b = (brand || '').toLowerCase();
  const dim = size === 'sm' ? 'w-9 h-9 rounded-lg' : 'w-12 h-12 rounded-xl';

  if (logoUrl) {
    return (
      <div
        className={`${dim} bg-white border border-gray-200 shadow-sm flex items-center justify-center shrink-0 p-1 overflow-hidden`}
        title={brand}
      >
        <img src={logoUrl} alt={brand} className="w-full h-full object-contain" />
      </div>
    );
  }

  // TotalEnergies — iconic multi-color energy swirl T
  if (b.includes('total')) {
    return (
      <div className={`${dim} bg-white border border-gray-200 shadow-sm flex items-center justify-center shrink-0 p-1.5`} title="TotalEnergies">
        <svg viewBox="0 0 40 40" className="w-full h-full">
          <defs>
            <linearGradient id="teGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="35%" stopColor="#F97316" />
              <stop offset="65%" stopColor="#FACC15" />
              <stop offset="85%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <path
            d="M8 10 H28 C33 10 34 16 29 19 C24 22 18 22 18 28 C18 32 23 34 29 31"
            fill="none"
            stroke="url(#teGrad)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path d="M18 10 V32" fill="none" stroke="#EF4444" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  // NNPC Retail — iconic green & gold emblem
  if (b.includes('nnpc')) {
    return (
      <div className={`${dim} bg-[#008751] border border-[#006b40] shadow-sm flex flex-col items-center justify-center shrink-0 relative overflow-hidden`} title="NNPC Retail">
        <div className="w-full h-1.5 bg-[#FACC15] absolute top-0" />
        <span className="text-white font-black tracking-tighter leading-none" style={{ fontSize: size === 'sm' ? '9px' : '11px' }}>
          NNPC
        </span>
        <span className="text-[#FDE047] font-bold uppercase tracking-widest leading-none mt-0.5" style={{ fontSize: size === 'sm' ? '5.5px' : '6.5px' }}>
          RETAIL
        </span>
      </div>
    );
  }

  // Mobil (11Plc) — classic blue & red Mobil wordmark
  if (b.includes('mobil') || b.includes('11plc')) {
    return (
      <div className={`${dim} bg-white border border-blue-200 shadow-sm flex flex-col items-center justify-center shrink-0`} title="Mobil (11Plc)">
        <span className="font-black tracking-tight leading-none" style={{ fontSize: size === 'sm' ? '9.5px' : '11.5px', color: '#0033A0' }}>
          M<span style={{ color: '#E31837' }}>o</span>bil
        </span>
        <span className="text-[6px] font-bold text-gray-400 uppercase tracking-wider mt-0.5">11Plc</span>
      </div>
    );
  }

  // Conoil — signature yellow & navy diamond badge
  if (b.includes('conoil')) {
    return (
      <div className={`${dim} bg-[#FACC15] border border-yellow-400 shadow-sm flex items-center justify-center shrink-0`} title="Conoil">
        <div className="px-1 py-0.5 bg-[#1E3A8A] rounded text-white font-black tracking-tight leading-none" style={{ fontSize: size === 'sm' ? '7.5px' : '9px' }}>
          CONOIL
        </div>
      </div>
    );
  }

  // Ardova (AP) — green & orange AP mark
  if (b.includes('ardova') || b === 'ap' || b.includes('(ap)')) {
    return (
      <div className={`${dim} bg-gradient-to-br from-[#15803D] to-[#166534] border border-green-700 shadow-sm flex flex-col items-center justify-center shrink-0`} title="Ardova (AP)">
        <span className="text-white font-black leading-none tracking-tight" style={{ fontSize: size === 'sm' ? '12px' : '15px' }}>
          AP
        </span>
        <div className="w-6 h-1 bg-[#F97316] rounded-full mt-0.5" />
      </div>
    );
  }

  // MRS — navy & red shield
  if (b.includes('mrs')) {
    return (
      <div className={`${dim} bg-[#1E3A8A] border border-blue-900 shadow-sm flex flex-col items-center justify-center shrink-0`} title="MRS">
        <span className="text-white font-black tracking-wide leading-none" style={{ fontSize: size === 'sm' ? '10px' : '12.5px' }}>
          MRS
        </span>
        <div className="w-6 h-1 bg-[#EF4444] rounded-full mt-1" />
      </div>
    );
  }

  // Rainoil — sky blue & golden drop
  if (b.includes('rainoil')) {
    return (
      <div className={`${dim} bg-[#0284C7] border border-sky-700 shadow-sm flex flex-col items-center justify-center shrink-0`} title="Rainoil">
        <svg viewBox="0 0 24 24" className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} fill="#FACC15">
          <path d="M12 2.5C12 2.5 6 10 6 14.5a6 6 0 0012 0C18 10 12 2.5 12 2.5z" />
        </svg>
        <span className="text-white font-black uppercase tracking-tight leading-none mt-0.5" style={{ fontSize: size === 'sm' ? '6px' : '7.5px' }}>
          RAINOIL
        </span>
      </div>
    );
  }

  // Bovas — vibrant green & red accent
  if (b.includes('bovas')) {
    return (
      <div className={`${dim} bg-[#16A34A] border border-green-700 shadow-sm flex flex-col items-center justify-center shrink-0`} title="Bovas">
        <span className="text-white font-black tracking-tight leading-none" style={{ fontSize: size === 'sm' ? '8px' : '10px' }}>
          BOVAS
        </span>
        <div className="w-6 h-0.5 bg-[#FCA5A5] rounded-full mt-1" />
      </div>
    );
  }

  // Oando — vibrant orange & deep purple
  if (b.includes('oando')) {
    return (
      <div className={`${dim} bg-gradient-to-br from-[#EA580C] to-[#C2410C] border border-orange-700 shadow-sm flex items-center justify-center shrink-0`} title="Oando">
        <span className="text-white font-black tracking-tight leading-none" style={{ fontSize: size === 'sm' ? '8px' : '10px' }}>
          Oando
        </span>
      </div>
    );
  }

  // Enyo — yellow & slate
  if (b.includes('enyo')) {
    return (
      <div className={`${dim} bg-[#EAB308] border border-yellow-500 shadow-sm flex items-center justify-center shrink-0`} title="Enyo">
        <span className="text-slate-900 font-black tracking-tight leading-none" style={{ fontSize: size === 'sm' ? '9px' : '11px' }}>
          ENYO
        </span>
      </div>
    );
  }

  // NIPCO — emerald & blue
  if (b.includes('nipco')) {
    return (
      <div className={`${dim} bg-[#059669] border border-emerald-700 shadow-sm flex items-center justify-center shrink-0`} title="NIPCO">
        <span className="text-white font-black tracking-tight leading-none" style={{ fontSize: size === 'sm' ? '8px' : '10px' }}>
          NIPCO
        </span>
      </div>
    );
  }

  // Nepal Energies — deep navy & orange
  if (b.includes('nepal')) {
    return (
      <div className={`${dim} bg-[#0F172A] border border-slate-700 shadow-sm flex flex-col items-center justify-center shrink-0`} title="Nepal Energies">
        <span className="text-white font-black tracking-tight leading-none" style={{ fontSize: size === 'sm' ? '7.5px' : '9.5px' }}>
          NEPAL
        </span>
        <div className="w-6 h-0.5 bg-[#F97316] rounded-full mt-1" />
      </div>
    );
  }

  // Default / Independent Station — clean fuel pump icon
  const initials = (brand || 'FS')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={`${dim} bg-slate-100 border border-slate-200 shadow-sm flex items-center justify-center shrink-0 text-slate-700 font-bold tracking-tight`} title={brand || 'Filling Station'}>
      <span style={{ fontSize: size === 'sm' ? '11px' : '13px' }}>{initials || 'FS'}</span>
    </div>
  );
};

export default StationBrandLogo;
