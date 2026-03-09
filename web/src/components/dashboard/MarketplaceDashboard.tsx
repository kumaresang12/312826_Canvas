import React from 'react';
import { IoChevronForward, IoEyeOutline, IoSettingsOutline, IoTimeOutline } from 'react-icons/io5';

import { getStoredUserData } from '../../auth/authUtils';

const SparkleIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 14 14" fill="currentColor" className={className}>
    <path d="M7 0L8.17862 3.06442C8.46063 3.79765 8.60164 4.16426 8.82091 4.47264C9.01525 4.74595 9.25405 4.98475 9.52736 5.17909C9.83574 5.39836 10.2024 5.53937 10.9356 5.82138L14 7L10.9356 8.17862C10.2024 8.46063 9.83574 8.60164 9.52736 8.82091C9.25405 9.01525 9.01526 9.25405 8.82092 9.52736C8.60164 9.83574 8.46064 10.2024 8.17862 10.9356L7 14L5.82138 10.9356C5.53937 10.2024 5.39836 9.83574 5.17909 9.52736C4.98475 9.25405 4.74595 9.01525 4.47264 8.82091C4.16426 8.60164 3.79765 8.46063 3.06442 8.17862L0 7L3.06442 5.82138C3.79765 5.53937 4.16426 5.39836 4.47264 5.17909C4.74595 4.98475 4.98475 4.74595 5.17909 4.47264C5.39836 4.16426 5.53937 3.79765 5.82138 3.06442L7 0Z" />
  </svg>
);

const CalendarIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 17 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M15.6499 7.31657H0.649902M11.4832 0.649902V3.98324M4.81657 0.649902V3.98324M4.6499 17.3166H11.6499C13.05 17.3166 13.7501 17.3166 14.2849 17.0441C14.7553 16.8044 15.1377 16.4219 15.3774 15.9515C15.6499 15.4168 15.6499 14.7167 15.6499 13.3166V6.31657C15.6499 4.91644 15.6499 4.21637 15.3774 3.68159C15.1377 3.21119 14.7553 2.82874 14.2849 2.58905C13.7501 2.31657 13.05 2.31657 11.6499 2.31657H4.6499C3.24977 2.31657 2.54971 2.31657 2.01493 2.58905C1.54452 2.82874 1.16207 3.21119 0.922386 3.68159C0.649902 4.21637 0.649902 4.91644 0.649902 6.31657V13.3166C0.649902 14.7167 0.649902 15.4168 0.922386 15.9515C1.16207 16.4219 1.54452 16.8044 2.01493 17.0441C2.54971 17.3166 3.24977 17.3166 4.6499 17.3166Z" />
  </svg>
);

const BuildingIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 18 17"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M5.23324 7.58917H2.81657C2.34986 7.58917 2.1165 7.58917 1.93824 7.6837C1.78144 7.76686 1.65396 7.89954 1.57406 8.06275C1.48324 8.24828 1.48324 8.49116 1.48324 8.97692V16.2626M12.7332 7.58917H15.1499C15.6166 7.58917 15.85 7.58917 16.0282 7.6837C16.185 7.76686 16.3125 7.89954 16.3924 8.06275C16.4832 8.24828 16.4832 8.49116 16.4832 8.97692V16.2626M12.7332 16.2626V3.4259C12.7332 2.45438 12.7332 1.96862 12.5516 1.59755C12.3918 1.27115 12.1368 1.00577 11.8232 0.839461C11.4667 0.650391 11 0.650391 10.0666 0.650391H7.8999C6.96648 0.650391 6.49977 0.650391 6.14325 0.839461C5.82965 1.00577 5.57468 1.27115 5.41489 1.59755C5.23324 1.96862 5.23324 2.45438 5.23324 3.4259V16.2626M17.3166 16.2626H0.649902M8.1499 4.11978H9.81657M8.1499 7.58917H9.81657M8.1499 11.0586H9.81657" />
  </svg>
);

const CheckCircleIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 18 18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M5.24311 8.98372L7.7485 11.4837L12.7593 6.48372M17.3525 8.98372C17.3525 13.5861 13.6135 17.3171 9.0012 17.3171C4.3889 17.3171 0.649902 13.5861 0.649902 8.98372C0.649902 4.38135 4.3889 0.650391 9.0012 0.650391C13.6135 0.650391 17.3525 4.38135 17.3525 8.98372Z" />
  </svg>
);

const TargetIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 19 19"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M9.3999 18.1499C14.2324 18.1499 18.1499 14.2324 18.1499 9.3999C18.1499 4.56741 14.2324 0.649902 9.3999 0.649902C4.56741 0.649902 0.649902 4.56741 0.649902 9.3999C0.649902 14.2324 4.56741 18.1499 9.3999 18.1499Z" />
    <path d="M9.3999 14.6499C12.2994 14.6499 14.6499 12.2994 14.6499 9.3999C14.6499 6.50041 12.2994 4.1499 9.3999 4.1499C6.50041 4.1499 4.1499 6.50041 4.1499 9.3999C4.1499 12.2994 6.50041 14.6499 9.3999 14.6499Z" />
    <path d="M9.3999 11.1499C10.3664 11.1499 11.1499 10.3664 11.1499 9.3999C11.1499 8.4334 10.3664 7.6499 9.3999 7.6499C8.4334 7.6499 7.6499 8.4334 7.6499 9.3999C7.6499 10.3664 8.4334 11.1499 9.3999 11.1499Z" />
  </svg>
);

const GridIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 17 17"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M5.15995 0.650391H1.98621C1.51846 0.650391 1.28458 0.650391 1.10593 0.741219C0.948774 0.821113 0.821006 0.948597 0.740933 1.1054C0.649902 1.28366 0.649902 1.51701 0.649902 1.98372V5.15039C0.649902 5.6171 0.649902 5.85046 0.740933 6.02872C0.821006 6.18552 0.948774 6.313 1.10593 6.3929C1.28458 6.48372 1.51846 6.48372 1.98621 6.48372H5.15995C5.6277 6.48372 5.86158 6.48372 6.04023 6.3929C6.19738 6.313 6.32515 6.18552 6.40523 6.02872C6.49626 5.85046 6.49626 5.6171 6.49626 5.15039V1.98372C6.49626 1.51701 6.49626 1.28366 6.40523 1.1054C6.32515 0.948597 6.19738 0.821113 6.04023 0.741219C5.86158 0.650391 5.6277 0.650391 5.15995 0.650391Z" />
    <path d="M14.3471 0.650391H11.1733C10.7056 0.650391 10.4717 0.650391 10.2931 0.741219C10.1359 0.821113 10.0081 0.948597 9.92806 1.1054C9.83703 1.28366 9.83703 1.51701 9.83703 1.98372V5.15039C9.83703 5.6171 9.83703 5.85046 9.92806 6.02872C10.0081 6.18552 10.1359 6.313 10.2931 6.3929C10.4717 6.48372 10.7056 6.48372 11.1733 6.48372H14.3471C14.8148 6.48372 15.0487 6.48372 15.2274 6.3929C15.3845 6.313 15.5123 6.18552 15.5924 6.02872C15.6834 5.85046 15.6834 5.6171 15.6834 5.15039V1.98372C15.6834 1.51701 15.6834 1.28366 15.5924 1.1054C15.5123 0.948597 15.3845 0.821113 15.2274 0.741219C15.0487 0.650391 14.8148 0.650391 14.3471 0.650391Z" />
    <path d="M14.3471 9.81706H11.1733C10.7056 9.81706 10.4717 9.81706 10.2931 9.90789C10.1359 9.98778 10.0081 10.1153 9.92806 10.2721C9.83703 10.4503 9.83703 10.6837 9.83703 11.1504V14.3171C9.83703 14.7838 9.83703 15.0171 9.92806 15.1954C10.0081 15.3522 10.1359 15.4797 10.2931 15.5596C10.4717 15.6504 10.7056 15.6504 11.1733 15.6504H14.3471C14.8148 15.6504 15.0487 15.6504 15.2274 15.5596C15.3845 15.4797 15.5123 15.3522 15.5924 15.1954C15.6834 15.0171 15.6834 14.7838 15.6834 14.3171V11.1504C15.6834 10.6837 15.6834 10.4503 15.5924 10.2721C15.5123 10.1153 15.3845 9.98778 15.2274 9.90789C15.0487 9.81706 14.8148 9.81706 14.3471 9.81706Z" />
    <path d="M5.15995 9.81706H1.98621C1.51846 9.81706 1.28458 9.81706 1.10593 9.90789C0.948774 9.98778 0.821006 10.1153 0.740933 10.2721C0.649902 10.4503 0.649902 10.6837 0.649902 11.1504V14.3171C0.649902 14.7838 0.649902 15.0171 0.740933 15.1954C0.821006 15.3522 0.948774 15.4797 1.10593 15.5596C1.28458 15.6504 1.51846 15.6504 1.98621 15.6504H5.15995C5.6277 15.6504 5.86158 15.6504 6.04023 15.5596C6.19738 15.4797 6.32515 15.3522 6.40523 15.1954C6.49626 15.0171 6.49626 14.7838 6.49626 14.3171V11.1504C6.49626 10.6837 6.49626 10.4503 6.40523 10.2721C6.32515 10.1153 6.19738 9.98778 6.04023 9.90789C5.86158 9.81706 5.6277 9.81706 5.15995 9.81706Z" />
  </svg>
);

const TrendUpIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-2' }) => (
  <svg
    viewBox="0 0 15 8"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.33333"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M14.0001 0.666504L8.75433 5.91226C8.49032 6.17627 8.35831 6.30827 8.20609 6.35773C8.0722 6.40124 7.92797 6.40124 7.79407 6.35773C7.64185 6.30827 7.50985 6.17627 7.24583 5.91226L5.42099 4.08742C5.15698 3.82341 5.02498 3.6914 4.87276 3.64194C4.73886 3.59844 4.59463 3.59844 4.46074 3.64194C4.30852 3.6914 4.17651 3.82341 3.9125 4.08742L0.666748 7.33317M14.0001 0.666504H9.33341M14.0001 0.666504V5.33317" />
  </svg>
);

const TrendDownIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-2' }) => (
  <svg
    viewBox="0 0 15 8"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.33333"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M14.0001 7.3335L8.75433 2.08774C8.49032 1.82373 8.35831 1.69173 8.20609 1.64227C8.0722 1.59876 7.92797 1.59876 7.79407 1.64227C7.64185 1.69173 7.50985 1.82373 7.24583 2.08774L5.42099 3.91258C5.15698 4.17659 5.02498 4.3086 4.87276 4.35806C4.73886 4.40156 4.59463 4.40156 4.46074 4.35806C4.30852 4.3086 4.17651 4.17659 3.9125 3.91258L0.666748 0.666829M14.0001 7.3335H9.33341M14.0001 7.3335V2.66683" />
  </svg>
);

const ProgressRing: React.FC<{ value: number; className?: string }> = ({
  value,
  className = 'w-10 h-10',
}) => {
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const safeValue = Math.max(0, Math.min(100, value));
  const dashOffset = circumference - (safeValue / 100) * circumference;

  return (
    <div className={`relative ${className}`}>
      <svg viewBox="0 0 40 40" className="w-full h-full -rotate-90">
        <circle cx="20" cy="20" r={radius} fill="none" stroke="#DFE7E8" strokeWidth="3" />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          stroke="#46AFB8"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[12px] leading-none font-medium text-[#74777A]">
        {safeValue}%
      </span>
    </div>
  );
};

interface MarketplaceDashboardProps {
  inTab?: boolean;
}

export const MarketplaceDashboard: React.FC<MarketplaceDashboardProps> = ({ inTab = false }) => {
  const userData = getStoredUserData();
  const firstName = userData?.given_name || '';
  const lastName = userData?.family_name || '';
  
  // If we have both first and last name, use them; otherwise fall back to full name or split it
  const displayGreeting = (() => {
    if (firstName && lastName) {
      return `${firstName} ${lastName}`;
    }
    if (userData?.name) {
      // Try to split the full name if given_name/family_name not available
      const nameParts = userData.name.trim().split(/\s+/);
      if (nameParts.length >= 2) {
        return `${nameParts[0]} ${nameParts.slice(1).join(' ')}`;
      }
      return nameParts[0] || 'User';
    }
    return 'User';
  })();

  return (
    <div className="p-3 md:p-4 bg-transparent font-sans text-text-primary h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex justify-between items-center mb-2 shrink-0">
        <div>
          <p className="text-[16px] leading-[21.37px] tracking-[-0.02em] font-light text-[#74777A]" style={{ marginBottom: '12px' }}>
            Hello {displayGreeting}
          </p>
          <h1 className="text-[24px] leading-[21.37px] tracking-[-0.04em] text-[#1D163D]">
            <span className="font-normal">Dashboard</span>{' '}
            <span className="font-light">Overview</span>
          </h1>
        </div>
        <button className="flex items-center gap-2 border border-border-default px-4 py-2 rounded-md hover:bg-bg-hover transition-colors">
          <IoSettingsOutline />
          <span className="text-body-sm font-medium">Manage Widgets</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex flex-col gap-2 md:gap-3 flex-1 min-h-0 overflow-y-auto">
        {/* Row 1: Action Pending + Calendar — same height */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 md:gap-3 shrink-0">
          {/* Action Pending Banner — no outer border */}
          <div className="lg:col-span-2 bg-gradient-to-r from-transparent to-[#F3FAFDF5] rounded-lg px-4 py-3 md:px-5 md:py-4 border border-[#46AFB8] flex flex-col justify-between gap-2 overflow-y-auto">
            <div>
              <div className="inline-flex flex-col items-center gap-1 mb-2">
                <div className="flex items-center justify-center gap-[8px] px-[8px] py-[1px]">
                  <SparkleIcon className="w-3 h-3 text-[#FF8B8B]" />
                  <span className="text-[12px] leading-[16px] tracking-[-0.02em] font-normal text-[#74777A]">
                    Action Pending
                  </span>
                </div>
                <div className="h-[1px] bg-[#46AFB8] w-full" />
              </div>
              <p className="max-w-[620px] text-[16px] leading-[21.37px] tracking-[-0.02em] font-normal text-[#1D163D]">
                You have an{' '}
                <span className="font-medium">unfinished solution / process task awaiting</span>{' '}
                your input.
                <br />
                Let's review what's pending and decide the next move.
              </p>
            </div>
            <div>
              <button className="bg-[#46AFB8] hover:bg-[#3A9DA5] text-white h-[32px] px-[16px] rounded-[8px] flex items-center gap-[6px] font-medium transition-colors text-[12px] leading-[16px]">
                Continue with Agent
                <IoChevronForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Calendar Widget — stretches to match Action Pending height */}
          <div className="bg-white border border-[#DFE7E8] rounded-[8px] p-2 sm:p-3 md:p-4 flex flex-col justify-between">
            <div className="flex items-center gap-1 sm:gap-2 mb-2 sm:mb-4 font-medium">
              <CalendarIcon className="w-4 h-4 sm:w-5 sm:h-5 text-accent-teal shrink-0" />
              <span className="text-[12px] sm:text-[14px] md:text-[16px] leading-[21.37px] tracking-[-0.02em] font-normal text-[#1D163D] truncate">
                January 2026
              </span>
            </div>
            <div className="h-[1px] bg-[#DFE7E8] mb-2 sm:mb-4" />
            <div className="flex justify-between items-center gap-1 sm:gap-2">
              <button className="w-6 h-6 sm:w-8 sm:h-8 md:w-10 md:h-10 flex items-center justify-center border border-[#DFE7E8] rounded-[6px] sm:rounded-[8px] hover:bg-white/50 shrink-0 text-[10px] sm:text-[12px] md:text-base">
                &lt;
              </button>
              <div className="flex-1 mx-1 sm:mx-2 md:mx-4 lg:mx-8 min-w-0 overflow-hidden">
                {/* Show 4 days when in tab, 7 days when full screen */}
                <div className={`grid ${inTab ? 'grid-cols-4' : 'grid-cols-7'} text-center gap-0.5 sm:gap-1 md:gap-1.5`}>
                  {/* Day data */}
                  {inTab ? (
                    // Show only 4 days when in tab
                    <>
                      <div className="min-w-0 px-0.5">
                        <p className="text-[8px] sm:text-[10px] md:text-helper text-text-secondary truncate leading-tight">Mon</p>
                        <p className="text-[12px] sm:text-[14px] md:text-[16px] lg:text-[20px] leading-[1.2] font-normal text-[#2A254B] mt-0.5">05</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-[8px] sm:text-[10px] md:text-helper text-text-secondary truncate leading-tight">Tue</p>
                        <p className="text-[12px] sm:text-[14px] md:text-[16px] lg:text-[20px] leading-[1.2] font-normal text-[#2A254B] mt-0.5">06</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-[8px] sm:text-[10px] md:text-helper text-text-secondary truncate leading-tight">Wed</p>
                        <p className="text-[12px] sm:text-[14px] md:text-[16px] lg:text-[20px] leading-[1.2] font-normal text-[#2A254B] mt-0.5">07</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-[8px] sm:text-[10px] md:text-helper text-[#1D163D] font-semibold truncate leading-tight">Thu</p>
                        <p className="text-[12px] sm:text-[14px] md:text-[16px] lg:text-[20px] leading-[1.2] font-semibold text-[#2A254B] mt-0.5">08</p>
                      </div>
                    </>
                  ) : (
                    // Show all 7 days when full screen
                    <>
                      <div className="min-w-0 px-0.5">
                        <p className="text-helper text-text-secondary truncate leading-tight">Sun</p>
                        <p className="text-[20px] leading-[1.2] font-normal text-[#74777A] mt-0.5">04</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-helper text-text-secondary truncate leading-tight">Mon</p>
                        <p className="text-[20px] leading-[1.2] font-normal text-[#2A254B] mt-0.5">05</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-helper text-text-secondary truncate leading-tight">Tue</p>
                        <p className="text-[20px] leading-[1.2] font-normal text-[#2A254B] mt-0.5">06</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-helper text-text-secondary truncate leading-tight">Wed</p>
                        <p className="text-[20px] leading-[1.2] font-normal text-[#2A254B] mt-0.5">07</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-helper text-[#1D163D] font-semibold truncate leading-tight">Thu</p>
                        <p className="text-[20px] leading-[1.2] font-semibold text-[#2A254B] mt-0.5">08</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-helper text-text-secondary truncate leading-tight">Fri</p>
                        <p className="text-[20px] leading-[1.2] font-normal text-[#2A254B] mt-0.5">23</p>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <p className="text-helper text-text-secondary truncate leading-tight">Sat</p>
                        <p className="text-[20px] leading-[1.2] font-normal text-[#74777A] mt-0.5">23</p>
                      </div>
                    </>
                  )}
                </div>
                <div className="relative mt-2 sm:mt-4 h-[1px] bg-[#DFE7E8]">
                  <div className={`absolute top-[-1px] ${inTab ? 'left-[50%]' : 'left-[64.2857%]'} -translate-x-1/2 h-[3px] w-[24px] sm:w-[32px] md:w-[42px] rounded-full bg-gradient-to-r from-[#46AFB8] to-[#D5A12E]`} />
                </div>
              </div>
              <button className="w-6 h-6 sm:w-8 sm:h-8 md:w-10 md:h-10 flex items-center justify-center border border-[#DFE7E8] rounded-[6px] sm:rounded-[8px] hover:bg-white/50 shrink-0 text-[10px] sm:text-[12px] md:text-base">
                &gt;
              </button>
            </div>
            <div className="mb-5" />
            <div className="border border-[#46AFB8] rounded-[16px] px-5 py-4 flex justify-between items-center">
              <div>
                <p className="text-[12px] leading-[21.37px] tracking-[-0.02em] font-normal text-[#74777A]">
                  Today's Schedule
                </p>
                <p className="text-[14px] leading-[21.37px] tracking-[-0.02em] font-normal text-[#1D163D]">
                  4 meetings, 2 calls
                </p>
              </div>
              <div className="text-text-secondary cursor-pointer hover:text-text-primary">
                <IoEyeOutline size={18} />
              </div>
            </div>
          </div>
        </div>

        {/* Row 2+: Metrics, Opportunities/Tasks + Priorities/Marketplace */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 md:gap-3">
          {/* Left 2/3 */}
          <div className="lg:col-span-2 flex flex-col gap-2 md:gap-3">
            {/* Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 md:gap-3">
              <div className="bg-white border border-[#DFE7E8] rounded-[8px] p-4">
                <div className="flex items-start justify-between mb-1">
                  <p className="text-body-sm text-text-secondary">Revenue Target</p>
                  <CheckCircleIcon className="w-5 h-5 text-accent-teal shrink-0" />
                </div>
                <p className="text-h3 font-semibold mb-2">
                  $24M <span className="text-body-md text-text-secondary font-normal">/ $40M</span>
                </p>
                <div className="border-t border-[#DFE7E8] my-2" />
                <div className="flex items-center text-[#27D590] text-body-sm font-medium gap-1">
                  <TrendUpIcon className="w-4 h-2" /> +12%
                </div>
              </div>
              <div className="bg-white border border-[#DFE7E8] rounded-[8px] p-4">
                <div className="flex items-start justify-between mb-1">
                  <p className="text-body-sm text-text-secondary">Active Deals</p>
                  <CheckCircleIcon className="w-5 h-5 text-accent-teal shrink-0" />
                </div>
                <p className="text-h3 font-semibold mb-2">
                  18 <span className="text-body-md text-text-secondary font-normal">/ 25</span>
                </p>
                <div className="border-t border-[#DFE7E8] my-2" />
                <div className="flex items-center text-[#27D590] text-body-sm font-medium gap-1">
                  <TrendUpIcon className="w-4 h-2" /> +8%
                </div>
              </div>
              <div className="bg-white border border-[#DFE7E8] rounded-[8px] p-4">
                <div className="flex items-start justify-between mb-1">
                  <p className="text-body-sm text-text-secondary">Win Rate</p>
                  <CheckCircleIcon className="w-5 h-5 text-accent-teal shrink-0" />
                </div>
                <p className="text-h3 font-semibold mb-2">
                  68% <span className="text-body-md text-text-secondary font-normal">/ 75%</span>
                </p>
                <div className="border-t border-[#DFE7E8] my-2" />
                <div className="flex items-center text-[#FB7C7C] text-body-sm font-medium gap-1">
                  <TrendDownIcon className="w-4 h-2" /> -3%
                </div>
              </div>
              <div className="bg-white border border-[#DFE7E8] rounded-[8px] p-4">
                <div className="flex items-start justify-between mb-1">
                  <p className="text-body-sm text-text-secondary">Avg Deal Size</p>
                  <CheckCircleIcon className="w-5 h-5 text-accent-teal shrink-0" />
                </div>
                <p className="text-h3 font-semibold mb-2">
                  $8M <span className="text-body-md text-text-secondary font-normal">/ $10M</span>
                </p>
                <div className="border-t border-[#DFE7E8] my-2" />
                <div className="flex items-center text-[#27D590] text-body-sm font-medium gap-1">
                  <TrendUpIcon className="w-4 h-2" /> +15%
                </div>
              </div>
            </div>

            {/* Active Opportunities and Key Tasks */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-3">
              {/* Active Opportunities */}
              <div className="bg-white border border-border-default rounded-xl p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <BuildingIcon className="w-5 h-5 text-accent-teal" /> Active Opportunities
                </h3>
                <div className="space-y-3">
                  {[
                    {
                      id: 'N',
                      name: 'Nike',
                      type: 'Retail',
                      val: '$1.2M',
                      status: 'Proposal',
                      pct: 65,
                    },
                    {
                      id: 'U',
                      name: 'Unilever',
                      type: 'CPG',
                      val: '$1.2M',
                      status: 'Negotiation',
                      pct: 55,
                    },
                    {
                      id: 'G',
                      name: 'Google',
                      type: 'Technology',
                      val: '$1.2M',
                      status: 'Discovery',
                      pct: 44,
                    },
                    {
                      id: 'D',
                      name: 'Disney',
                      type: 'Media',
                      val: '$1.2M',
                      status: 'Qualification',
                      pct: 23,
                    },
                  ].map((opp) => (
                    <div
                      key={opp.name}
                      className="bg-white border border-[#DFE7E8] rounded-[12px] px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-[6px] bg-[#EEF5F5] flex items-center justify-center font-medium text-[#2A254B]">
                          {opp.id}
                        </div>
                        <div>
                          <p className="font-medium text-body-sm text-[#2A254B]">
                            {opp.name}{' '}
                            <span className="text-[#74777A] font-normal">• {opp.type}</span>
                          </p>
                          <p className="text-helper text-[#74777A]">{opp.val}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-helper border border-[#DFE7E8] rounded-full px-3 py-1 text-[#74777A] bg-white">
                          {opp.status}
                        </span>
                        <ProgressRing value={opp.pct} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Key Tasks */}
              <div className="bg-white border border-border-default rounded-xl p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <CheckCircleIcon className="w-4 h-4 text-accent-teal" /> Key Tasks
                </h3>
                <div className="space-y-2">
                  <div className="border border-border-default rounded-lg p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-medium text-body-sm text-text-primary">
                        Complete competitive analysis
                      </p>
                      <span className="text-helper text-[#D5A12E] flex items-center gap-1">
                        <SparkleIcon className="w-2.5 h-2.5" /> In-Progress
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-helper text-text-secondary">
                      <span className="flex items-center gap-1">
                        <BuildingIcon className="w-3.5 h-3.5 text-text-secondary" /> Nike Strategy
                      </span>
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="w-3.5 h-3.5" /> Today
                      </span>
                    </div>
                  </div>
                  <div className="border border-border-default rounded-lg p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-medium text-body-sm text-text-primary">
                        Update pricing model
                      </p>
                      <span className="text-helper text-[#A0A3A8] flex items-center gap-1">
                        <SparkleIcon className="w-2.5 h-2.5" /> Yet to Start
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-helper text-text-secondary">
                      <span className="flex items-center gap-1">
                        <BuildingIcon className="w-3.5 h-3.5 text-text-secondary" /> Unilever RFP
                      </span>
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="w-3.5 h-3.5" /> Tomorrow
                      </span>
                    </div>
                  </div>
                  <div className="border border-border-default rounded-lg p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-medium text-body-sm text-text-primary">
                        Schedule stakeholder meeting
                      </p>
                      <span className="text-helper text-[#A0A3A8] flex items-center gap-1">
                        <SparkleIcon className="w-2.5 h-2.5" /> Yet to Start
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-helper text-text-secondary">
                      <span className="flex items-center gap-1">
                        <BuildingIcon className="w-3.5 h-3.5 text-text-secondary" /> Google Cloud
                      </span>
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="w-3.5 h-3.5" /> Jan 20, 2026
                      </span>
                    </div>
                  </div>
                  <div className="border border-border-default rounded-lg p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-medium text-body-sm text-text-primary">
                        Finalize SOW document
                      </p>
                      <span className="text-helper text-[#27D590] flex items-center gap-1">
                        <SparkleIcon className="w-2.5 h-2.5" /> Completed
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-helper text-text-secondary">
                      <span className="flex items-center gap-1">
                        <BuildingIcon className="w-3.5 h-3.5 text-text-secondary" /> Nike Strategy
                      </span>
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="w-3.5 h-3.5" /> Jan 26, 2026
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right 1/3 */}
          <div className="flex flex-col gap-2 md:gap-3">
            {/* Today's Priorities */}
            <div className="bg-white border border-border-default rounded-xl p-4 flex flex-col">
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-semibold flex items-center gap-2">
                  <TargetIcon className="w-5 h-5 text-accent-teal" /> Today's Priorities{' '}
                  <span className="bg-bg-muted text-helper px-2 py-0.5 rounded-full ml-1 text-text-secondary">
                    14
                  </span>
                </h3>
                <a
                  href="#"
                  className="text-body-sm font-semibold text-[#1D163D] hover:text-text-primary flex items-center"
                >
                  View all <IoChevronForward />
                </a>
              </div>
              <div className="space-y-2">
                {[
                  {
                    task: 'Prepare Nike proposal deck',
                    priority: 'High',
                    color: 'text-[#FB7C7C]',
                    client: 'Nike',
                    time: '2:00 PM',
                  },
                  {
                    task: 'Follow up on Unilever RFP',
                    priority: 'Medium',
                    color: 'text-[#D5A12E]',
                    client: 'Unilever',
                    time: '3:00 PM',
                  },
                  {
                    task: 'Review Disney contract terms',
                    priority: 'High',
                    color: 'text-[#FB7C7C]',
                    client: 'Disney Corporation',
                    time: '6:00 PM',
                  },
                  {
                    task: 'Review Disney contract terms',
                    priority: 'High',
                    color: 'text-[#FB7C7C]',
                    client: 'Disney Corporation',
                    time: '6:00 PM',
                  },
                ].map((item, idx) => (
                  <div key={idx} className="border border-border-default rounded-lg p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <p className="font-medium text-body-sm">{item.task}</p>
                      <span className={`text-helper flex items-center gap-1 ${item.color}`}>
                        <SparkleIcon className="w-2.5 h-2.5" /> {item.priority}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-helper text-text-secondary">
                      <span className="flex items-center gap-1">
                        <BuildingIcon className="w-3.5 h-3.5 text-text-secondary" /> {item.client}
                      </span>
                      <span className="flex items-center gap-1">
                        <IoTimeOutline /> {item.time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Marketplace Mini Widget */}
            <div className="bg-white border border-border-default rounded-xl p-4">
              <div className="flex justify-between items-center mb-3">
                <h3 className="font-semibold flex items-center gap-2">
                  <GridIcon className="w-4 h-4 text-accent-teal" /> Marketplace
                </h3>
                <a
                  href="#"
                  className="text-body-sm font-semibold text-[#1D163D] hover:text-text-primary flex items-center"
                >
                  View all <IoChevronForward />
                </a>
              </div>
              <div className="flex gap-4">
                <div className="border border-border-default rounded-lg p-4 flex-1 text-center">
                  <p className="font-semibold text-h4 mb-1">250+</p>
                  <p className="text-helper text-text-secondary">AI Agents</p>
                </div>
                <div className="border border-border-default rounded-lg p-4 flex-1 text-center">
                  <p className="font-semibold text-h4 mb-1">20+</p>
                  <p className="text-helper text-text-secondary">Industries</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MarketplaceDashboard;
