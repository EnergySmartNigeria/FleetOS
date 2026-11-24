import React, { useState, useRef, useEffect } from 'react';
import { Info } from 'lucide-react';
import './InfoTooltip.css';

interface InfoTooltipProps {
  title: string;
  description: string;
  formula?: string;
  actionTip?: string;
  align?: 'left' | 'right' | 'center';
}

const InfoTooltip: React.FC<InfoTooltipProps> = ({
  title,
  description,
  formula,
  actionTip,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className="info-tip-wrap"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={`info-tip-trigger ${open ? 'active' : ''}`}
        aria-label={`About ${title}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
      >
        <Info size={13} />
      </button>

      {open && (
        <div className={`info-tip-card align-${align}`} role="tooltip">
          <div className="info-tip-title">{title}</div>
          <p className="info-tip-desc">{description}</p>
          {formula && (
            <div className="info-tip-formula">
              <span>How it&apos;s calculated</span>
              <code>{formula}</code>
            </div>
          )}
          {actionTip && (
            <div className="info-tip-action">
              <strong>Recommended action:</strong> {actionTip}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default InfoTooltip;
