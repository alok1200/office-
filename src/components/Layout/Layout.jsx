import React, { useEffect, useState } from 'react';
import { Sidebar } from './Sidebar';
import { useAuth } from '../../context/AuthContext';
import { Header } from './Header';
import {
  LayoutDashboard,
  Calendar,
  MessageSquare,
  Bell,
  User,
  Users,
  Wallet,
  Shield,
} from 'lucide-react';

export function Layout({ currentTab, setTab, children }) {
  const { isHR, isSuperAdmin } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mobileTabs = isSuperAdmin
    ? [
        { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
        { id: 'admin-approvals', label: 'Approvals', icon: Shield },
        { id: 'hr-employees', label: 'Team', icon: Users },
        { id: 'payroll-dashboard', label: 'Payroll', icon: Wallet },
        { id: 'calendar', label: 'Calendar', icon: Calendar },
      ]
    : isHR
    ? [
        { id: 'hr-dashboard', label: 'Home', icon: LayoutDashboard },
        { id: 'hr-employees', label: 'Team', icon: Users },
        { id: 'payroll-dashboard', label: 'Payroll', icon: Wallet },
        { id: 'calendar', label: 'Calendar', icon: Calendar },
        { id: 'profile', label: 'Profile', icon: User },
      ]
    : [
        { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
        { id: 'calendar', label: 'Calendar', icon: Calendar },
        { id: 'responses', label: 'Responses', icon: MessageSquare },
        { id: 'notifications', label: 'Alerts', icon: Bell },
        { id: 'profile', label: 'Profile', icon: User },
      ];

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEscape = (event) => { if (event.key === 'Escape') setMobileMenuOpen(false); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEscape);
    return () => { window.removeEventListener('keydown', handleEscape); document.body.style.overflow = previousOverflow; };
  }, [mobileMenuOpen]);

  return (
    <div className={`${isSuperAdmin ? 'sa-portal' : ''} app-shell`}>
      {/* Desktop Sidebar */}
      <div className="hidden md:flex shrink-0">
        <Sidebar currentTab={currentTab} setTab={setTab} />
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10">
            <Sidebar
              currentTab={currentTab}
              setTab={(tab) => {
                setTab(tab);
                setMobileMenuOpen(false);
              }}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="app-main flex flex-col min-h-screen">
        <Header
          onToggleMobileMenu={() => setMobileMenuOpen(!mobileMenuOpen)}
          setTab={setTab}
        />
        <main className="app-content flex-1 pb-24 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile PWA Bottom Navigation Bar */}
      <nav aria-label="Mobile quick navigation" className="mobile-bottom-nav md:hidden">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`mobile-bottom-nav-item ${active ? 'is-active' : ''}`}
            >
              <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
