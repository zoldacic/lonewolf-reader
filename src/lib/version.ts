import { useEffect, useState } from 'react';

export const APP_VERSION = __APP_VERSION__;

/** Fetch the version of the app currently deployed, bypassing every cache. */
export async function deployedVersion(): Promise<string | undefined> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return undefined;
    const v = (await res.json()) as { version?: unknown };
    return typeof v.version === 'string' ? v.version : undefined;
  } catch {
    return undefined; // offline
  }
}

export function isNewer(deployed: string | undefined, running: string): boolean {
  return !!deployed && deployed !== running;
}

const CHECK_EVERY_MS = 30 * 60 * 1000;

/** True once a newer version than the running one has been deployed. */
export function useUpdateAvailable(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState === 'hidden') return;
      if (isNewer(await deployedVersion(), APP_VERSION) && !stopped) setAvailable(true);
    };
    void check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    // Phones keep installed apps in memory for days: check whenever it comes back to the front.
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return available;
}

/** Load the new version. Progress and books are kept (they live outside the app's code). */
export async function applyUpdate(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
  } catch {
    // Reloading still fetches the new page: the service worker loads pages network-first.
  }
  location.reload();
}
