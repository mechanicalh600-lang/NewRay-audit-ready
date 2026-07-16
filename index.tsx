
import React, { Component, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { loadStoredColorTheme, applyColorTheme } from './utils/colorTheme';
import { DEFAULT_COLOR_THEME_ID } from './config/colorThemes';

registerSW({
  immediate: true,
  onOfflineReady() {
    console.log('PWA: offline shell ready');
  },
});

try {
  const savedUser = localStorage.getItem('currentUser');
  const parsed = savedUser ? JSON.parse(savedUser) : null;
  const themeId = parsed?.colorTheme || loadStoredColorTheme(parsed?.id);
  applyColorTheme(themeId || DEFAULT_COLOR_THEME_ID);
  if (parsed?.darkMode) document.documentElement.classList.add('dark');
} catch {
  applyColorTheme(DEFAULT_COLOR_THEME_ID);
}

interface ErrorBoundaryProps {
  children?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: any;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: any): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('Uncaught error in application:', error, errorInfo);
  }

  handleReload = () => {
    // فقط state خطا را پاک می‌کنیم و صفحه را رفرش می‌کنیم؛
    //session و ترجیحات کاربر پاک نمی‌شوند تا دادهٔ فرم در حال تکمیل از بین نرود.
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  handleHardReset = () => {
    // تنها در صورت تایید صریح کاربر کش SW پاک می‌شود (نه session).
    if (caches) {
      caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '20px', fontFamily: 'sans-serif', textAlign: 'center', direction: 'rtl', minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f9fafb' }}>
          <div style={{ padding: '40px', background: 'white', borderRadius: '24px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', maxWidth: '500px' }}>
            <h1 style={{ color: '#800020', marginBottom: '16px', fontSize: '24px', fontWeight: 'bold' }}>متاسفانه خطایی رخ داده است</h1>
            <p style={{ marginBottom: '24px', color: '#4b5563', lineHeight: '1.6' }}>احتمالاً به دلیل بروزرسانی سیستم یا کش قدیدی، مشکلی در اجرای برنامه به وجود آمده است. نشست کاربری شما حفظ می‌شود.</p>

            <details style={{ marginBottom: '24px', textAlign: 'left', direction: 'ltr' }}>
              <summary style={{ cursor: 'pointer', color: '#6b7280', fontSize: '12px' }}>جزئیات خطا</summary>
              <div style={{
                marginTop: '8px',
                padding: '12px',
                background: '#fee2e2',
                color: '#991b1b',
                borderRadius: '12px',
                overflow: 'auto',
                maxHeight: '150px',
                fontSize: '11px',
                fontFamily: 'monospace',
              }}>
                {this.state.error?.toString()}
              </div>
            </details>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                onClick={this.handleReload}
                style={{
                  padding: '14px 28px',
                  backgroundColor: '#800020',
                  color: 'white',
                  border: 'none',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  fontSize: '15px',
                }}
              >
                تلاش مجدد
              </button>
              <button
                onClick={this.handleHardReset}
                style={{
                  padding: '14px 28px',
                  backgroundColor: '#f3f4f6',
                  color: '#374151',
                  border: '1px solid #d1d5db',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  fontSize: '15px',
                }}
              >
                پاکسازی کش و رفرش
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (this as any).props.children || null;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Failed to find the root element');

const root = createRoot(rootElement);
root.render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
