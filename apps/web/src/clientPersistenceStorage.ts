import { ClientSettingsSchema, type ClientSettings } from "@t3tools/contracts/settings";
import { SavedClientSettings } from "@t3tools/shared/clientSettingsFile";

import { getLocalStorageItem, setLocalStorageItem } from "./hooks/useLocalStorage";

const CLIENT_SETTINGS_STORAGE_KEY = "t3code:client-settings:v1";
const PROJECT_RAIL_ENABLED_STORAGE_KEY = "t3code:project-rail-enabled:v1";

function hasWindow(): boolean {
  return typeof window !== "undefined";
}

export function readBrowserClientSettings(): ClientSettings | null {
  if (!hasWindow()) {
    return null;
  }

  return getLocalStorageItem(CLIENT_SETTINGS_STORAGE_KEY, SavedClientSettings);
}

export function writeBrowserClientSettings(settings: ClientSettings): void {
  if (!hasWindow()) {
    return;
  }

  setLocalStorageItem(CLIENT_SETTINGS_STORAGE_KEY, settings, ClientSettingsSchema);
}

/**
 * The official desktop app drops settings it doesn't know, so when the rail runs there as a
 * custom frontend, its on/off choice is kept in the window's own storage.
 */
export function restoreProjectRailEnabled(settings: ClientSettings): ClientSettings {
  const saved = window.localStorage.getItem(PROJECT_RAIL_ENABLED_STORAGE_KEY);
  return saved === null ? settings : { ...settings, sidebarProjectRailEnabled: saved === "true" };
}

export function saveProjectRailEnabled(settings: ClientSettings): void {
  window.localStorage.setItem(
    PROJECT_RAIL_ENABLED_STORAGE_KEY,
    String(settings.sidebarProjectRailEnabled),
  );
}

/** Storage events fire only for other tabs' writes; a null key means storage was cleared. */
export function subscribeBrowserClientSettingsWrites(onChange: () => void): () => void {
  if (!hasWindow()) {
    return () => undefined;
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === CLIENT_SETTINGS_STORAGE_KEY || event.key === null) {
      onChange();
    }
  };
  const target = window;
  target.addEventListener("storage", handleStorage);
  return () => target.removeEventListener("storage", handleStorage);
}
