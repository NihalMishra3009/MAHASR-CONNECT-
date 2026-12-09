import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  DefaultTheme,
  NavigationContainer,
  useNavigation,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InAppAlertBanner } from '../components/InAppAlertBanner';
import { useApp } from '../context/AppContext';
import { BookingConfirmationScreen } from '../screens/BookingConfirmationScreen';
import { CoachSeatSelectionScreen } from '../screens/CoachSeatSelectionScreen';
import { HomePlannerScreen } from '../screens/HomePlannerScreen';
import { LiveJourneyScreen } from '../screens/LiveJourneyScreen';
import { MyTicketsScreen } from '../screens/MyTicketsScreen';
import { NotificationCentreScreen } from '../screens/NotificationCentreScreen';
import { PlatformBoardingScreen } from '../screens/PlatformBoardingScreen';
import { ProfileSettingsScreen } from '../screens/ProfileSettingsScreen';
import { QrTicketScreen } from '../screens/QrTicketScreen';
import { SplashOnboardingScreen } from '../screens/SplashOnboardingScreen';
import { StationNavigationScreen } from '../screens/StationNavigationScreen';
import { TrainDetailsScreen } from '../screens/TrainDetailsScreen';
import { TrainSearchResultsScreen } from '../screens/TrainSearchResultsScreen';
import { COLORS } from '../theme/tokens';
import { MainTabParamList, RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const MahsrDarkTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: COLORS.bg,
    card: COLORS.bgSecondary,
    text: COLORS.textPrimary,
    border: COLORS.border,
    primary: COLORS.primary,
    notification: COLORS.error,
  },
};

const MainTabsNavigator: React.FC = () => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.bgSecondary,
          borderTopColor: COLORS.border,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarActiveTintColor: COLORS.accent,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarIcon: ({ color, size, focused }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';
          if (route.name === 'HomeTab') iconName = focused ? 'compass' : 'compass-outline';
          if (route.name === 'TicketsTab') iconName = focused ? 'ticket' : 'ticket-outline';
          if (route.name === 'StationTab') iconName = focused ? 'map' : 'map-outline';
          if (route.name === 'JourneyTab') iconName = focused ? 'flash' : 'flash-outline';
          if (route.name === 'ProfileTab') iconName = focused ? 'person' : 'person-outline';
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="HomeTab" component={HomePlannerScreen} options={{ title: t('tabs.plan') }} />
      <Tab.Screen name="TicketsTab" component={MyTicketsScreen} options={{ title: t('tabs.tickets') }} />
      <Tab.Screen name="StationTab" component={StationNavigationScreen} options={{ title: t('tabs.station') }} />
      <Tab.Screen name="JourneyTab" component={LiveJourneyScreen} options={{ title: t('tabs.live') }} />
      <Tab.Screen name="ProfileTab" component={ProfileSettingsScreen} options={{ title: t('tabs.profile') }} />
    </Tab.Navigator>
  );
};

const BannerOverlay: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return <InAppAlertBanner onPress={() => navigation.navigate('NotificationCentre')} />;
};

export const AppNavigator: React.FC = () => {
  const { token, isHydrating, justBoardedBookingId, clearJustBoarded } = useApp();
  const navigationRef = useNavigationContainerRef<RootStackParamList>();

  // Automatically activate Live Journey Mode when operator QR scan transitions passenger to ONBOARD
  useEffect(() => {
    if (!token || isHydrating || !justBoardedBookingId) return;
    if (navigationRef.isReady()) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      navigationRef.navigate('MainTabs', { screen: 'JourneyTab' });
      clearJustBoarded();
    }
  }, [token, isHydrating, justBoardedBookingId, clearJustBoarded, navigationRef]);

  return (
    <NavigationContainer ref={navigationRef} theme={MahsrDarkTheme}>
      <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: COLORS.bg },
          }}
        >
          {!token || isHydrating ? (
            <Stack.Screen
              name="SplashOnboarding"
              component={SplashOnboardingScreen}
              options={{ animation: 'fade' }}
            />
          ) : (
            <>
              <Stack.Screen name="MainTabs" component={MainTabsNavigator} />
              <Stack.Screen name="TrainSearchResults" component={TrainSearchResultsScreen} />
              <Stack.Screen name="TrainDetails" component={TrainDetailsScreen} />
              <Stack.Screen name="CoachSeatSelection" component={CoachSeatSelectionScreen} />
              <Stack.Screen name="BookingConfirmation" component={BookingConfirmationScreen} />
              <Stack.Screen name="QrTicket" component={QrTicketScreen} />
              <Stack.Screen name="PlatformBoarding" component={PlatformBoardingScreen} />
              <Stack.Screen name="NotificationCentre" component={NotificationCentreScreen} />
            </>
          )}
        </Stack.Navigator>
        {token ? <BannerOverlay /> : null}
      </View>
    </NavigationContainer>
  );
};
