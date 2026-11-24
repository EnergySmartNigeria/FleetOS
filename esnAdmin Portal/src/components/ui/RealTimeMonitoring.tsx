import React from 'react';
import { Activity, Clock, AlertTriangle, MapPin } from 'lucide-react';
import './RealTimeMonitoring.css';

interface MonitoringItem {
  id: string;
  title: string;
  count: number;
  color: 'green' | 'orange' | 'red' | 'blue';
}

interface Alert {
  id: string;
  type: 'High Usage Alert' | 'New Company Added' | 'System Update' | 'Top Locations Today';
  message: string;
  time: string;
  priority: 'high' | 'medium' | 'low';
}

interface LocationUsage {
  location: string;
  transactions: number;
}

const monitoringItems: MonitoringItem[] = [
  { id: '1', title: 'Active Cards', count: 2347, color: 'green' },
  { id: '2', title: 'Pending Approvals', count: 12, color: 'orange' },
  { id: '3', title: 'Failed Transactions', count: 5, color: 'red' },
];

const recentAlerts: Alert[] = [
  {
    id: '1',
    type: 'High Usage Alert',
    message: 'Card ID 2847 exceeded daily limit',
    time: '2 mins ago',
    priority: 'high'
  },
  {
    id: '2',
    type: 'New Company Added',
    message: 'Apex Energy Solutions onboarded',
    time: '15 mins ago',
    priority: 'medium'
  },
  {
    id: '3',
    type: 'System Update',
    message: 'System maintenance completed',
    time: '1 hour ago',
    priority: 'low'
  }
];

const topLocations: LocationUsage[] = [
  { location: 'Victoria Island', transactions: 1250 },
  { location: 'Ikeja', transactions: 980 },
  { location: 'Lekki', transactions: 750 },
  { location: 'Surulere', transactions: 610 }
];

const RealTimeMonitoring: React.FC = () => {
  return (
    <div className="real-time-monitoring">
      <div className="monitoring-header">
        <Activity size={20} />
        <h3>Real-time Monitoring</h3>
      </div>

      <div className="monitoring-section">
        {monitoringItems.map((item) => (
          <div key={item.id} className={`monitoring-item monitoring-item--${item.color}`}>
            <div className="monitoring-count">{item.count.toLocaleString()}</div>
            <div className="monitoring-title">{item.title}</div>
          </div>
        ))}
      </div>

      <div className="monitoring-section">
        <div className="section-header">
          <AlertTriangle size={16} />
          <h4>Recent Alerts</h4>
        </div>
        <div className="alerts-list">
          {recentAlerts.map((alert) => (
            <div key={alert.id} className={`alert-item alert-item--${alert.priority}`}>
              <div className="alert-content">
                <div className="alert-type">{alert.type}</div>
                <div className="alert-message">{alert.message}</div>
              </div>
              <div className="alert-time">
                <Clock size={12} />
                {alert.time}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="monitoring-section">
        <div className="section-header">
          <MapPin size={16} />
          <h4>Top Locations Today</h4>
        </div>
        <div className="locations-list">
          {topLocations.map((location) => (
            <div key={location.location} className="location-item">
              <div className="location-info">
                <div className="location-name">{location.location}</div>
                <div className="location-count">{location.transactions}</div>
              </div>
              <div className="location-bar">
                <div 
                  className="location-progress" 
                  style={{ 
                    width: `${(location.transactions / topLocations[0].transactions) * 100}%` 
                  }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="monitoring-section">
        <div className="quick-actions">
          <h4>Quick Actions</h4>
          <button className="quick-action-btn quick-action-btn--primary">
            Generate Monthly Report
          </button>
          <button className="quick-action-btn quick-action-btn--secondary">
            Export Transaction Data
          </button>
          <button className="quick-action-btn quick-action-btn--success">
            Add New Company
          </button>
        </div>
      </div>
    </div>
  );
};

export default RealTimeMonitoring;
