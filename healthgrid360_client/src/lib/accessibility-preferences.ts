import { useMemo, useSyncExternalStore } from "react";

export type AccessibilityPreferences = {
  isSoundEnabled: boolean;
  isSpeechEnabled: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
};

export const defaultAccessibilityPreferences: AccessibilityPreferences = {
  isSoundEnabled: false,
  isSpeechEnabled: false,
  highContrast: false,
  reducedMotion: false,
};

const storageKey = "healthgrid360:accessibility-preferences";
const preferencesEvent = "healthgrid360:accessibility-preferences-updated";
const defaultSnapshot = JSON.stringify(defaultAccessibilityPreferences);

function parsePreferences(value: string): AccessibilityPreferences {
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) {
      return defaultAccessibilityPreferences;
    }

    return {
      isSoundEnabled:
        "isSoundEnabled" in parsed && parsed.isSoundEnabled === true,
      isSpeechEnabled:
        "isSpeechEnabled" in parsed && parsed.isSpeechEnabled === true,
      highContrast: "highContrast" in parsed && parsed.highContrast === true,
      reducedMotion: "reducedMotion" in parsed && parsed.reducedMotion === true,
    };
  } catch {
    return defaultAccessibilityPreferences;
  }
}

function getSnapshot() {
  try {
    return window.localStorage.getItem(storageKey) ?? defaultSnapshot;
  } catch {
    return defaultSnapshot;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(preferencesEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(preferencesEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useAccessibilityPreferences() {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => defaultSnapshot,
  );
  return useMemo(() => parsePreferences(snapshot), [snapshot]);
}

export function storeAccessibilityPreferences(
  preferences: AccessibilityPreferences,
) {
  window.localStorage.setItem(storageKey, JSON.stringify(preferences));
  window.dispatchEvent(new Event(preferencesEvent));
}
