import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "school-class-admin-active-workspace";
let activeWorkspaceKey: string | null = null;
const listeners = new Set<(key: string | null) => void>();

export async function loadActiveWorkspaceKey() {
  activeWorkspaceKey = await AsyncStorage.getItem(STORAGE_KEY);
  return activeWorkspaceKey;
}

export function getActiveWorkspaceKey() {
  return activeWorkspaceKey;
}

export async function setActiveWorkspaceKey(key: string | null) {
  activeWorkspaceKey = key;
  if (key) await AsyncStorage.setItem(STORAGE_KEY, key);
  else await AsyncStorage.removeItem(STORAGE_KEY);
  listeners.forEach((listener) => listener(key));
}

export function subscribeActiveWorkspace(listener: (key: string | null) => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
