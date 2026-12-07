export async function getCurrentPushSubscription() {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

export async function waitForPushRegistration() {
  let timeout;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('The app is still preparing notifications. Reload and try again.')), 8000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
