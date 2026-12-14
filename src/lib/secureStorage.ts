// src/lib/secureStorage.ts
/**
 * Adaptador de almacenamiento seguro de sesión para Supabase Auth (SEG-07).
 * - En móvil nativo (iOS/Android): usa `expo-secure-store` si está disponible en el runtime
 *   (con respaldo seguro a AsyncStorage si el valor excede el límite de 2 KB de SecureStore
 *   o el módulo nativo no está enlazado).
 * - En Expo Web / Node: evita fallos en SSR/test y utiliza almacenamiento de sesión/web.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

interface SecureStoreLike {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
}

const memoryFallback = new Map<string, string>();

function isWebRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.document !== 'undefined';
}

function getNativeSecureStore(): SecureStoreLike | null {
  if (isWebRuntime()) return null;
  try {
    // Carga dinámica opcional para no romper Expo Web ni Node Test Runner
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-secure-store') as Partial<SecureStoreLike>;
    if (
      typeof mod?.getItemAsync === 'function' &&
      typeof mod?.setItemAsync === 'function' &&
      typeof mod?.deleteItemAsync === 'function'
    ) {
      return mod as SecureStoreLike;
    }
  } catch {
    // Fallback a AsyncStorage cuando expo-secure-store no está instalado en el runtime
  }
  return null;
}

export const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    const nativeStore = getNativeSecureStore();
    if (nativeStore) {
      try {
        const val = await nativeStore.getItemAsync(key);
        if (val !== null) return val;
      } catch {
        // Fallback abajo
      }
    }
    try {
      return await AsyncStorage.getItem(key);
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    const nativeStore = getNativeSecureStore();
    if (nativeStore && value.length <= 2000) {
      try {
        await nativeStore.setItemAsync(key, value);
        return;
      } catch {
        // Fallback abajo
      }
    }
    try {
      await AsyncStorage.setItem(key, value);
    } catch {
      memoryFallback.set(key, value);
    }
  },

  async removeItem(key: string): Promise<void> {
    const nativeStore = getNativeSecureStore();
    if (nativeStore) {
      try {
        await nativeStore.deleteItemAsync(key);
      } catch {
        // Continuar limpieza
      }
    }
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      memoryFallback.delete(key);
    }
  },
};
