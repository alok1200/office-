import React, { useEffect, useState } from 'react';
import { Bell, Calendar, FileText, X } from 'lucide-react';
import { DashboardHeader, DashboardShortcut, dashboardDate } from '../components/Dashboard/DashboardElements';
import { PersonalAttendance } from '../components/Employee/PersonalAttendance';
import { EmployeeNotificationSettings } from '../components/Employee/EmployeeNotificationSettings';
import { SuperAdminDashboard } from '../components/SuperAdmin/SuperAdminDashboard';
import { useAuth } from '../context/AuthContext';
import { HRDashboardPage } from './HRDashboardPage';

const ACTION_PROMPTS = {
  'check-in': 'Good morning! Use the Check In button below to mark your attendance.',
  break: "It's break time! Use the Start Break button below to update your break status.",
  'break-complete': 'Your break is over! Please use the End Break button below to resume work.',
  'check-out': 'Shift ending soon — use the Check Out button below to complete your workday.',
};

export function DashboardPage({ setTab }) {
  const { isHR, isSuperAdmin } = useAuth();
  const [actionPrompt, setActionPrompt] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const action = new URLSearchParams(window.location.search).get('action');
    if (action && ACTION_PROMPTS[action]) {
      setActionPrompt(ACTION_PROMPTS[action]);
    }
  }, []);

  if (isSuperAdmin) return <SuperAdminDashboard setTab={setTab} />;
  if (isHR) return <HRDashboardPage setTab={setTab} />;

  return (
    <div className="dashboard-page">
      <DashboardHeader title="Today’s attendance" context={dashboardDate()} description="Shift hours · 11:00 AM–8:00 PM IST" />
      {actionPrompt && (
        <div role="status" className="rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs font-bold text-blue-950 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>{actionPrompt}</span>
          </span>
          <button type="button" onClick={() => setActionPrompt('')} aria-label="Dismiss reminder" className="p-1 text-blue-700 hover:bg-blue-100 rounded-lg">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <PersonalAttendance />
      <EmployeeNotificationSettings />
      <section className="dashboard-section" aria-labelledby="workday-shortcuts">
        <h2 id="workday-shortcuts" className="dashboard-section-title">Your workday</h2>
        <div className="dashboard-shortcuts">
          <DashboardShortcut icon={Calendar} title="My attendance calendar" description="Review monthly attendance and past punches." onClick={() => setTab('calendar')} />
          <DashboardShortcut icon={FileText} tone="indigo" title="My requests" description="Submit or track leave, WFH, and attendance corrections." onClick={() => setTab('my-requests')} />
        </div>
      </section>
    </div>
  );
}
