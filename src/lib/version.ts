import { useEffect, useState } from 'react';

export const APP_VERSION = __APP_VERSION__;
export const APP_BUILT_AT = __APP_BUILT_AT__;

export interface DeployedVersion {
  version: string;
  builtAt?: string;
}

/** A build time in the phone's own language and time zone, e.g. "2 Dec 2026, 23:10". */
export function formatBuildTime(iso: string | undefined, locale?: string): string {
  const d = iso ? new Date(iso) : undefined;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Fetch the version of the app currently deployed, bypassing every cache. */
export async function deployedVersion(): Promise<DeployedVersion | undefined> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return undefined;
    const v = (await res.json()) as { version?: unknown; builtAt?: unknown };
    if (typeof v.version !== 'string') return undefined;
    return { version: v.version, builtAt: typeof v.builtAt === 'string' ? v.builtAt : undefined };
  } catch {
    return undefined; // offline
  }
}

export function isNewer(deployed: string | undefined, running: string): boolean {
  return !!deployed && deployed !== running;
}

const CHECK_EVERY_MS = 30 * 60 * 1000;

/** The newer deployed version, once there is one. */
export function useUpdateAvailable(): DeployedVersion | undefined {
  const [available, setAvailable] = useState<DeployedVersion>();
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState === 'hidden') return;
      const deployed = await deployedVersion();
      if (deployed && isNewer(deployed.version, APP_VERSION) && !stopped) setAvailable(deployed);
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
