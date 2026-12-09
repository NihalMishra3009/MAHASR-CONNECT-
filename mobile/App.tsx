import './src/i18n';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LaunchSplashOverlay } from './src/components/LaunchSplashOverlay';
import { AppProvider } from './src/context/AppContext';
import { AppNavigator } from './src/navigation/AppNavigator';
import { COLORS } from './src/theme/tokens';
import { configurePaymentNotificationChannel } from './src/services/paymentNotifications';
import { runFirstLaunchPermissionOnboarding } from './src/services/permissionOnboarding';

void SplashScreen.preventAutoHideAsync();

export default function App() {
  useEffect(() => {
    void SplashScreen.hideAsync();
    void configurePaymentNotificationChannel();
    const timer = setTimeout(() => {
      void runFirstLaunchPermissionOnboarding();
    }, 900);
    return () => clearTimeout(timer);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <SafeAreaProvider>
        <AppProvider>
          <StatusBar style="dark" />
          <AppNavigator />
          <LaunchSplashOverlay />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
