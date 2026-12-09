import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Alert, Linking, Platform } from 'react-native';

const ONBOARDING_KEY = 'pravaha_permission_onboarding_complete';
let onboardingPromise: Promise<void> | null = null;

export interface DevicePermissionState {
  notificationsGranted: boolean;
  notificationsCanAskAgain: boolean;
  locationGranted: boolean;
  locationCanAskAgain: boolean;
}

export async function getDevicePermissionState(): Promise<DevicePermissionState> {
  const [notif, loc] = await Promise.all([
    Notifications.getPermissionsAsync(),
    Location.getForegroundPermissionsAsync(),
  ]);
  return {
    notificationsGranted: Boolean(notif.granted),
    notificationsCanAskAgain: notif.canAskAgain !== false,
    locationGranted: Boolean(loc.granted),
    locationCanAskAgain: loc.canAskAgain !== false,
  };
}

export async function openDeviceAppSettings(): Promise<void> {
  await Linking.openSettings();
}

export async function requestNotificationPermissionWithRecovery(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;

  if (current.canAskAgain === false) {
    Alert.alert(
      'Notifications are off',
      'Enable notifications in Android Settings to receive payment and boarding alerts.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void openDeviceAppSettings() },
      ]
    );
    return false;
  }

  const response = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });

  if (!response.granted && response.canAskAgain === false) {
    Alert.alert(
      'Notifications are off',
      'You can enable payment and journey alerts later in Android Settings.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void openDeviceAppSettings() },
      ]
    );
  }
  return Boolean(response.granted);
}

export async function requestLocationPermissionWithRecovery(): Promise<boolean> {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) return true;

  if (current.canAskAgain === false) {
    Alert.alert(
      'Location is off',
      'Station navigation will continue without location. You can enable it later in Android Settings.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void openDeviceAppSettings() },
      ]
    );
    return false;
  }

  const response = await Location.requestForegroundPermissionsAsync();
  if (!response.granted && response.canAskAgain === false) {
    Alert.alert(
      'Location is off',
      'Station navigation will continue without location. You can enable it later in Android Settings.',
      [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void openDeviceAppSettings() },
      ]
    );
  }
  return Boolean(response.granted);
}

export function runFirstLaunchPermissionOnboarding(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (onboardingPromise) return onboardingPromise;

  onboardingPromise = (async () => {
    try {
      const complete = await AsyncStorage.getItem(ONBOARDING_KEY);
      if (complete === '1') return;

      const currentNotif = await Notifications.getPermissionsAsync();
      if (!currentNotif.granted && currentNotif.canAskAgain !== false) {
        let allowNotifPrompt = false;
        await new Promise<void>((resolve) => {
          Alert.alert(
            'Enable passenger alerts',
            'PRAVAHA can notify you after confirmed payment and show live journey updates. Android notification permission is optional.',
            [
              { text: 'Not now', style: 'cancel', onPress: () => resolve() },
              {
                text: 'Continue',
                onPress: () => {
                  allowNotifPrompt = true;
                  resolve();
                },
              },
            ],
            { cancelable: true, onDismiss: () => resolve() }
          );
        });

        if (allowNotifPrompt) {
          await requestNotificationPermissionWithRecovery();
        }
      }

      const currentLoc = await Location.getForegroundPermissionsAsync();
      if (!currentLoc.granted && currentLoc.canAskAgain !== false) {
        let allowLocation = false;
        await new Promise<void>((resolve) => {
          Alert.alert(
            'Use location for station navigation',
            'Location is optional and helps PRAVAHA detect nearby stations. Booking and tickets work without it.',
            [
              { text: 'Maybe later', style: 'cancel', onPress: () => resolve() },
              {
                text: 'Allow location',
                onPress: () => {
                  allowLocation = true;
                  resolve();
                },
              },
            ],
            { cancelable: true, onDismiss: () => resolve() }
          );
        });

        if (allowLocation) {
          await requestLocationPermissionWithRecovery();
        }
      }

      await AsyncStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // Never block app launch if permission dialog is interrupted
    }
  })();

  return onboardingPromise;
}
