import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppDispatch } from '@/store';
import { createWorkOrderThunk } from '@/store/slices/vehicleMaintenanceSlice';
import type { MaintenanceVendor } from '@/services/settingsApi';

interface CreateWorkOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicles: { id: string; plateNumber: string; make?: string; model?: string }[];
  vendors?: MaintenanceVendor[];
  recommendedVendors?: MaintenanceVendor[];
  defaultVendor?: string;
  defaultVehicleId?: string;
}

const CreateWorkOrderModal: React.FC<CreateWorkOrderModalProps> = ({
  isOpen,
  onClose,
  vehicles,
  vendors = [],
  recommendedVendors = [],
  defaultVendor = '',
  defaultVehicleId = '',
}) => {
  const dispatch = useAppDispatch();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customVendorName, setCustomVendorName] = useState('');

  const [formData, setFormData] = useState({
    vehicleId: '',
    priority: '',
    title: '',
    description: '',
    vendor: defaultVendor || '',
    cost: '',
    duration: ''
  });

  useEffect(() => {
    if (!isOpen) return;
    setFormData((prev) => {
      const next = { ...prev };
      if (defaultVehicleId) next.vehicleId = defaultVehicleId;
      if (defaultVendor) {
        next.vendor = defaultVendor;
      } else if (!prev.vendor) {
        const preferred = vendors.find((v) => v.isPreferred);
        if (preferred) next.vendor = preferred.name;
      }
      return next;
    });
  }, [isOpen, defaultVendor, defaultVehicleId, vendors]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedVendor = formData.vendor === '__CUSTOM__' ? customVendorName.trim() : formData.vendor;
    if (!formData.vehicleId || !formData.priority || !formData.title || !formData.description || !resolvedVendor) {
      alert('Please fill out all required fields.');
      return;
    }

    setIsSubmitting(true);

    try {
      // Map Priority to Backend Type
      let type: 'PREVENTIVE' | 'CORRECTIVE' | 'INSPECTION' = 'PREVENTIVE';
      if (formData.priority === 'High') type = 'CORRECTIVE';
      else if (formData.priority === 'Low') type = 'INSPECTION';

      const payload: any = {
        vehicleId: formData.vehicleId,
        type,
        title: formData.title,
        description: `${formData.description}\nEstimated Duration: ${formData.duration || 'N/A'} hours`,
        serviceCenter: resolvedVendor,
        scheduledDate: new Date().toISOString()
      };
      if (formData.cost) {
        payload.cost = Number(formData.cost);
      }

      await dispatch(createWorkOrderThunk(payload)).unwrap();

      alert('Work order created successfully!');
      setFormData({
        vehicleId: '',
        priority: '',
        title: '',
        description: '',
        vendor: '',
        cost: '',
        duration: ''
      });
      onClose();
    } catch (error: any) {
      alert(error.message || 'Failed to create work order');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div className='fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-0'>
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className='absolute inset-0 bg-black/50 backdrop-blur-sm'
        />

        {/* Modal Content */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className='relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]'
        >
          {/* Header */}
          <div className='px-6 py-5 border-b border-gray-100 flex items-center justify-between'>
            <div>
              <h2 className='text-xl font-bold text-gray-900'>Create New Work Order</h2>
              <p className='text-xs text-gray-500 mt-1 font-medium'>Create a new maintenance work order for your fleet vehicle</p>
            </div>
            <button onClick={onClose} className='p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-400'>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Form */}
          <div className='p-6 overflow-y-auto custom-scrollbar'>
            <form id="create-work-order-form" onSubmit={handleSubmit} className='space-y-5'>
              
              <div className='grid grid-cols-1 md:grid-cols-2 gap-5'>
                {/* Vehicle */}
                <div className='space-y-1.5'>
                  <label className='text-xs font-bold text-gray-700 uppercase tracking-wide'>Vehicle <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <select
                      name="vehicleId"
                      value={formData.vehicleId}
                      onChange={handleChange}
                      required
                      className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all text-sm font-semibold text-gray-900 appearance-none'
                    >
                      <option value="" disabled>Select vehicle</option>
                      {vehicles.map(v => (
                        <option key={v.id} value={v.id}>
                          {v.plateNumber} {v.make ? `- ${v.make} ${v.model}` : ''}
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </div>
                  </div>
                </div>

                {/* Priority */}
                <div className='space-y-1.5'>
                  <label className='text-xs font-bold text-gray-700 uppercase tracking-wide'>Priority <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <select
                      name="priority"
                      value={formData.priority}
                      onChange={handleChange}
                      required
                      className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all text-sm font-semibold text-gray-900 appearance-none'
                    >
                      <option value="" disabled>Select priority</option>
                      <option value="High">High (Corrective)</option>
                      <option value="Medium">Medium (Preventive)</option>
                      <option value="Low">Low (Inspection)</option>
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </div>
                  </div>
                </div>
              </div>

              {/* Work Order Title */}
              <div className='space-y-1.5'>
                <label className='text-xs font-bold text-gray-700 uppercase tracking-wide'>Work Order Title <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleChange}
                  required
                  placeholder="e.g., Engine Oil Change & Filter Replacement"
                  className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all text-sm font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal'
                />
              </div>

              {/* Description */}
              <div className='space-y-1.5'>
                <label className='text-xs font-bold text-gray-700 uppercase tracking-wide'>Description <span className="text-red-500">*</span></label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  required
                  rows={3}
                  placeholder="Describe the maintenance work needed..."
                  className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all text-sm font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal resize-none'
                />
              </div>

              {/* Assign To Vendor */}
              <div className='space-y-1.5'>
                <label className='text-xs font-bold text-gray-700 uppercase tracking-wide'>Assign To Maintenance Vendor <span className="text-red-500">*</span></label>
                <div className="relative">
                  <select
                    name="vendor"
                    value={formData.vendor}
                    onChange={handleChange}
                    required
                    className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all text-sm font-semibold text-gray-900 appearance-none'
                  >
                    <option value="" disabled>Select maintenance vendor</option>
                    {vendors.length > 0 && (
                      <optgroup label="Your Approved Vendors">
                        {[...vendors]
                          .sort((a, b) => (b.isPreferred ? 1 : 0) - (a.isPreferred ? 1 : 0))
                          .map((v) => (
                            <option key={v.id} value={v.name}>
                              {v.isPreferred ? '★ ' : ''}{v.name} ({v.specialty})
                            </option>
                          ))}
                      </optgroup>
                    )}
                    {recommendedVendors.length > 0 && (
                      <optgroup label="ESN Partner Network">
                        {recommendedVendors
                          .filter((rv) => !vendors.some((v) => v.name.toLowerCase() === rv.name.toLowerCase()))
                          .map((rv) => (
                            <option key={rv.id} value={rv.name}>
                              {rv.name} — {rv.specialty} ({rv.city})
                            </option>
                          ))}
                      </optgroup>
                    )}
                    <option value="__CUSTOM__">+ Other / Custom Vendor...</option>
                  </select>
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  </div>
                </div>
                {formData.vendor === '__CUSTOM__' && (
                  <input
                    type="text"
                    value={customVendorName}
                    onChange={(e) => setCustomVendorName(e.target.value)}
                    required
                    placeholder="Enter workshop / vendor name..."
                    className='mt-2 w-full px-4 py-2.5 bg-white border border-orange-300 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none text-sm font-medium text-gray-900'
                  />
                )}
              </div>

              <div className='grid grid-cols-1 md:grid-cols-2 gap-5'>
                {/* Estimated Cost */}
                <div className='space-y-1.5'>
                  <label className='text-xs font-bold text-gray-700 uppercase tracking-wide'>Estimated Cost (₦)</label>
                  <input
                    type="number"
                    name="cost"
                    min="0"
                    step="1000"
                    value={formData.cost}
                    onChange={handleChange}
                    placeholder="25000"
                    className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all text-sm font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal'
                  />
                </div>

                {/* Estimated Duration */}
                <div className='space-y-1.5'>
                  <label className='text-xs font-bold text-gray-700 uppercase tracking-wide'>Estimated Duration (hours)</label>
                  <input
                    type="number"
                    name="duration"
                    min="1"
                    step="0.5"
                    value={formData.duration}
                    onChange={handleChange}
                    placeholder="2"
                    className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all text-sm font-semibold text-gray-900 placeholder:text-gray-400 placeholder:font-normal'
                  />
                </div>
              </div>
            </form>
          </div>

          {/* Footer */}
          <div className='px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3'>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className='px-6 py-2.5 bg-white border border-gray-200 text-gray-700 text-sm font-bold rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-50'
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-work-order-form"
              disabled={isSubmitting}
              className='px-6 py-2.5 bg-orange-500 text-white text-sm font-bold rounded-xl hover:bg-orange-600 transition-colors shadow-md shadow-orange-500/20 disabled:opacity-50 flex items-center gap-2'
            >
              {isSubmitting && (
                <span className='w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin' />
              )}
              Create Work Order
            </button>
          </div>

        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default CreateWorkOrderModal;
