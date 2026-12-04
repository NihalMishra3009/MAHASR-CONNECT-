import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { AppInput } from '../components/AppInput';
import { useApp } from '../context/AppContext';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { LanguageCode } from '../types/models';

const LANGUAGES: Array<{ code: LanguageCode; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'EN' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
];

export const SplashOnboardingScreen: React.FC = () => {
  const { isHydrating, language, setLanguage, signIn, register, continueAsGuest } = useApp();
  const [showSplash, setShowSplash] = useState(true);
  const [mode, setMode] = useState<'welcome' | 'login' | 'register'>('welcome');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Animated splash train streak
  const trainX = useSharedValue(-120);
  const logoOpacity = useSharedValue(0);
  const logoScale = useSharedValue(0.92);

  useEffect(() => {
    logoOpacity.value = withTiming(1, { duration: 480 });
    logoScale.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) });
    trainX.value = withRepeat(
      withSequence(
        withTiming(260, { duration: 1100, easing: Easing.inOut(Easing.cubic) }),
        withTiming(-120, { duration: 0 })
      ),
      -1,
      false
    );

    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 1500);
    return () => clearTimeout(timer);
  }, [logoOpacity, logoScale, trainX]);

  const trainStreakStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: trainX.value }],
  }));

  const logoAnimStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const handleGuest = async () => {
    setError(null);
    setLoading(true);
    try {
      await continueAsGuest('Guest Passenger', language);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoUser = async () => {
    setError(null);
    setLoading(true);
    try {
      await signIn('aarav.mehta@mahsr-demo.in', 'DemoPass@2026');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'register' && fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await signIn(email.trim(), password);
      } else {
        await register({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          phone: phone.trim() || undefined,
          preferredLanguage: language,
        });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (showSplash || isHydrating) {
    return (
      <View style={styles.splashContainer}>
        <Animated.View style={[styles.splashLogoWrap, logoAnimStyle]}>
          <View style={styles.emblem}>
            <Ionicons name="flash" size={32} color={COLORS.bg} />
          </View>
          <Text style={styles.splashBrand}>MAHSR CONNECT</Text>
          <Text style={styles.splashSub}>Mumbai – Ahmedabad High-Speed Rail</Text>

          <View style={styles.trackContainer}>
            <View style={styles.trackBase} />
            <Animated.View style={[styles.trainPulse, trainStreakStyle]} />
          </View>
          <Text style={styles.splashStatus}>Initializing 508 km Corridor…</Text>
        </Animated.View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeIn.duration(400)} style={styles.heroWrap}>
            <Image
              source={require('../../assets/images/bullet-train-hero.jpg')}
              style={styles.heroImage}
              contentFit="cover"
              transition={300}
            />
            <LinearGradient
              colors={['rgba(9,14,22,0.1)', 'rgba(9,14,22,0.85)', COLORS.bg]}
              style={styles.heroGradient}
            />
            <View style={styles.heroOverlay}>
              <View style={styles.corridorPill}>
                <View style={styles.corridorDot} />
                <Text style={styles.corridorPillText}>12 STATIONS • 320 KM/H</Text>
              </View>
              <Text style={styles.heroTitle}>MAHSR Connect</Text>
              <Text style={styles.heroDesc}>
                Plan, book, navigate stations, board & track your Mumbai–Ahmedabad bullet train journey in real time.
              </Text>
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(100).duration(360)} style={styles.section}>
            <Text style={styles.sectionLabel}>Preferred Language</Text>
            <View style={styles.langRow}>
              {LANGUAGES.map((item) => {
                const active = language === item.code;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => void setLanguage(item.code)}
                    style={[styles.langChip, active && styles.langChipActive]}
                  >
                    <Text style={[styles.langNative, active && styles.langTextActive]}>
                      {item.native}
                    </Text>
                    <Text style={styles.langSub}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>

          {mode === 'welcome' ? (
            <Animated.View entering={FadeInDown.delay(160).duration(360)} style={styles.actionsWrap}>
              <AppButton
                title="Continue as Guest Passenger"
                onPress={handleGuest}
                loading={loading}
                icon={<Ionicons name="compass-outline" size={18} color={COLORS.bg} />}
              />
              <AppButton
                title="Quick Demo Sign-In (Aarav Mehta)"
                variant="secondary"
                onPress={handleDemoUser}
                loading={loading}
                icon={<Ionicons name="sparkles-outline" size={18} color={COLORS.accent} />}
              />
              <View style={styles.authSplitRow}>
                <AppButton
                  title="Sign In"
                  variant="ghost"
                  onPress={() => {
                    setError(null);
                    setMode('login');
                  }}
                  style={styles.flex}
                />
                <AppButton
                  title="Create Account"
                  variant="ghost"
                  onPress={() => {
                    setError(null);
                    setMode('register');
                  }}
                  style={styles.flex}
                />
              </View>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
            </Animated.View>
          ) : (
            <Animated.View entering={FadeInDown.duration(260)}>
              <AppCard style={styles.authCard}>
                <View style={styles.authHeader}>
                  <Text style={styles.authTitle}>
                    {mode === 'login' ? 'Passenger Sign In' : 'Create Passenger Profile'}
                  </Text>
                  <Pressable onPress={() => setMode('welcome')}>
                    <Text style={styles.linkText}>Back</Text>
                  </Pressable>
                </View>

                {mode === 'register' ? (
                  <>
                    <AppInput
                      label="Full Name"
                      placeholder="e.g. Aarav Mehta"
                      value={fullName}
                      onChangeText={setFullName}
                    />
                    <AppInput
                      label="Mobile Number (Optional)"
                      placeholder="+91 98201 00000"
                      keyboardType="phone-pad"
                      value={phone}
                      onChangeText={setPhone}
                    />
                  </>
                ) : null}

                <AppInput
                  label="Email Address"
                  placeholder="passenger@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                />
                <AppInput
                  label="Password"
                  placeholder="Minimum 6 characters"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <AppButton
                  title={mode === 'login' ? 'Sign In & Continue' : 'Register & Continue'}
                  onPress={handleSubmit}
                  loading={loading}
                />
              </AppCard>
            </Animated.View>
          )}

          <Text style={styles.disclaimer}>
            Illustrative passenger prototype exclusively for Mumbai–Ahmedabad High-Speed Rail (MAHSR).
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  flex: {
    flex: 1,
  },
  splashContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xxl,
  },
  splashLogoWrap: {
    alignItems: 'center',
    width: '100%',
  },
  emblem: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
  },
  splashBrand: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: COLORS.textPrimary,
  },
  splashSub: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  trackContainer: {
    width: 240,
    height: 4,
    backgroundColor: COLORS.bgSecondary,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: SPACING.xxl,
  },
  trackBase: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.border,
  },
  trainPulse: {
    width: 90,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.accent,
  },
  splashStatus: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    marginTop: SPACING.md,
  },
  scrollContent: {
    paddingBottom: SPACING.xxxl,
    gap: SPACING.xl,
  },
  heroWrap: {
    height: 290,
    position: 'relative',
    justifyContent: 'flex-end',
  },
  heroImage: {
    ...StyleSheet.absoluteFill,
  },
  heroGradient: {
    ...StyleSheet.absoluteFill,
  },
  heroOverlay: {
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  corridorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  corridorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.accent,
  },
  corridorPillText: {
    ...TYPOGRAPHY.micro,
    color: COLORS.accent,
  },
  heroTitle: {
    ...TYPOGRAPHY.hero,
    color: COLORS.textPrimary,
  },
  heroDesc: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  section: {
    paddingHorizontal: SPACING.xl,
    gap: SPACING.sm,
  },
  sectionLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  langRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  langChip: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.sm + 2,
    alignItems: 'center',
    gap: 2,
  },
  langChipActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.elevated,
  },
  langNative: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  langTextActive: {
    color: COLORS.accent,
  },
  langSub: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  actionsWrap: {
    paddingHorizontal: SPACING.xl,
    gap: SPACING.md,
  },
  authSplitRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  authCard: {
    marginHorizontal: SPACING.xl,
    gap: SPACING.md,
  },
  authHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  authTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  linkText: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.accent,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
  },
  disclaimer: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingHorizontal: SPACING.xxl,
  },
});
