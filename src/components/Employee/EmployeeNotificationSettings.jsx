import React, { useEffect, useState } from 'react';
import { Bell, BellOff, CheckCircle2, Clock, AlertCircle, Smartphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { getCurrentPushSubscription, waitForPushRegistration } from '../../services/pwaNotifications';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function EmployeeNotificationSettings() {
  const { role, currentUserId } = useAuth();
  const [prefs, setPrefs] = useState({
    enabled: true,
    check_in_reminder: true,
    break_reminder: true,
    check_out_reminder: true,
    active_subscriptions: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [permission, setPermission] = useState('default');
  const [subscribedOnDevice, setSubscribedOnDevice] = useState(false);
  const [device, setDevice] = useState(null);
  const [preparingDevice, setPreparingDevice] = useState(true);
  const [deviceRetry, setDeviceRetry] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (role !== 'EMPLOYEE') return undefined;
    let active = true;
    const supported =
      typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      window.isSecureContext;
    setPushSupported(supported);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }

    api
      .getEmployeeNotificationPreferences()
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          setPrefs(res.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    const updatePermission = () => setPermission(Notification.permission);
    const prepareDevice = async () => {
      setPreparingDevice(true);
      try {
        const [registration, keyRes] = await Promise.all([
          waitForPushRegistration(), api.getEmployeeVapidPublicKey(),
        ]);
        if (!keyRes.success || !keyRes.data?.publicKey) throw new Error(keyRes.error || 'Could not load push server key.');
        const applicationServerKey = urlBase64ToUint8Array(keyRes.data.publicKey);
        const sub = await registration.pushManager.getSubscription();
        const status = sub && await api.getEmployeePushSubscriptionStatus(sub.endpoint);
        if (active) {
          setDevice({ registration, applicationServerKey, subscription: sub });
          const existingKey = new Uint8Array(sub?.options?.applicationServerKey || []);
          const matchesKey = existingKey.length === applicationServerKey.length && existingKey.every((byte, i) => byte === applicationServerKey[i]);
          setSubscribedOnDevice(Boolean(matchesKey && status?.success && status.data?.active));
        }
      } catch (err) {
        if (active) setError(err.message || 'Could not prepare push alerts.');
      } finally {
        if (active) setPreparingDevice(false);
      }
    };
    if (supported) {
      void prepareDevice();
      window.addEventListener('focus', updatePermission);
      document.addEventListener('visibilitychange', updatePermission);
    }

    return () => {
      active = false;
      window.removeEventListener('focus', updatePermission);
      document.removeEventListener('visibilitychange', updatePermission);
    };
  }, [role, currentUserId, deviceRetry]);

  // Strictly Employee-only component (never shown to HR Admin or Super Admin)
  if (role !== 'EMPLOYEE') return null;

  const togglePref = async (field) => {
    if (saving) return;
    const nextValue = !prefs[field];
    const optimistic = { ...prefs, [field]: nextValue };
    setPrefs(optimistic);
    setSaving(true);
    setError('');
    setStatusMessage('');
    try {
      const res = await api.updateEmployeeNotificationPreferences({ [field]: nextValue });
      if (!res.success) throw new Error(res.error || 'Could not update preference.');
      if (res.data) setPrefs((old) => ({ ...old, ...res.data }));
      setStatusMessage(res.message || 'Notification preference saved.');
    } catch (err) {
      setPrefs(prefs);
      setError(err.message || 'Could not save notification preference.');
    } finally {
      setSaving(false);
    }
  };

  const enablePushOnDevice = async () => {
    if (pushBusy || !device) return;
    setPushBusy(true);
    setError('');
    setStatusMessage('');
    try {
      const { registration, applicationServerKey } = device;
      let sub = device.subscription;
      if (sub) {
        const existingKey = new Uint8Array(sub.options?.applicationServerKey || []);
        if (existingKey.length !== applicationServerKey.length || existingKey.some((byte, i) => byte !== applicationServerKey[i])) {
          await sub.unsubscribe();
          setDevice({ ...device, subscription: null });
          setStatusMessage('The push server key changed. Select Enable Push Alerts again to register this device.');
          return;
        }
      }
      if (!sub) {
        // Safari requires subscription to begin in the click handler before any asynchronous work.
        sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      }
      setPermission(Notification.permission);
      setDevice({ ...device, subscription: sub });

      const saveRes = await api.saveEmployeePushSubscription(sub.toJSON());
      if (!saveRes.success) throw new Error(saveRes.error || 'Could not register push subscription.');

      setSubscribedOnDevice(true);
      setPrefs((old) => ({
        ...old,
        active_subscriptions: saveRes.data?.active_subscriptions ?? Math.max(1, old.active_subscriptions),
      }));
      setStatusMessage('Push alerts enabled on this device. Send a test to check delivery.');
    } catch (err) {
      setPermission(Notification.permission);
      setError(Notification.permission === 'denied'
        ? 'Allow KNOOVIQ notifications in browser or device settings.'
        : err.message || 'Could not enable push notifications on this device.');
    } finally {
      setPushBusy(false);
    }
  };

  const disablePushOnDevice = async () => {
    if (pushBusy || !pushSupported) return;
    setPushBusy(true);
    setError('');
    setStatusMessage('');
    try {
      const sub = await getCurrentPushSubscription();
      if (sub) {
        const res = await api.removeEmployeePushSubscription(sub.endpoint);
        if (!res.success) throw new Error(res.error || 'Could not disable push alerts.');
        await sub.unsubscribe().catch(() => {});
      }
      setDevice(old => old && { ...old, subscription: null });
      setSubscribedOnDevice(false);
      setPrefs((old) => ({ ...old, active_subscriptions: Math.max(0, old.active_subscriptions - 1) }));
      setStatusMessage('Push alerts disabled for this device.');
    } catch (err) {
      setError(err.message || 'Could not disable push alerts.');
    } finally {
      setPushBusy(false);
    }
  };

  const sendTestPush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    setError('');
    setStatusMessage('');
    try {
      const sub = await getCurrentPushSubscription();
      if (!sub) {
        setSubscribedOnDevice(false);
        throw new Error('Enable push alerts on this device first.');
      }
      const res = await api.sendEmployeeTestPush(sub.endpoint);
      if (!res.success) {
        if (res.status === 404 || res.status === 410) {
          setSubscribedOnDevice(false);
          if (res.status === 410) {
            await sub.unsubscribe().catch(() => {});
            setDevice(old => old && { ...old, subscription: null });
          }
        }
        throw new Error(res.error || 'Could not send the test alert.');
      }
      setStatusMessage(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <section className="dashboard-surface space-y-4" aria-labelledby="employee-reminders-heading">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="employee-reminders-heading" className="text-base font-bold text-blue-950 flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>Daily Attendance Reminders (IST)</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Automatic reminders on working days at 11:00 AM (Check-In), 2:00 PM (Break), and 8:00 PM (Check-Out) if not yet recorded.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-black cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={Boolean(prefs.enabled)}
            disabled={loading || saving}
            onChange={() => togglePref('enabled')}
            className="w-4 h-4 accent-blue-600"
          />
          <span>{prefs.enabled ? 'Reminders Enabled' : 'Reminders Paused'}</span>
        </label>
      </div>

      {/* Individual reminder toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {[
          { key: 'check_in_reminder', time: '11:00 AM', label: 'Check-In Reminder' },
          { key: 'break_reminder', time: '2:00 PM', label: 'Break Reminder' },
          { key: 'check_out_reminder', time: '8:00 PM', label: 'Check-Out Reminder' },
        ].map((item) => (
          <label
            key={item.key}
            className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-xs transition ${
              prefs.enabled && prefs[item.key]
                ? 'border-blue-200 bg-blue-50/40 text-blue-950'
                : 'border-slate-200 bg-white text-slate-500'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
              <span className="truncate">
                <strong className="block font-bold">{item.time}</strong>
                <span>{item.label}</span>
              </span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(prefs[item.key])}
              disabled={loading || saving || !prefs.enabled}
              onChange={() => togglePref(item.key)}
              className="w-4 h-4 accent-blue-600 shrink-0"
            />
          </label>
        ))}
      </div>

      {/* Background Push Device Subscription Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Smartphone className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          {subscribedOnDevice && permission === 'granted' ? (
            <span className="font-semibold text-emerald-700">
              This device is registered for background push alerts.
            </span>
          ) : !pushSupported ? (
            <span>Use HTTPS in a supported browser. On iPhone or iPad, add KNOOVIQ to the Home Screen and open it there.</span>
          ) : permission === 'denied' ? (
            <span className="text-rose-700 font-semibold">
              Notifications are blocked in browser/device settings. Allow them for KNOOVIQ to receive push alerts.
            </span>
          ) : (
            <span>Enable push notifications on this device to receive reminders even when KNOOVIQ is closed.</span>
          )}
        </div>

        {pushSupported && permission !== 'denied' && (
          subscribedOnDevice && permission === 'granted' ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={pushBusy} onClick={sendTestPush} className="ui-button-primary text-xs">
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Send Test Push</span>
              </button>
              <button
                type="button"
                disabled={pushBusy}
                onClick={disablePushOnDevice}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shrink-0"
              >
                <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Disable on Device</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={pushBusy || preparingDevice}
              onClick={device ? enablePushOnDevice : () => { setError(''); setDeviceRetry(retry => retry + 1); }}
              className="ui-button-primary text-xs shrink-0"
            >
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{preparingDevice ? 'Preparing Push Alerts…' : pushBusy ? 'Enabling…' : device ? 'Enable Push Alerts' : 'Retry Push Setup'}</span>
            </button>
          )
        )}
      </div>

      {statusMessage && (
        <p role="status" className="text-xs font-semibold text-blue-800 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-700 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </section>
  );
}
