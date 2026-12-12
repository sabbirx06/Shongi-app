export function installedAndroidVersion(userAgent: string, hasBridge: boolean) {
  const version = /(?:^|\s)ShongiAndroid\/(\d+)(?:\s|$)/.exec(userAgent);
  // The first published APK provides the bridge and has version code 1.
  return version ? Number(version[1]) : hasBridge ? 1 : undefined;
}

export function updateDownload(installed: number, release: unknown) {
  if (!release || typeof release !== 'object') return;
  const { versionCode, downloadUrl } = release as { versionCode?: number; downloadUrl?: string };
  if (typeof versionCode !== 'number' || !Number.isInteger(versionCode) || versionCode <= installed ||
      typeof downloadUrl !== 'string' ||
      !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/releases\/download\/v\d+\.\d+\.\d+-test\.\d+\/shongi\.apk$/.test(downloadUrl)) return;
  return downloadUrl;
}

const dialog = globalThis.document?.querySelector<HTMLDialogElement>('#android-update');
const installed = dialog && installedAndroidVersion(navigator.userAgent, 'ShongiAndroid' in window);
if (dialog && installed) {
  let offered = false;
  const check = async () => {
    if (offered || document.hidden) return;
    try {
      const response = await fetch('./android-update.json', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return;
      const url = updateDownload(installed, await response.json());
      if (!url || offered || document.hidden || document.querySelector('dialog[open]')) return;
      const link = dialog.querySelector('a')!;
      link.href = url;
      const english = document.documentElement.lang === 'en';
      if (english) {
        for (const element of dialog.querySelectorAll<HTMLElement>('[data-en]')) element.textContent = element.dataset.en!;
      }
      if (navigator.userAgent.includes(' ShongiInAppUpdate')) {
        link.textContent = english ? 'Install update' : 'আপডেট ইনস্টল করুন';
      }
      dialog.showModal();
      offered = true;
    } catch { /* Opening Shongi still works offline. */ }
  };
  document.addEventListener('visibilitychange', () => void check());
  void check();
}
