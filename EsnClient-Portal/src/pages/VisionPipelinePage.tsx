import React from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import MultimodalVisionPanel from '@/components/MultimodalVisionPanel';

const VisionPipelinePage: React.FC = () => {
  return (
    <DashboardLayout>
      <PageHeader />
      <main className="flex-1 overflow-y-auto p-6">
        <div className="max-w-7xl mx-auto">
          <MultimodalVisionPanel />
        </div>
      </main>
    </DashboardLayout>
  );
};

export default VisionPipelinePage;
