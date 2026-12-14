import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { SESSION_TOKEN_KEY, USER_INFO_KEY } from "@/constants/oauth";

export type User = {
  id: number;
  openId: string;
  name: string | null;
  email: string | null;
  loginMethod: string | null;
  lastSignedIn: Date;
};

const authStateListeners = new Set<() => void>();
const GUEST_CREDENTIALS_KEY = "school-class-admin-guest-credentials";

export type GuestCredentials = { username: string; password: string };

export function subscribeAuthState(listener: () => void) {
  authStateListeners.add(listener);
  return () => { authStateListeners.delete(listener); };
}

export function notifyAuthStateChanged() {
  authStateListeners.forEach((listener) => listener());
}

export async function getSessionToken(): Promise<string | null> {
  try {
    if (Platform.OS === "web") return window.localStorage.getItem(SESSION_TOKEN_KEY);

    // Use SecureStore for native
    console.log("[Auth] Getting session token...");
    const token = await SecureStore.getItemAsync(SESSION_TOKEN_KEY);
    console.log(
      "[Auth] Session token retrieved from SecureStore:",
      token ? `present (${token.substring(0, 20)}...)` : "missing",
    );
    return token;
  } catch (error) {
    console.error("[Auth] Failed to get session token:", error);
    return null;
  }
}

export async function setSessionToken(token: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      window.localStorage.setItem(SESSION_TOKEN_KEY, token);
      return;
    }

    // Use SecureStore for native
    console.log("[Auth] Setting session token...", token.substring(0, 20) + "...");
    await SecureStore.setItemAsync(SESSION_TOKEN_KEY, token);
    console.log("[Auth] Session token stored in SecureStore successfully");
  } catch (error) {
    console.error("[Auth] Failed to set session token:", error);
    throw error;
  }
}

export async function removeSessionToken(): Promise<void> {
  try {
    if (Platform.OS === "web") {
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
      return;
    }

    // Use SecureStore for native
    console.log("[Auth] Removing session token...");
    await SecureStore.deleteItemAsync(SESSION_TOKEN_KEY);
    console.log("[Auth] Session token removed from SecureStore successfully");
  } catch (error) {
    console.error("[Auth] Failed to remove session token:", error);
  }
}

export async function getUserInfo(): Promise<User | null> {
  try {
    console.log("[Auth] Getting user info...");

    let info: string | null = null;
    if (Platform.OS === "web") {
      // Use localStorage for web
      info = window.localStorage.getItem(USER_INFO_KEY);
    } else {
      // Use SecureStore for native
      info = await SecureStore.getItemAsync(USER_INFO_KEY);
    }

    if (!info) {
      console.log("[Auth] No user info found");
      return null;
    }
    const user = JSON.parse(info);
    console.log("[Auth] User info retrieved:", user);
    return user;
  } catch (error) {
    console.error("[Auth] Failed to get user info:", error);
    return null;
  }
}

export async function setUserInfo(user: User): Promise<void> {
  try {
    console.log("[Auth] Setting user info...", user);

    if (Platform.OS === "web") {
      // Use localStorage for web
      window.localStorage.setItem(USER_INFO_KEY, JSON.stringify(user));
      console.log("[Auth] User info stored in localStorage successfully");
      notifyAuthStateChanged();
      return;
    }

    // Use SecureStore for native
    await SecureStore.setItemAsync(USER_INFO_KEY, JSON.stringify(user));
    notifyAuthStateChanged();
    console.log("[Auth] User info stored in SecureStore successfully");
  } catch (error) {
    console.error("[Auth] Failed to set user info:", error);
  }
}

export async function clearUserInfo(): Promise<void> {
  try {
    if (Platform.OS === "web") {
      // Use localStorage for web
      window.localStorage.removeItem(USER_INFO_KEY);
      notifyAuthStateChanged();
      return;
    }

    // Use SecureStore for native
    await SecureStore.deleteItemAsync(USER_INFO_KEY);
    notifyAuthStateChanged();
  } catch (error) {
    console.error("[Auth] Failed to clear user info:", error);
  }
}

export async function getGuestCredentials(): Promise<GuestCredentials | null> {
  try {
    const value = Platform.OS === "web"
      ? window.localStorage.getItem(GUEST_CREDENTIALS_KEY)
      : await SecureStore.getItemAsync(GUEST_CREDENTIALS_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<GuestCredentials>;
    return typeof parsed.username === "string" && typeof parsed.password === "string"
      ? { username: parsed.username, password: parsed.password }
      : null;
  } catch {
    return null;
  }
}

export async function setGuestCredentials(credentials: GuestCredentials): Promise<void> {
  const value = JSON.stringify(credentials);
  if (Platform.OS === "web") window.localStorage.setItem(GUEST_CREDENTIALS_KEY, value);
  else await SecureStore.setItemAsync(GUEST_CREDENTIALS_KEY, value);
}

export async function clearGuestCredentials(): Promise<void> {
  if (Platform.OS === "web") window.localStorage.removeItem(GUEST_CREDENTIALS_KEY);
  else await SecureStore.deleteItemAsync(GUEST_CREDENTIALS_KEY);
}
