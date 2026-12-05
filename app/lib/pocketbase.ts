import PocketBase from 'pocketbase';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UsernameStorage } from '@/utils/usernameStorage';

export const pb = new PocketBase('https://atom.pockethost.io/');

const AUTH_KEY = 'auth_data';

// Check if SecureStore is available (not available on web)
const isSecureStoreAvailable = Platform.OS !== 'web';

// Add these functions to handle auth state persistence
export async function saveAuthData(authData: any) {
  try {
    const data = JSON.stringify(authData);
    if (isSecureStoreAvailable) {
      await SecureStore.setItemAsync(AUTH_KEY, data);
    } else {
      await AsyncStorage.setItem(AUTH_KEY, data);
    }
  } catch (error) {
    console.error('Error saving auth data:', error);
  }
}

/**
 * The app has no accounts any more: everyone plays under a name kept on the
 * phone. A sign-in saved by an older version is turned into that name (unless
 * the player already has one) and then forgotten, so nobody is stuck with an
 * account name they can't change.
 */
export async function loadAuthData() {
  try {
    const authDataString = isSecureStoreAvailable
      ? await SecureStore.getItemAsync(AUTH_KEY)
      : await AsyncStorage.getItem(AUTH_KEY);
    if (!authDataString) return;

    const username = JSON.parse(authDataString)?.model?.username;
    if (typeof username === 'string' && username && !(await UsernameStorage.getUsername())) {
      await UsernameStorage.setUsername(username);
    }
    await clearAuthData();
  } catch (error) {
    console.error('Error loading auth data:', error);
  }
}

export async function clearAuthData() {
  try {
    if (isSecureStoreAvailable) {
      await SecureStore.deleteItemAsync(AUTH_KEY);
    } else {
      await AsyncStorage.removeItem(AUTH_KEY);
    }
  } catch (error) {
    console.error('Error clearing auth data:', error);
  }
}

// Add default export for expo-router compatibility
export default pb; 