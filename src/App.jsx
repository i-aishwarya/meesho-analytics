import React, { useState } from 'react';
import { useAppContext } from './state/AppContext.jsx';

import UploadReports from './pages/UploadReports.jsx';
import OrderClassification from './pages/OrderClassification.jsx';
import ExpenseManagement from './pages/ExpenseManagement.jsx';
import PaymentClassification from './pages/PaymentClassification.jsx';
import ProfitLoss from './pages/ProfitLoss.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ReportsExport from './pages/ReportsExport.jsx';

const NAV_ITEMS = [
  { id: 'upload',   label: 'Upload Reports',      icon: '📂', step: 1 },
  { id: 'orders',   label: 'Order Classification', icon: '📦', step: 2 },
  { id: 'expenses', label: 'Expenses',             icon: '💰', step: 3 },
  { id: 'payments', label: 'Payments',             icon: '💳', step: 4 },
  { id: 'pl',       label: 'Profit & Loss',        icon: '📊', step: 5 },
  { id: 'dash',     label: 'Dashboard',            icon: '🏠', step: 6 },
  { id: 'export',   label: 'Export',               icon: '📤', step: 7 },
];

function PageContent({ page }) {
  switch (page) {
    case 'upload':   return <UploadReports />;
    case 'orders':   return <OrderClassification />;
    case 'expenses': return <ExpenseManagement />;
    case 'payments': return <PaymentClassification />;
    case 'pl':       return <ProfitLoss />;
    case 'dash':     return <Dashboard />;
    case 'export':   return <ReportsExport />;
    default:         return <Dashboard />;
  }
}

export default function App() {
  const [page, setPage] = useState('upload');
  const [theme, setTheme] = useState(() => (
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'
  ));
  const { state } = useAppContext();
  const hasOrders = state.joinedOrders.length > 0;

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nextTheme);
    setTheme(nextTheme);
    try {
      window.localStorage.setItem('theme', nextTheme);
    } catch (error) {
      console.error('Unable to save the theme preference.', error);
    }
  };

  return (
    <div className="app-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="logo-mark">M</div>
          <div className="logo-text">
            <span className="logo-title">Meesho</span>
            <span className="logo-sub">Profit Calculator</span>
          </div>
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-pressed={theme === 'light'}
          >
            {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const isLocked = item.id !== 'upload' && !hasOrders;
            const isActive = page === item.id;
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                className={`nav-item ${isActive ? 'active' : ''} ${isLocked ? 'locked' : ''}`}
                onClick={() => !isLocked && setPage(item.id)}
                title={isLocked ? 'Upload reports first' : item.label}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
                <span className="nav-step">{item.step}</span>
                {isLocked && <span className="nav-lock">🔒</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {hasOrders && (
            <div className="data-summary">
              <div className="ds-row">
                <span>Orders</span>
                <strong>{state.joinedOrders.length.toLocaleString('en-IN')}</strong>
              </div>
              {state.payments.length > 0 && (
                <div className="ds-row">
                  <span>Payments</span>
                  <strong>{state.payments.length.toLocaleString('en-IN')}</strong>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content">
        {state.errors.length > 0 && (
          <div className="global-errors">
            {state.errors.map((e, i) => (
              <div key={i} className="error-banner">⚠️ {e}</div>
            ))}
          </div>
        )}
        <PageContent page={page} />
      </main>
    </div>
  );
}
