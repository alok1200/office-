import React, { useEffect, useState } from 'react';
import { Bell, RefreshCw, WifiOff, X } from 'lucide-react';

export function PwaRuntime() {
  const [offline, setOffline] = useState(false);
  const [updateReg, setUpdateReg] = useState(null);
  const [liveToast, setLiveToast] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setOffline(navigator.onLine === false);
    let toastTimer = null;

    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    const onUpdate = (e) => setUpdateReg(e.detail || true);
    const onLiveNotification = (e) => {
      if (!e.detail) return;
      setLiveToast(e.detail);
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => setLiveToast(null), 7000);
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('knooviq-sw-update', onUpdate);
    window.addEventListener('knooviq-live-notification', onLiveNotification);
    return () => {
      if (toastTimer) clearTimeout(toastTimer);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('knooviq-sw-update', onUpdate);
      window.removeEventListener('knooviq-live-notification', onLiveNotification);
    };
  }, []);

  const applyUpdate = () => {
    if (updateReg?.waiting) {
      updateReg.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  };

  if (!offline && !updateReg && !liveToast) return null;

  return (
    <>
      {(offline || updateReg) && (
        <div className="fixed top-0 inset-x-0 z-[90] flex flex-col">
          {offline && (
            <div role="status" className="bg-amber-600 text-white text-xs font-bold px-4 py-2 flex items-center justify-center gap-2 shadow-sm">
              <WifiOff className="w-3.5 h-3.5 text-white shrink-0" />
              <span>You are offline. Reconnect to record attendance or load live data.</span>
            </div>
          )}
          {updateReg && (
            <div role="status" className="bg-blue-600 text-white text-xs font-bold px-4 py-2 flex items-center justify-center gap-3 shadow-sm">
              <span>A new version of KNOOVIQ Attendance is ready.</span>
              <button
                type="button"
                onClick={applyUpdate}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-blue-700 font-extrabold text-[11px]"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Update Now</span>
              </button>
            </div>
          )}
        </div>
      )}

      {liveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[95] rounded-2xl border border-blue-200 bg-white p-3.5 shadow-xl flex items-start gap-3"
        >
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Bell className="w-4 h-4 text-blue-600" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold text-blue-950 leading-snug">{liveToast.title}</p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{liveToast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setLiveToast(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
}
