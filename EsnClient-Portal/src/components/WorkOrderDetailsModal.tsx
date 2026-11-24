import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { WorkOrder } from '@/services/vehicleService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  workOrder: WorkOrder | null;
}

const WorkOrderDetailsModal: React.FC<Props> = ({ isOpen, onClose, workOrder }) => {
  if (!isOpen || !workOrder) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
          <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-xl font-bold text-gray-900">Work Order Details</h2>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 text-gray-400">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Work Order ID</p>
                <p className="font-semibold text-gray-900 mt-1">{workOrder.id.substring(0, 8).toUpperCase()}</p>
              </div>
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Status</p>
                <span className={`inline-block mt-1 px-3 py-1 text-xs font-black rounded-full uppercase tracking-widest ${
                  workOrder.status === 'COMPLETED' ? 'bg-green-100 text-green-700' :
                  workOrder.status === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-700' :
                  workOrder.status === 'CANCELLED' ? 'bg-red-100 text-red-700' :
                  'bg-orange-100 text-orange-700'
                }`}>
                  {workOrder.status.replace('_', ' ')}
                </span>
              </div>
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Type</p>
                <p className="font-semibold text-gray-900 mt-1">{workOrder.type}</p>
              </div>
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Service Center</p>
                <p className="font-semibold text-gray-900 mt-1">{workOrder.serviceCenter || 'N/A'}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Title</p>
                <p className="font-semibold text-gray-900 mt-1">{workOrder.title}</p>
              </div>
              <div className="col-span-2">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Description</p>
                <p className="text-gray-700 mt-1 whitespace-pre-wrap">{workOrder.description}</p>
              </div>
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Estimated Cost</p>
                <p className="font-semibold text-gray-900 mt-1">{workOrder.cost ? `₦${workOrder.cost.toLocaleString()}` : 'N/A'}</p>
              </div>
              <div>
                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Created At</p>
                <p className="font-semibold text-gray-900 mt-1">{new Date(workOrder.createdAt).toLocaleDateString()}</p>
              </div>
            </div>
          </div>
          <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-end">
            <button onClick={onClose} className="px-6 py-2.5 bg-white border border-gray-200 text-gray-700 text-sm font-bold rounded-xl hover:bg-gray-50">Close</button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
export default WorkOrderDetailsModal;
