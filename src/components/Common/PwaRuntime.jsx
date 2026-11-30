import React, { useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

export function PwaRuntime() {
  const [offline, setOffline] = useState(false);
  const [updateReg, setUpdateReg] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setOffline(navigator.onLine === false);

    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    const onUpdate = (e) => setUpdateReg(e.detail || true);

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('knooviq-sw-update', onUpdate);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('knooviq-sw-update', onUpdate);
    };
  }, []);

  const applyUpdate = () => {
    if (updateReg?.waiting) {
      updateReg.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  };

  if (!offline && !updateReg) return null;

  return (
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
  );
}
