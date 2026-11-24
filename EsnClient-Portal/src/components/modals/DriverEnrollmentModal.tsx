import React, { useState, useEffect } from 'react';
import type { DriverIntelligenceItem } from '@/services/vehicleService';
import { useAppDispatch } from '@/store';
import { enrolDriversThunk } from '@/store/slices/driverIntelligenceSlice';
import { addNotification } from '@/store/slices/uiSlice';

interface DriverEnrollmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  recommendedDrivers: DriverIntelligenceItem[];
  preSelectedDriverId?: string | undefined;
}

const DriverEnrollmentModal: React.FC<DriverEnrollmentModalProps> = ({ 
  isOpen, 
  onClose, 
  recommendedDrivers,
  preSelectedDriverId 
}) => {
  const dispatch = useAppDispatch();
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (preSelectedDriverId) {
        setSelectedDriverIds(new Set([preSelectedDriverId]));
      } else {
        // If no specific driver was clicked, maybe pre-select all or none. 
        // Based on the mockup, we will just pre-select none unless a specific driver was clicked
        setSelectedDriverIds(new Set());
      }
    }
  }, [isOpen, preSelectedDriverId]);

  if (!isOpen) return null;

  const handleToggleDriver = (id: string) => {
    const newSelected = new Set(selectedDriverIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedDriverIds(newSelected);
  };

  const handleEnrol = async () => {
    if (selectedDriverIds.size === 0) {
      dispatch(addNotification({ type: 'warning', title: 'Action required', message: 'Please select at least one driver to enrol' }));
      return;
    }

    setIsSubmitting(true);
    try {
      await dispatch(enrolDriversThunk(Array.from(selectedDriverIds))).unwrap();
      dispatch(addNotification({ type: 'success', title: 'Success', message: `Successfully enrolled ${selectedDriverIds.size} driver(s)` }));
      onClose();
    } catch (error) {
      dispatch(addNotification({ type: 'error', title: 'Error', message: 'Failed to enrol drivers' }));
    } finally {
      setIsSubmitting(false);
    }
  };

  const getScoreBadgeColor = (score: number) => {
    if (score >= 75) return 'bg-green-100 text-green-700';
    if (score >= 50) return 'bg-orange-100 text-orange-700';
    return 'bg-red-100 text-red-700';
  };

  const getScoreLabel = (score: number) => {
    if (score >= 75) return 'Good';
    if (score >= 50) return 'Fair';
    return 'Poor';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm transition-opacity">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col font-sans">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Which drivers do you want to enrol?</h2>
            <p className="text-sm text-gray-500 mt-1">Pre-selected based on your fleet's fuel behaviour data this month.</p>
          </div>
          <button 
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-2 rounded-full hover:bg-gray-50 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* List of Drivers */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {recommendedDrivers.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No recommended drivers for training.
            </div>
          ) : (
            recommendedDrivers.map((driver, index) => {
              const isSelected = selectedDriverIds.has(driver.id);
              const initialsBgColor = index % 3 === 0 ? 'bg-orange-100 text-orange-600' : index % 2 === 0 ? 'bg-amber-100 text-amber-600' : 'bg-red-100 text-red-600';
              
              return (
                <div 
                  key={driver.id}
                  onClick={() => handleToggleDriver(driver.id)}
                  className={`flex items-center justify-between p-4 border rounded-xl cursor-pointer transition-all ${
                    isSelected ? 'border-orange-500 bg-orange-50/30' : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center space-x-4">
                    {/* Custom Checkbox */}
                    <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                      isSelected ? 'bg-black border-black text-white' : 'border-gray-300'
                    }`}>
                      {isSelected && (
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                    
                    {/* Driver Info */}
                    <div className="flex items-center space-x-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${initialsBgColor}`}>
                        {driver.initials}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          {driver.name} <span className="text-gray-400 font-normal ml-1">• {driver.vehiclePlate}</span>
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {driver.enrollmentReason || 'Performance improvement recommended'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Badge */}
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getScoreBadgeColor(driver.score)}`}>
                    {getScoreLabel(driver.score)}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-100 flex items-center justify-between bg-white rounded-b-xl">
          <div className="text-sm text-gray-500 font-medium">
            {selectedDriverIds.size} driver{selectedDriverIds.size !== 1 ? 's' : ''} selected
          </div>
          <button 
            onClick={handleEnrol}
            disabled={isSubmitting || selectedDriverIds.size === 0}
            className="px-6 py-2.5 text-sm font-bold text-white bg-orange-500 rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm"
          >
            {isSubmitting ? (
              <>
                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Processing...
              </>
            ) : (
              <>
                Continue
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                </svg>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default DriverEnrollmentModal;
