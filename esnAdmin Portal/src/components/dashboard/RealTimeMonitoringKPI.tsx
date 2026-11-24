import React from 'react';
import type { AnalyticsKPIs } from '../../services/api';

interface RealTimeMonitoringKPIProps {
    data?: AnalyticsKPIs;
    isLoading?: boolean;
}

const RealTimeMonitoringKPI: React.FC<RealTimeMonitoringKPIProps> = ({ data, isLoading }) => {
    if (isLoading && !data) {
        return (
            <div className="kpi-monitoring-widget">
                <h3 className="widget-title">Key Performance Indicators</h3>
                <div className="kpi-list">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="kpi-row skeleton-row">
                            <div className="skeleton-info" />
                            <div className="skeleton-bar" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    const kpiItems = [
        { label: 'Registered Companies', value: data?.companiesStatistics?.toString() || '0', percentage: Math.min((data?.companiesStatistics || 0) * 2, 100), color: '#f59e0b' },
        { label: 'User Issuance Records', value: data?.userIssuanceRecords?.toString() || '0', percentage: Math.min((data?.userIssuanceRecords || 0) * 5, 100), color: '#10b981' },
        { label: 'Flagged Transactions', value: data?.flaggedTransactions?.toString() || '0', percentage: Math.min((data?.flaggedTransactions || 0) * 10, 100), color: '#ef4444' },
        { label: 'Card Requests', value: data?.cardRequests?.toString() || '0', percentage: Math.min((data?.cardRequests || 0) * 8, 100), color: '#3b82f6' },
    ];

    return (
        <div className="kpi-monitoring-widget">
            <h3 className="widget-title">Key Performance Indicators</h3>
            <div className="kpi-list">
                {kpiItems.map((kpi) => (
                    <div key={kpi.label} className="kpi-row">
                        <div className="kpi-info">
                            <span className="kpi-label">{kpi.label}</span>
                            <span className="kpi-value">{kpi.value}</span>
                        </div>
                        <div className="kpi-bar-container">
                            <div
                                className="kpi-bar-fill"
                                style={{ width: `${kpi.percentage}%`, backgroundColor: kpi.color }}
                            />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default RealTimeMonitoringKPI;
