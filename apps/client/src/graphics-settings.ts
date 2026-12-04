import {useEffect,useState} from 'react';
import {parseSettings,type GraphicsSettings} from '../../../packages/game-core/src/exploration.ts';

const storageKey = 'er.graphics.v1';
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const settingsEvent = 'er:graphics-settings';

export function loadGraphicsSettings() {
 const reduced = window.matchMedia(reducedMotionQuery).matches;
 try {
  return parseSettings(JSON.parse(window.localStorage.getItem(storageKey) ?? 'null'), reduced);
 } catch {
  return parseSettings(null, reduced);
 }
}

export function saveGraphicsSettings(settings: GraphicsSettings) {
 try {
  window.localStorage.setItem(storageKey, JSON.stringify(settings));
 } catch {
  // Apply a same-tab preference even when persistent storage is unavailable.
 }
 window.dispatchEvent(new CustomEvent<GraphicsSettings>(settingsEvent, {detail:settings}));
}

export function useReducedMotion() {
 const [reduced,setReduced] = useState(() => loadGraphicsSettings().reduced);

 useEffect(() => {
  const media = window.matchMedia(reducedMotionQuery);
  const reread = () => setReduced(loadGraphicsSettings().reduced);
  const storageChanged = (event: StorageEvent) => {
   if (event.key === storageKey || event.key === null) reread();
  };
  const settingsChanged = (event: Event) => {
   setReduced((event as CustomEvent<GraphicsSettings>).detail.reduced);
  };

  media.addEventListener('change', reread);
  window.addEventListener('storage', storageChanged);
  window.addEventListener(settingsEvent, settingsChanged);
  reread();
  return () => {
   media.removeEventListener('change', reread);
   window.removeEventListener('storage', storageChanged);
   window.removeEventListener(settingsEvent, settingsChanged);
  };
 }, []);

 return reduced;
}
