import React, { useEffect, useState } from 'react';
import { Download, Smartphone } from 'lucide-react';

export function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [apkAvailable, setApkAvailable] = useState(false);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone) {
      setInstalled(true);
      return;
    }
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    fetch('/api/app-download/status')
      .then((r) => r.json())
      .then((data) => {
        if (data?.apkAvailable) setApkAvailable(true);
      })
      .catch(() => {});
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (installed) return null;

  const isIos =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !window.MSStream;

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice.catch(() => {});
      setDeferredPrompt(null);
      return;
    }
    setShowIosHelp((v) => !v);
  };

  return (
    <div className="mt-5 p-3.5 rounded-xl border border-blue-200 bg-blue-50/40 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
        <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
        <span>Get KNOOVIQ Mobile App (Android &amp; iOS)</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {apkAvailable && (
          <a
            href="/downloads/knooviq-attendance.apk"
            download="knooviq-attendance.apk"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            <span>Download Android APK</span>
          </a>
        )}
        <button
          type="button"
          onClick={handleInstallPwa}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-600 bg-white text-blue-700 text-xs font-bold hover:bg-blue-50"
        >
          <Download className="w-3.5 h-3.5 text-blue-600" />
          <span>{isIos ? 'Install on iPhone / iPad' : 'Install App on Phone'}</span>
        </button>
      </div>
      {showIosHelp && (
        <p className="text-[11px] text-slate-700 leading-relaxed">
          {isIos
            ? 'On iPhone/iPad: tap the Share button in Safari/Chrome, then tap "Add to Home Screen" to install KNOOVIQ like a native app.'
            : 'In Chrome on Android: tap the 3-dot menu (⋮) and choose "Install app" or "Add to Home screen".'}
        </p>
      )}
    </div>
  );
}
