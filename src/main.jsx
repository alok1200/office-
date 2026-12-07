import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    let controlled = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!controlled) {
        controlled = true;
        return;
      }
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (reg.waiting) {
          window.dispatchEvent(new CustomEvent('knooviq-sw-update', { detail: reg }));
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(new CustomEvent('knooviq-sw-update', { detail: reg }));
            }
          });
        });

        // Register Background Sync when connectivity returns
        if ('sync' in reg) {
          window.addEventListener('online', () => {
            reg.sync.register('knooviq-sync').catch(() => {});
          });
        }

        // Register Periodic Background Sync where supported and permitted
        if ('periodicSync' in reg && navigator.permissions) {
          navigator.permissions
            .query({ name: 'periodic-background-sync' })
            .then((status) => {
              if (status.state === 'granted') {
                return reg.periodicSync.register('knooviq-periodic-sync', {
                  minInterval: 12 * 60 * 60 * 1000,
                });
              }
              return undefined;
            })
            .catch(() => {});
        }
      })
      .catch(() => {});

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && (event.data.type === 'KNOOVIQ_SYNC' || event.data.type === 'KNOOVIQ_PERIODIC_SYNC')) {
        window.dispatchEvent(new CustomEvent('knooviq-pwa-sync', { detail: event.data }));
      }
    });
  });
}
