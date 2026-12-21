import React, { useEffect } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import CngRoiCalculatorCard from '@/components/tools/CngRoiCalculatorCard';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFuelForecasts, generateFuelForecastsThunk } from '@/store/slices/fuelForecastSlice';

const FuelForecastPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { data, isLoading } = useAppSelector((state) => state.fuelForecast);
  const [activeTab, setActiveTab] = React.useState<string>('ml-predictions');

  // Scenario Planning States
  const [fleetSize, setFleetSize] = React.useState<number>(0);
  const [fuelPrice, setFuelPrice] = React.useState<number>(0);
  const [forecastPeriod, setForecastPeriod] = React.useState<number>(0);
  const [plannedActions, setPlannedActions] = React.useState<Record<string, boolean>>({});
  const [expandedDetails, setExpandedDetails] = React.useState<Record<string, boolean>>({});

  const togglePlanned = (key: string) => {
    setPlannedActions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleDetails = (key: string) => {
    setExpandedDetails((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    dispatch(fetchFuelForecasts());
  }, [dispatch]);

  // Sync state with data when it loads
  useEffect(() => {
    if (data?.fleetStats) {
      setFleetSize(data.fleetStats.fleetSize);
      setFuelPrice(data.fleetStats.avgFuelPrice);
      setForecastPeriod(data.fleetStats.forecastPeriod);
    }
  }, [data]);

  if (isLoading && !data) {
    return (
      <DashboardLayout>
        <PageHeader />
        <main className='flex-1 py-6 px-10 bg-gray-50 flex items-center justify-center'>
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500"></div>
        </main>
      </DashboardLayout>
    );
  }

  const forecastData = {
    monthlyForecast: [],
    performance: { accuracy: 0, precision: 0, recall: 0, trainingPoints: 0, lastUpdate: '' },
    vehiclePredictions: [],
    scenarios: [],
    costOptimizations: [],
    weeklyPattern: [],
    insights: [],
    budgetRecommendations: [],
    averageConsumption: 0,
    predictedNextRefill: '',
    fleetStats: { fleetSize: 18, avgFuelPrice: 300, forecastPeriod: 6 },
    ...data
  };

  const handleExportReport = () => {
    const lines: string[] = [
      'ESN FLEETOS - FUEL FORECAST & PREDICTIVE INSIGHTS',
      `Exported At,${new Date().toLocaleString()}`,
      `Model Accuracy,${forecastData.performance.accuracy}%`,
      `Avg Monthly Consumption,${forecastData.averageConsumption} L`,
      '',
      'MONTHLY FORECAST',
      'Month,Type,Consumption (L),Efficiency (L/100km)',
      ...forecastData.monthlyForecast.map(
        (m) => `"${m.label}","${m.type}",${m.value},${m.efficiencyTrend ?? 'N/A'}`
      ),
      '',
      'VEHICLE PREDICTIONS (30D)',
      'Plate,Current (L),Predicted (L),Risk Level,Trend',
      ...forecastData.vehiclePredictions.map(
        (v) => `"${v.vehiclePlate}",${v.currentConsumption},${v.predictedConsumption},"${v.riskLevel}","${v.trend}"`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fuel-forecast-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };


  return (
    <DashboardLayout>
      <PageHeader />

      {/* Main Content */}
      <main className='flex-1 overflow-auto py-6 px-10 bg-gray-50'>
        <div className='space-y-6'>
          {/* Page Header */}
          <div className='flex items-center justify-between'>
            <div>
              <h2 className='text-2xl font-semibold text-gray-900'>Fuel Forecast & Predictive Insights</h2>
              <p className='text-sm text-gray-500 mt-1'>ML-powered predictions for optimal fuel management and cost optimization</p>
            </div>
            <div className='flex items-center space-x-3'>
              <button
                onClick={handleExportReport}
                className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center space-x-2'
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0L8 8m4-4v12" />
                </svg>
                <span>Export Report</span>
              </button>
              <button
                onClick={() => dispatch(fetchFuelForecasts())}
                className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center space-x-2'
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>Update Model</span>
              </button>
              <button
                onClick={() => dispatch(generateFuelForecastsThunk())}
                disabled={isLoading}
                className={`px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-bold hover:bg-orange-600 transition-colors shadow-sm flex items-center space-x-2 ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {isLoading ? (
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                )}
                <span>{isLoading ? 'Generating...' : 'Generate Forecast'}</span>
              </button>
            </div>
          </div>

          {/* Alert Banner */}
          <div className='bg-green-50 border border-green-200 rounded-lg p-4'>
            <div className='flex items-start space-x-3'>
              <svg className="w-5 h-5 text-green-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className='text-sm font-semibold text-green-900'>ML Model performing at {forecastData.performance.accuracy}% accuracy</p>
                <p className='text-sm text-green-700 mt-1'>Last updated: {new Date(forecastData.performance.lastUpdate).toLocaleString()} with {forecastData.performance.trainingPoints.toLocaleString()} data points.</p>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className='grid grid-cols-1 md:grid-cols-5 gap-4'>
            {/* Prediction Accuracy */}
            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center justify-between mb-2'>
                <p className='text-xs text-gray-500'>Prediction Accuracy</p>
                <div className='w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center'>
                  <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <p className='text-2xl font-bold text-gray-900'>{forecastData.performance.accuracy}%</p>
              <p className='text-xs text-green-600 mt-2'>↗ Stable precision</p>
            </div>

            {/* Avg Consumption */}
            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center justify-between mb-2'>
                <p className='text-xs text-gray-500'>Avg Consumption</p>
                <div className='w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center'>
                  <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                </div>
              </div>
              <p className='text-2xl font-bold text-gray-900'>{forecastData.averageConsumption}L</p>
              <p className='text-xs text-blue-600 mt-2'>Historical average</p>
            </div>

            {/* Next Refill Prediction */}
            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center justify-between mb-2'>
                <p className='text-xs text-gray-500'>Next Refill</p>
                <div className='w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center'>
                  <svg className="w-4 h-4 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
              </div>
              <p className='text-lg font-bold text-gray-900'>
                {forecastData.predictedNextRefill ? new Date(forecastData.predictedNextRefill).toLocaleDateString() : 'N/A'}
              </p>
              <p className='text-xs text-purple-600 mt-2'>Predicted date</p>
            </div>

            {/* Training Points */}
            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center justify-between mb-2'>
                <p className='text-xs text-gray-500'>Training Points</p>
                <div className='w-8 h-8 bg-yellow-100 rounded-lg flex items-center justify-center'>
                  <svg className="w-4 h-4 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
                  </svg>
                </div>
              </div>
              <p className='text-2xl font-bold text-gray-900'>{forecastData.performance.trainingPoints.toLocaleString()}</p>
              <p className='text-xs text-yellow-600 mt-2'>Dataset size</p>
            </div>

            {/* Precision */}
            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center justify-between mb-2'>
                <p className='text-xs text-gray-500'>Model Precision</p>
                <div className='w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center'>
                  <svg className="w-4 h-4 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
              </div>
              <p className='text-2xl font-bold text-gray-900'>{forecastData.performance.precision}%</p>
              <p className='text-xs text-indigo-600 mt-2'>Target score</p>
            </div>
          </div>

          {/* Tabs */}
          <div className='bg-white rounded-lg shadow-sm border border-gray-200'>
            <div className='border-b border-gray-200'>
              <div className='flex space-x-8 px-6'>
                <button
                  onClick={() => setActiveTab('ml-predictions')}
                  className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'ml-predictions'
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                  ML Predictions
                </button>
                <button
                  onClick={() => setActiveTab('trend-analysis')}
                  className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'trend-analysis'
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Trend Analysis
                </button>
                <button
                  onClick={() => setActiveTab('scenario-planning')}
                  className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'scenario-planning'
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Scenario Planning
                </button>
                <button
                  onClick={() => setActiveTab('budget-recommendations')}
                  className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'budget-recommendations'
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Budget Recommendations
                </button>
                <button
                  onClick={() => setActiveTab('cost-savings')}
                  className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'cost-savings'
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Cost Savings
                </button>
              </div>
            </div>

            {/* Tab Content */}
            <div className='p-6'>
              {activeTab === 'ml-predictions' && (
                <div className='space-y-6'>
                  <div className='flex items-center justify-between mb-6'>
                    <h3 className='text-lg font-semibold text-gray-900'>{forecastData.fleetStats.forecastPeriod}-Month Fuel Consumption Forecast</h3>
                    <div className='flex items-center space-x-4 text-xs'>
                      <div className='flex items-center space-x-2'>
                        <div className='w-3 h-3 bg-orange-500 rounded-full'></div>
                        <span className='text-gray-600'>Predicted (±10% Confidence Band)</span>
                      </div>
                      <div className='flex items-center space-x-2'>
                        <div className='w-3 h-3 bg-blue-500 rounded-full'></div>
                        <span className='text-gray-600'>Historical</span>
                      </div>
                    </div>
                  </div>

                  {/* Chart */}
                  <div className='bg-white rounded-lg border border-gray-200 p-6'>
                    {forecastData.monthlyForecast?.length > 0 ? (
                      <div className='h-80 w-full'>
                        <ResponsiveContainer width='100%' height='100%'>
                          <ComposedChart
                            data={forecastData.monthlyForecast.map((item, idx, arr) => {
                              const isLastHist = item.type === 'historical' && arr[idx + 1]?.type === 'predicted';
                              const showPred = item.type === 'predicted' || isLastHist;
                              const bandSpread = item.type === 'predicted' ? item.value * 0.1 : 0;
                              return {
                                label: item.label,
                                historical: item.type === 'historical' ? item.value : null,
                                predicted: showPred ? item.value : null,
                                confidenceRange: showPred
                                  ? [
                                      Math.round(Math.max(0, item.value - bandSpread)),
                                      Math.round(item.value + bandSpread),
                                    ]
                                  : null,
                              };
                            })}
                            margin={{ top: 10, right: 20, left: 10, bottom: 10 }}
                          >
                            <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#f1f5f9' />
                            <XAxis dataKey='label' axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} />
                            <YAxis
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 11, fill: '#6b7280' }}
                              tickFormatter={(v: number) => `${v.toLocaleString()} L`}
                              width={68}
                            />
                            <Tooltip
                              contentStyle={{ borderRadius: '0.5rem', borderColor: '#e5e7eb', fontSize: '12px' }}
                              formatter={(val: any, name: any) => {
                                if (Array.isArray(val)) {
                                  return [`${Number(val[0]).toLocaleString()} – ${Number(val[1]).toLocaleString()} L`, '±10% Confidence Band'];
                                }
                                return [`${Number(val).toLocaleString()} L`, String(name)];
                              }}
                            />
                            <Legend verticalAlign='bottom' height={28} />
                            <Area
                              type='monotone'
                              dataKey='confidenceRange'
                              name='±10% Confidence Band'
                              fill='#fed7aa'
                              fillOpacity={0.45}
                              stroke='none'
                              connectNulls={false}
                            />
                            <Line
                              type='monotone'
                              dataKey='historical'
                              name='Historical'
                              stroke='#3b82f6'
                              strokeWidth={2.5}
                              dot={{ r: 4, fill: '#3b82f6' }}
                              connectNulls={false}
                            />
                            <Line
                              type='monotone'
                              dataKey='predicted'
                              name='Predicted'
                              stroke='#f97316'
                              strokeWidth={2.5}
                              strokeDasharray='5 5'
                              dot={{ r: 4, fill: '#f97316' }}
                              connectNulls={false}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-64 flex items-center justify-center text-gray-500">No forecast data available</div>
                    )}
                  </div>

                  {/* ML Predictions Bottom Section */}
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-6'>
                    {/* Model Performance */}
                    <div className='bg-white rounded-lg shadow-sm border border-gray-200 p-6'>
                      <h3 className='text-lg font-semibold text-gray-900 mb-4'>Model Performance</h3>
                      <div className='space-y-4'>
                        {[
                          { label: 'Accuracy', value: forecastData.performance.accuracy, color: 'bg-green-600' },
                          { label: 'Precision', value: forecastData.performance.precision, color: 'bg-blue-600' },
                          { label: 'Recall', value: forecastData.performance.recall, color: 'bg-purple-600' },
                        ].map((metric) => (
                          <div key={metric.label}>
                            <div className='flex items-center justify-between mb-2'>
                              <span className='text-sm text-gray-600'>{metric.label}</span>
                              <span className='text-sm font-semibold text-gray-900'>{metric.value}%</span>
                            </div>
                            <div className='w-full bg-gray-200 rounded-full h-2'>
                              <div className={`${metric.color} h-2 rounded-full`} style={{ width: `${metric.value}%` }}></div>
                            </div>
                          </div>
                        ))}
                        <div className='pt-4 border-t border-gray-200'>
                          <div className='flex items-center justify-between'>
                            <span className='text-sm text-gray-600'>Training Data Points</span>
                            <span className='text-sm font-semibold text-gray-900'>{forecastData.performance.trainingPoints.toLocaleString()}</span>
                          </div>
                          <div className='flex items-center justify-between mt-2'>
                            <span className='text-sm text-gray-600'>Last Model Update</span>
                            <span className='text-sm font-semibold text-gray-900'>
                              {new Date(forecastData.performance.lastUpdate).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Vehicle-Level Predictions */}
                    <div className='bg-white rounded-lg shadow-sm border border-gray-200 p-6'>
                      <h3 className='text-lg font-semibold text-gray-900 mb-4'>Vehicle-Level Predictions</h3>
                      <div className='space-y-3'>
                        {forecastData.vehiclePredictions?.map((vehicle, idx) => (
                          <div key={idx} className={`flex items-center justify-between p-3 ${vehicle.riskLevel === 'High' ? 'bg-red-50 border border-red-200' : 'bg-gray-50'} rounded-lg`}>
                            <div className='flex items-center space-x-3'>
                              <div className={`w-2 h-2 ${vehicle.riskLevel === 'High' ? 'bg-red-500' : vehicle.riskLevel === 'Near' ? 'bg-blue-500' : 'bg-green-500'} rounded-full`}></div>
                              <div>
                                <p className='text-sm font-semibold text-gray-900'>{vehicle.vehiclePlate}</p>
                                <p className='text-xs text-gray-500'>
                                  Current: {vehicle.currentConsumption}L • Predicted: {vehicle.predictedConsumption}L
                                </p>
                              </div>
                            </div>
                            <span className={`text-xs font-semibold ${vehicle.riskLevel === 'High' ? 'px-2 py-1 bg-red-500 text-white rounded-full' : vehicle.riskLevel === 'Near' ? 'text-blue-600' : 'text-green-600'}`}>
                              {vehicle.trend} {vehicle.riskLevel} rate
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'trend-analysis' && (
                <div className='space-y-6'>
                  {/* Seasonal Consumption Patterns */}
                  <div>
                    <h3 className='text-lg font-semibold text-gray-900 mb-4'>Seasonal Consumption Patterns</h3>
                    <div className='bg-white rounded-lg border border-gray-200 p-6 shadow-sm'>
                      {forecastData.monthlyForecast?.length > 0 ? (
                        <div className='h-80 w-full'>
                          <ResponsiveContainer width='100%' height='100%'>
                            <ComposedChart data={forecastData.monthlyForecast} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                              <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#f1f5f9' />
                              <XAxis dataKey='label' axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} />
                              <YAxis
                                yAxisId='liters'
                                axisLine={false}
                                tickLine={false}
                                tick={{ fontSize: 11, fill: '#6b7280' }}
                                tickFormatter={(v: number) => `${v.toLocaleString()} L`}
                                width={68}
                              />
                              <YAxis
                                yAxisId='eff'
                                orientation='right'
                                axisLine={false}
                                tickLine={false}
                                tick={{ fontSize: 11, fill: '#10b981' }}
                                tickFormatter={(v: number) => `${v} L/100km`}
                                width={76}
                              />
                              <Tooltip
                                contentStyle={{ borderRadius: '0.5rem', borderColor: '#e5e7eb', fontSize: '12px' }}
                                formatter={(val: any, name: any) => [
                                  String(name).includes('Efficiency') ? `${val} L/100km` : `${Number(val).toLocaleString()} L`,
                                  String(name),
                                ]}
                              />
                              <Legend verticalAlign='bottom' height={28} />
                              <Bar yAxisId='liters' dataKey='value' name='Monthly Consumption' fill='#fb923c' radius={[4, 4, 0, 0]} />
                              <Line
                                yAxisId='eff'
                                type='monotone'
                                dataKey='efficiencyTrend'
                                name='Efficiency Trend'
                                stroke='#10b981'
                                strokeWidth={2.5}
                                dot={{ r: 4, fill: '#10b981' }}
                                connectNulls={false}
                              />
                            </ComposedChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-64 flex items-center justify-center text-gray-500">No pattern data available</div>
                      )}
                    </div>
                  </div>

                  {/* Weekly Pattern and Insights */}
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-6'>
                    {/* Weekly Consumption Pattern */}
                    <div className='bg-white rounded-lg border border-gray-200 p-6 shadow-sm'>
                      <h3 className='text-lg font-semibold text-gray-900 mb-4'>Weekly Consumption Pattern</h3>
                      {forecastData.weeklyPattern?.length > 0 ? (
                        <div className='h-64 w-full'>
                          <ResponsiveContainer width='100%' height='100%'>
                            <BarChart data={forecastData.weeklyPattern} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                              <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#f1f5f9' />
                              <XAxis dataKey='day' axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} />
                              <YAxis
                                axisLine={false}
                                tickLine={false}
                                tick={{ fontSize: 11, fill: '#6b7280' }}
                                tickFormatter={(v: number) => `${v} L`}
                                width={52}
                              />
                              <Tooltip
                                contentStyle={{ borderRadius: '0.5rem', borderColor: '#e5e7eb', fontSize: '12px' }}
                                formatter={(val: any) => [`${Number(val).toLocaleString()} L`, 'Avg Consumption']}
                              />
                              <Bar dataKey='consumption' name='Avg Consumption' fill='#fb923c' radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="h-64 flex items-center justify-center text-gray-500">No weekly pattern data</div>
                      )}
                    </div>

                    {/* Pattern Insights */}
                    <div className='bg-white rounded-lg border border-gray-200 p-6'>
                      <h3 className='text-lg font-semibold text-gray-900 mb-4'>Pattern Insights</h3>
                      <div className='space-y-3'>
                        {forecastData.insights?.map((insight, idx) => (
                          <div key={idx} className={`${insight.type === 'peak' ? 'bg-blue-50 border-blue-200' : insight.type === 'efficiency' ? 'bg-green-50 border-green-200' : insight.type === 'info' ? 'bg-indigo-50 border-indigo-200' : 'bg-orange-50 border-orange-200'} border rounded-lg p-4`}>
                            <div className='flex items-start space-x-3'>
                              <div className={`w-8 h-8 ${insight.type === 'peak' ? 'bg-blue-100' : insight.type === 'efficiency' ? 'bg-green-100' : insight.type === 'info' ? 'bg-indigo-100' : 'bg-orange-100'} rounded-lg flex items-center justify-center flex-shrink-0`}>
                                <svg className={`w-4 h-4 ${insight.type === 'peak' ? 'text-blue-600' : insight.type === 'efficiency' ? 'text-green-600' : insight.type === 'info' ? 'text-indigo-600' : 'text-orange-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  {insight.type === 'peak' && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />}
                                  {insight.type === 'efficiency' && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />}
                                  {insight.type === 'seasonal' && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />}
                                  {insight.type === 'info' && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />}
                                </svg>
                              </div>
                              <div>
                                <p className={`text-sm font-semibold ${insight.type === 'peak' ? 'text-blue-900' : insight.type === 'efficiency' ? 'text-green-900' : insight.type === 'info' ? 'text-indigo-900' : 'text-orange-900'}`}>{insight.title}</p>
                                <p className={`text-xs ${insight.type === 'peak' ? 'text-blue-700' : insight.type === 'efficiency' ? 'text-green-700' : insight.type === 'info' ? 'text-indigo-700' : 'text-orange-700'} mt-1`}>{insight.message}</p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Scenario Planning Tab */}
              {activeTab === 'scenario-planning' && (
                <div className='space-y-6'>
                  {/* Scenario Planning Controls */}
                  <div>
                    <h3 className='text-lg font-semibold text-gray-900 mb-4'>Scenario Planning Controls</h3>
                    <div className='bg-white rounded-lg border border-gray-200 p-6'>
                      <div className='grid grid-cols-1 md:grid-cols-3 gap-8'>
                        {/* Fleet Size Slider */}
                        <div>
                          <label className='text-sm font-medium text-gray-700 mb-2 block'>Fleet Size: {fleetSize} vehicles</label>
                          <input
                            type="range"
                            min="10"
                            max="50"
                            value={fleetSize}
                            onChange={(e) => setFleetSize(parseInt(e.target.value))}
                            className='w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-500'
                          />
                        </div>

                        {/* Fuel Price Slider */}
                        <div>
                          <label className='text-sm font-medium text-gray-700 mb-2 block'>Fuel Price: ₦{fuelPrice}/L</label>
                          <input
                            type="range"
                            min="100"
                            max="1000"
                            value={fuelPrice}
                            onChange={(e) => setFuelPrice(parseInt(e.target.value))}
                            className='w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-500'
                          />
                        </div>

                        {/* Forecast Period Slider */}
                        <div>
                          <label className='text-sm font-medium text-gray-700 mb-2 block'>Forecast Period: {forecastPeriod} months</label>
                          <input
                            type="range"
                            min="1"
                            max="24"
                            value={forecastPeriod}
                            onChange={(e) => setForecastPeriod(parseInt(e.target.value))}
                            className='w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-500'
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Scenario Analysis */}
                  <div>
                    <h3 className='text-lg font-semibold text-gray-900 mb-4'>Scenario Analysis</h3>
                    <div className='grid grid-cols-1 md:grid-cols-4 gap-4'>
                      {forecastData.scenarios?.map((scenario, idx) => (
                        <div key={idx} className={`bg-white border-2 ${idx === 0 ? 'border-orange-500' : 'border-gray-200'} rounded-lg p-5 hover:border-orange-300 transition-colors`}>
                          <div className='flex items-center justify-between mb-3'>
                            <h4 className='text-sm font-semibold text-gray-900'>{scenario.name}</h4>
                            <span className={`px-2 py-1 ${scenario.impact === 'high' ? 'bg-red-500 text-white' : scenario.impact === 'medium' ? 'bg-gray-100 text-gray-700' : 'bg-orange-100 text-orange-800'} text-xs font-semibold rounded`}>
                              {scenario.impact}
                            </span>
                          </div>
                          <p className='text-xs text-gray-600 mb-4'>Forecasted impact for this scenario.</p>
                          <div className='space-y-2'>
                            <div className='flex justify-between text-xs'>
                              <span className='text-gray-600'>Fuel Need:</span>
                              <span className='font-semibold text-gray-900'>{scenario.fuelNeed.toLocaleString()}L</span>
                            </div>
                            <div className='flex justify-between text-xs'>
                              <span className='text-gray-600'>Cost:</span>
                              <span className='font-semibold text-gray-900'>₦{scenario.cost.toLocaleString()}</span>
                            </div>
                            <div className='flex justify-between text-xs'>
                              <span className='text-gray-600'>Efficiency:</span>
                              <span className='font-semibold text-gray-900'>{scenario.efficiency != null ? `${scenario.efficiency}%` : 'N/A'}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Impact Comparison Chart */}
                  <div>
                    <h3 className='text-lg font-semibold text-gray-900 mb-4'>Impact Comparison</h3>
                    <div className='bg-white rounded-lg border border-gray-200 p-6'>
                      <div className='h-72 w-full'>
                        <ResponsiveContainer width='100%' height='100%'>
                          <BarChart data={forecastData.scenarios || []} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                            <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#f1f5f9' />
                            <XAxis dataKey='name' axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#6b7280' }} />
                            <YAxis
                              yAxisId='fuel'
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 11, fill: '#f97316' }}
                              tickFormatter={(v: number) => `${v.toLocaleString()} L`}
                              width={68}
                            />
                            <YAxis
                              yAxisId='cost'
                              orientation='right'
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 11, fill: '#10b981' }}
                              tickFormatter={(v: number) =>
                                v >= 1_000_000 ? `₦${(v / 1_000_000).toFixed(1)}M` : v >= 1_000 ? `₦${(v / 1_000).toFixed(0)}k` : `₦${v}`
                              }
                              width={64}
                            />
                            <Tooltip
                              contentStyle={{ borderRadius: '0.5rem', borderColor: '#e5e7eb', fontSize: '12px' }}
                              formatter={(val: any, name: any) => [
                                String(name).includes('Cost') ? `₦${Number(val).toLocaleString()}` : `${Number(val).toLocaleString()} L`,
                                String(name),
                              ]}
                            />
                            <Legend verticalAlign='bottom' height={28} />
                            <Bar yAxisId='fuel' dataKey='fuelNeed' name='6-Mo Fuel Need (L)' fill='#fb923c' radius={[4, 4, 0, 0]} />
                            <Bar yAxisId='cost' dataKey='cost' name='6-Mo Cost (₦)' fill='#10b981' radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Budget Recommendations Tab */}
              {activeTab === 'budget-recommendations' && (
                <div className='space-y-4'>
                  {forecastData.budgetRecommendations?.length > 0 ? (
                    forecastData.budgetRecommendations?.map((rec, idx) => (
                      <div key={idx} className='bg-white rounded-lg border border-gray-200 p-6 shadow-sm hover:shadow-md transition-shadow'>
                        <div className='flex items-start justify-between mb-4'>
                          <div className='flex items-start space-x-3'>
                            <div className={`w-10 h-10 ${rec.priority === 'high' ? 'bg-red-100 text-red-600' : rec.priority === 'medium' ? 'bg-yellow-100 text-yellow-600' : 'bg-blue-100 text-blue-600'} rounded-lg flex items-center justify-center flex-shrink-0`}>
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2-2v14a2 2 0 002 2z" />
                              </svg>
                            </div>
                            <div>
                              <h4 className='text-base font-semibold text-gray-900'>{rec.title}</h4>
                              <p className='text-sm text-gray-600 mt-1'>{rec.description}</p>
                            </div>
                          </div>
                          <span className={`px-3 py-1 ${rec.priority === 'high' ? 'bg-red-500 text-white' : rec.priority === 'medium' ? 'bg-yellow-400 text-gray-900' : 'bg-blue-500 text-white'} text-xs font-semibold rounded-full capitalize`}>
                            {rec.priority} Priority
                          </span>
                        </div>

                        <div className='grid grid-cols-2 md:grid-cols-4 gap-6 mb-4'>
                          <div>
                            <p className='text-xs text-gray-500 mb-1'>Investment Required</p>
                            <p className='text-lg font-bold text-gray-900'>₦{(rec.investmentRequired ?? 0).toLocaleString()}</p>
                          </div>
                          <div>
                            <p className='text-xs text-gray-500 mb-1'>Potential Savings</p>
                            <p className='text-lg font-bold text-green-600'>₦{(rec.potentialSavings ?? 0).toLocaleString()}</p>
                          </div>
                          <div>
                            <p className='text-xs text-gray-500 mb-1'>Confidence Level</p>
                            <div className='flex items-center space-x-2'>
                              <div className='flex-1 bg-gray-200 rounded-full h-2'>
                                <div className='bg-gray-900 h-2 rounded-full' style={{ width: `${rec.confidenceLevel}%` }}></div>
                              </div>
                              <span className='text-sm font-semibold text-gray-900'>{rec.confidenceLevel}%</span>
                            </div>
                          </div>
                          <div>
                            <p className='text-xs text-gray-500 mb-1'>ROI Timeline</p>
                            <p className='text-lg font-bold text-gray-900'>{rec.roiTimeline}</p>
                          </div>
                        </div>

                        <div className='flex items-center space-x-3'>
                          <button
                            type='button'
                            onClick={() => togglePlanned(`budget-${idx}`)}
                            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors shadow-sm ${
                              plannedActions[`budget-${idx}`]
                                ? 'bg-green-600 text-white hover:bg-green-700'
                                : 'bg-orange-500 text-white hover:bg-orange-600'
                            }`}
                          >
                            {plannedActions[`budget-${idx}`] ? 'Scheduled ✓' : 'Implement Recommendation'}
                          </button>
                          <button
                            type='button'
                            onClick={() => toggleDetails(`budget-${idx}`)}
                            className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center space-x-2'
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                            <span>{expandedDetails[`budget-${idx}`] ? 'Hide Details' : 'View Details'}</span>
                          </button>
                        </div>
                        {expandedDetails[`budget-${idx}`] && (
                          <div className='mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200 text-xs text-gray-700 space-y-1'>
                            <p><strong>Payback Estimate:</strong> {(rec.investmentRequired ?? 0) > 0 ? `${Math.max(1, Math.round(((rec.investmentRequired ?? 0) / Math.max(1, rec.potentialSavings ?? 0)) * 12))} months` : 'Immediate'}</p>
                            <p><strong>Confidence Level:</strong> {rec.confidenceLevel}% based on historical fleet spend &amp; volume.</p>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="h-64 flex items-center justify-center text-gray-500 bg-white rounded-lg border border-gray-200 border-dashed">
                      No budget recommendations available
                    </div>
                  )}
                </div>
              )}

              {/* Cost Savings Tab */}
              {activeTab === 'cost-savings' && (
                <div className='space-y-6'>
                  {/* Cost Optimization Opportunities Header with Pie Chart */}
                  <div>
                    <h3 className='text-lg font-semibold text-gray-900 mb-6'>Cost Optimization Opportunities</h3>
                    <div className='bg-white rounded-lg border border-gray-200 py-12 px-8 shadow-sm'>
                      <div className='relative flex items-center justify-center' style={{ height: '300px' }}>
                        <svg viewBox="0 0 600 300" className='w-full h-full'>
                          {/* Pie chart centered */}
                          <g transform="translate(300, 150)">
                            {(() => {
                              const totalSales = forecastData.costOptimizations?.reduce((sum, o) => sum + o.potentialMonthlySavings, 0) || 0;
                              let startAngle = 0;
                              const colors = ['#f97316', '#f59e0b', '#14b8a6', '#3b82f6', '#8b5cf6'];

                              if (totalSales === 0) {
                                return <circle r="80" fill="#f3f4f6" />;
                              }

                              return forecastData.costOptimizations?.slice(0, 5).map((opt, idx) => {
                                const percentage = opt.potentialMonthlySavings / totalSales;
                                const endAngle = startAngle + percentage * 360;

                                // SVG Arc calculation
                                const x1 = 80 * Math.sin(Math.PI * startAngle / 180);
                                const y1 = -80 * Math.cos(Math.PI * startAngle / 180);
                                const x2 = 80 * Math.sin(Math.PI * endAngle / 180);
                                const y2 = -80 * Math.cos(Math.PI * endAngle / 180);

                                const largeArcFlag = percentage > 0.5 ? 1 : 0;
                                const pathData = `M 0 0 L ${x1} ${y1} A 80 80 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;

                                startAngle = endAngle;

                                return (
                                  <path key={idx} d={pathData} fill={colors[idx % colors.length]} stroke="white" strokeWidth="1" />
                                );
                              });
                            })()}
                          </g>

                          {/* Labels positioned relative to slices */}
                          {(() => {
                            const totalSales = forecastData.costOptimizations?.reduce((sum, o) => sum + o.potentialMonthlySavings, 0) || 0;
                            let startAngle = 0;
                            const colors = ['text-orange-500', 'text-yellow-600', 'text-teal-500', 'text-blue-500', 'text-purple-500'];

                            return forecastData.costOptimizations?.slice(0, 5).map((opt, idx) => {
                              const percentage = opt.potentialMonthlySavings / totalSales;
                              const middleAngle = startAngle + (percentage * 360) / 2;
                              startAngle += percentage * 360;

                              const labelR = 120;
                              const lx = 300 + labelR * Math.sin(Math.PI * middleAngle / 180);
                              const ly = 150 - labelR * Math.cos(Math.PI * middleAngle / 180);

                              return (
                                <text
                                  key={idx}
                                  x={lx}
                                  y={ly}
                                  textAnchor={lx > 300 ? "start" : "end"}
                                  className={`text-xs ${colors[idx % colors.length]} font-medium`}
                                >
                                  {opt.category}: {Math.round(percentage * 100)}%
                                </text>
                              );
                            });
                          })()}
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Optimization Cards */}
                  <div className='space-y-4'>
                    {forecastData.costOptimizations?.length > 0 ? (
                      <>
                        {forecastData.costOptimizations.map((opt, idx) => (
                          <div key={idx} className='bg-white rounded-lg border border-gray-200 p-6 shadow-sm hover:border-orange-300 transition-colors'>
                            <div className='flex items-start justify-between mb-4'>
                              <div className='flex items-center space-x-3'>
                                <div className={`w-3 h-3 ${idx % 4 === 0 ? 'bg-orange-400' : idx % 4 === 1 ? 'bg-blue-500' : idx % 4 === 2 ? 'bg-teal-500' : 'bg-yellow-500'} rounded-full`}></div>
                                <h4 className='text-base font-semibold text-gray-900'>{opt.category}</h4>
                              </div>
                              <span className='px-3 py-1 bg-green-500 text-white text-xs font-semibold rounded-full'>{opt.savingsPercentage}% Savings</span>
                            </div>

                            <div className='grid grid-cols-2 md:grid-cols-4 gap-6 mb-4'>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Current Monthly Spend</p>
                                <p className='text-base font-bold text-gray-900'>₦{opt.currentMonthlySpend.toLocaleString()}</p>
                              </div>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Potential Monthly Savings</p>
                                <p className='text-base font-bold text-green-600'>₦{opt.potentialMonthlySavings.toLocaleString()}</p>
                              </div>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Annual Impact</p>
                                <p className='text-base font-bold text-blue-600'>₦{opt.annualImpact.toLocaleString()}</p>
                              </div>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Implementation Time</p>
                                <p className='text-base font-bold text-gray-900'>{opt.implementationTime}</p>
                              </div>
                            </div>

                            <div className='mb-4'>
                              <p className='text-sm font-medium text-gray-700 mb-2'>Recommendation:</p>
                              <p className='text-sm text-gray-600'>{opt.recommendation}</p>
                            </div>

                            <div className='flex items-center space-x-3'>
                              <button
                                type='button'
                                onClick={() => togglePlanned(`opt-${idx}`)}
                                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                                  plannedActions[`opt-${idx}`]
                                    ? 'bg-green-600 text-white hover:bg-green-700'
                                    : 'bg-orange-500 text-white hover:bg-orange-600'
                                }`}
                              >
                                {plannedActions[`opt-${idx}`] ? 'In Progress ✓' : 'Start Implementation'}
                              </button>
                              <button
                                type='button'
                                onClick={() => toggleDetails(`opt-${idx}`)}
                                className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'
                              >
                                {expandedDetails[`opt-${idx}`] ? 'Hide ROI' : 'Calculate ROI'}
                              </button>
                            </div>
                            {expandedDetails[`opt-${idx}`] && (
                              <div className='mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900'>
                                <strong>Projected ROI:</strong> Saving ₦{opt.potentialMonthlySavings.toLocaleString()}/mo reduces spend by {opt.savingsPercentage}% (₦{opt.annualImpact.toLocaleString()}/year) over {opt.implementationTime}.
                              </div>
                            )}
                          </div>
                        ))}

                        {/* Total Optimization Impact */}
                        {(() => {
                          const totalMonthlySpend = forecastData.costOptimizations.reduce((sum, o) => sum + o.currentMonthlySpend, 0);
                          const totalMonthlySavings = forecastData.costOptimizations.reduce((sum, o) => sum + o.potentialMonthlySavings, 0);
                          const totalAnnual = forecastData.costOptimizations.reduce((sum, o) => sum + o.annualImpact, 0);
                          const totalPercentage = totalMonthlySpend > 0 ? Math.round((totalMonthlySavings / totalMonthlySpend) * 100) : 0;

                          return (
                            <div className='bg-gradient-to-r from-green-50 to-blue-50 rounded-lg border border-gray-200 p-8 shadow-sm'>
                              <h3 className='text-lg font-semibold text-gray-900 mb-6 text-center'>Total Optimization Impact</h3>
                              <div className='grid grid-cols-1 md:grid-cols-3 gap-8'>
                                <div className='text-center'>
                                  <p className='text-sm text-gray-600 mb-2'>Monthly Savings Potential</p>
                                  <p className='text-3xl font-bold text-green-600'>₦{totalMonthlySavings.toLocaleString()}</p>
                                </div>
                                <div className='text-center'>
                                  <p className='text-sm text-gray-600 mb-2'>Annual Savings Potential</p>
                                  <p className='text-3xl font-bold text-blue-600'>₦{totalAnnual.toLocaleString()}</p>
                                </div>
                                <div className='text-center'>
                                  <p className='text-sm text-gray-600 mb-2'>Total Cost Reduction</p>
                                  <p className='text-3xl font-bold text-purple-600'>{totalPercentage}%</p>
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </>
                    ) : (
                      <div className="h-64 flex items-center justify-center text-gray-500 bg-white rounded-lg border border-gray-200 border-dashed">
                        No optimization opportunities found
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>
          </div>

          {/* CNG / Dual-Fuel Conversion ROI Calculator */}
          <CngRoiCalculatorCard
            defaultFleetSize={forecastData.fleetStats.fleetSize || 5}
            defaultFuelPrice={forecastData.fleetStats.avgFuelPrice > 500 ? forecastData.fleetStats.avgFuelPrice : 1350}
          />
        </div>
      </main>
    </DashboardLayout>
  );
};

export default FuelForecastPage;
