import React from 'react';
import { Info } from 'lucide-react';
import './DemoBanner.css';

const DemoBanner: React.FC = () => {
  const isDemoMode = localStorage.getItem('demoMode') === 'true';

  if (!isDemoMode) {
    return null;
  }

  return (
    <div className="demo-banner">
      <div className="demo-banner-content">
        <Info size={16} />
        <span>
          <strong>Demo Mode:</strong> You're viewing a demonstration of the ESN Admin Portal with sample data.
        </span>
      </div>
    </div>
  );
};

export default DemoBanner;
