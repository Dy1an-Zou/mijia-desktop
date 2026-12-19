import {isTauri} from '@tauri-apps/api/core';
import {getCurrentWindow} from '@tauri-apps/api/window';

export type Appearance = 'light' | 'dark' | 'system';

export function selectAppearance(mode:Appearance):void {
  window.dispatchEvent(new CustomEvent('appearance-select',{detail:mode}));
}

let nativeQueue = Promise.resolve();

function syncNativeAppearance(): void {
  const root = document.documentElement;
  const theme = root.dataset.theme==='dark'?'dark':'light';
  const mode = root.dataset.appearance==='system'?null:theme;
  // Serialize native updates; theme changes never call App.render.
  nativeQueue = nativeQueue.catch(() => {}).then(async () => {
    if (root.dataset.theme !== theme || (root.dataset.appearance==='system') !== (mode===null)) return;
    const native = getCurrentWindow();
    await native.setTheme(mode);
    await native.setBackgroundColor(theme === 'dark' ? '#1d1d1b' : '#f3f1ec');
  }).catch(error => console.warn('Native appearance update failed', error));
}
if(typeof window!=='undefined'&&isTauri()){
  window.addEventListener('appearance-change',syncNativeAppearance);
  syncNativeAppearance();
}

export async function showThemedWindow(): Promise<void> {
  if (!isTauri()) return;
  try { await nativeQueue; } finally { await getCurrentWindow().show(); }
}
