import React from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppSelector } from '@/store';

const ProfilePage: React.FC = () => {
  const user = useAppSelector((state) => state.auth.user);
  return (
    <DashboardLayout>
      <PageHeader />
      <main className='flex-1 overflow-y-auto bg-gray-50'>
        <div className='px-4 sm:px-6 lg:px-8 py-8'>
          {/* Page Title */}
          <div className='mb-6'>
            <h2 className='text-xl font-bold text-gray-900'>Profile & Account Settings</h2>
            <p className='text-sm text-gray-600 mt-1'>Manage your profile, users, and security settings</p>
          </div>

          {/* Profile Information Card */}
          <div className='bg-white rounded-lg border border-gray-200 p-6 mb-6'>
            <div className='flex items-center justify-between'>
              <div className='flex items-center space-x-4'>
                {/* Avatar */}
                <div className='w-16 h-16 bg-orange-500 rounded-full flex items-center justify-center'>
                  <svg className='w-8 h-8 text-white' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                    <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' />
                  </svg>
                </div>

                {/* User Info */}
                <div>
                  <h2 className='text-lg font-semibold text-gray-900'>{user?.fullName || 'User'}</h2>
                  <p className='text-sm text-gray-600'>{user?.email || 'admin@energysmart.ng'}</p>
                  <span className='inline-flex items-center px-2 py-1 bg-blue-100 text-blue-700 text-xs font-medium rounded mt-1'>
                    {(() => {
                      const ar = (user as any)?.accessRole;
                      if (ar === 'CARD_LOAD_INITIATOR') return 'Level 1 — Card Load Initiator';
                      if (ar === 'CARD_LOAD_REVIEWER') return 'Level 2 — Card Load Reviewer';
                      if (ar === 'CARD_LOAD_APPROVER') return 'Level 3 — Card Load Approver';
                      if (ar === 'REGIONAL_MANAGER') return 'Regional Manager';
                      if (ar === 'FINANCE') return 'Finance';
                      if (ar === 'COMPLIANCE_SAFETY') return 'Compliance & Safety';
                      if (ar === 'OPERATIONS') return 'Operations';
                      if (ar === 'EXECUTIVE_VIEWER') return 'Executive Viewer';
                      return 'HQ Admin';
                    })()}
                  </span>
                </div>
              </div>

              {/* Edit Profile Button */}
              {/* <button className='flex items-center space-x-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'>
                <svg className='w-4 h-4' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                  <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z' />
                </svg>
                <span>Edit Profile</span>
              </button> */}
            </div>

            {/* Contact Information Grid */}
            <div className='grid grid-cols-1 md:grid-cols-3 gap-4 mt-6'>
              {/* Email */}
              <div className='bg-white border border-gray-200 rounded-lg p-4'>
                <div className='flex items-center space-x-2 mb-2'>
                  <svg className='w-4 h-4 text-gray-500' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d='M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' />
                  </svg>
                  <span className='text-xs font-medium text-gray-600'>Email</span>
                </div>
                <p className='text-sm font-medium text-gray-900'>{user?.email || 'admin@energysmart.ng'}</p>
              </div>

              {/* Phone */}
              <div className='bg-white border border-gray-200 rounded-lg p-4'>
                <div className='flex items-center space-x-2 mb-2'>
                  <svg className='w-4 h-4 text-gray-500' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d='M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z' />
                  </svg>
                  <span className='text-xs font-medium text-gray-600'>Phone</span>
                </div>
                <p className='text-sm font-medium text-gray-900'>{user?.phoneNumber || '+234 801 234 5678'}</p>
              </div>

              {/* Status */}
              <div className='bg-white border border-gray-200 rounded-lg p-4'>
                <div className='flex items-center space-x-2 mb-2'>
                  <svg className='w-4 h-4 text-gray-500' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                    <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z' />
                  </svg>
                  <span className='text-xs font-medium text-gray-600'>Status</span>
                </div>
                <span className='inline-flex px-2 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded'>
                  Active
                </span>
              </div>
            </div>
          </div>

          {/* Security Settings Card */}
          <div className='bg-white rounded-lg border border-gray-200 p-6 mb-6'>
            <div className='flex items-center justify-between mb-4'>
              <div>
                <h3 className='text-base font-semibold text-gray-900'>Security Settings</h3>
                <p className='text-sm text-gray-600 mt-1'>Manage your password and security preferences</p>
              </div>
              <button className='flex items-center space-x-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'>
                <svg className='w-4 h-4' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                  <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z' />
                </svg>
                <span>Change Password</span>
              </button>
            </div>

            <div className='grid grid-cols-1 md:grid-cols-2 gap-6'>
              {/* Password Protected */}
              <div className='flex items-start space-x-3 p-4 bg-green-50 rounded-lg border border-green-200'>
                <div className='w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0'>
                  <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <div>
                  <h4 className='text-sm font-semibold text-gray-900'>Password Protected</h4>
                  <p className='text-xs text-gray-600 mt-1'>Your account is secured with a password</p>
                </div>
              </div>

              {/* Account Verified */}
              <div className='flex items-start space-x-3 p-4 bg-blue-50 rounded-lg border border-blue-200'>
                <div className='w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0'>
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <h4 className='text-sm font-semibold text-gray-900'>Account Verified</h4>
                  <p className='text-xs text-gray-600 mt-1'>Your email address is verified</p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </main>
    </DashboardLayout>
  );
};

export default ProfilePage;
