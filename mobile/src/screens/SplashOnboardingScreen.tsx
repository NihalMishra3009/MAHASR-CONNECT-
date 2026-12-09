import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../components/AppButton';
import { AppInput } from '../components/AppInput';
import { useApp } from '../context/AppContext';
import { LANGUAGE_META } from '../i18n';
import { ApiError } from '../services/apiClient';
import {
  FirebaseGoogleAuthError,
  FirebaseGoogleCancelledError,
  signInWithFirebaseGoogle,
} from '../services/firebaseGoogleAuth';
import {
  FirebasePhoneAuthError,
  PhoneConfirmationHandle,
  sendFirebasePhoneOtp,
  verifyFirebasePhoneOtp,
} from '../services/firebasePhoneAuth';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

type AuthMode = 'welcome' | 'mobile' | 'otp' | 'email' | 'register';

interface CountryOption {
  code: string;
  dial: string;
  name: string;
  flag: string;
}

const COUNTRIES: CountryOption[] = [
  { code: 'IN', dial: '+91', name: 'India', flag: '🇮🇳' },
  { code: 'AE', dial: '+971', name: 'United Arab Emirates', flag: '🇦🇪' },
  { code: 'SG', dial: '+65', name: 'Singapore', flag: '🇸🇬' },
  { code: 'JP', dial: '+81', name: 'Japan', flag: '🇯🇵' },
  { code: 'GB', dial: '+44', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'US', dial: '+1', name: 'United States', flag: '🇺🇸' },
];

export const SplashOnboardingScreen: React.FC = () => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const {
    language,
    setLanguage,
    authenticateWithFirebasePhoneToken,
    authenticateWithFirebaseGoogle,
    signIn,
    register,
    continueAsGuest,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>('welcome');
  const [country, setCountry] = useState<CountryOption>(COUNTRIES[0]);
  const [countryModalOpen, setCountryModalOpen] = useState(false);

  const [mobileDigits, setMobileDigits] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [firebaseConfirmation, setFirebaseConfirmation] =
    useState<PhoneConfirmationHandle | null>(null);
  const [smsNotConfigured, setSmsNotConfigured] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneOptional, setPhoneOptional] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const otpInputsRef = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const cleanedDigits = mobileDigits.replace(/\D/g, '');
  const fullPhoneE164 = `${country.dial}${cleanedDigits}`;

  const validatePhone = (): string | null => {
    if (country.dial === '+91') {
      if (!/^[6-9]\d{9}$/.test(cleanedDigits)) {
        return t('auth.errors.invalidPhoneIndia');
      }
      return null;
    }
    if (cleanedDigits.length < 7 || cleanedDigits.length > 14) {
      return t('auth.errors.invalidPhoneGlobal');
    }
    return null;
  };

  const handleGuest = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await continueAsGuest(undefined, language);
    } catch (e) {
      setError((e as Error).message || t('auth.errors.genericAuthFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const idToken = await signInWithFirebaseGoogle();
      await authenticateWithFirebaseGoogle(idToken);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      if (e instanceof FirebaseGoogleCancelledError) {
        return;
      }
      if (e instanceof FirebaseGoogleAuthError) {
        setError(t(`auth.errors.${e.translationKey}`));
      } else {
        setError((e as Error).message || t('auth.errors.genericAuthFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    setError(null);
    setSmsNotConfigured(false);
    const phoneErr = validatePhone();
    if (phoneErr) {
      setError(phoneErr);
      return;
    }
    if (mode === 'otp' && resendSeconds > 0) {
      return;
    }

    setLoading(true);
    try {
      const confirmation = await sendFirebasePhoneOtp(fullPhoneE164);
      setFirebaseConfirmation(confirmation);
      setOtpDigits(['', '', '', '', '', '']);
      setResendSeconds(60);
      setMode('otp');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      if (e instanceof FirebasePhoneAuthError) {
        if (e.translationKey === 'firebaseTooManyRequests') {
          setResendSeconds((prev) => Math.max(prev, 60));
        }
        setError(t(`auth.errors.${e.translationKey}`));
      } else {
        setError((e as Error).message || t('auth.errors.genericAuthFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const onlyDigits = value.replace(/\D/g, '');
    if (onlyDigits.length > 1) {
      // Handle pasted 6-digit OTP
      const chars = onlyDigits.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      otpInputsRef.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = onlyDigits;
    setOtpDigits(next);
    if (onlyDigits && index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !otpDigits[index] && index > 0) {
      const next = [...otpDigits];
      next[index - 1] = '';
      setOtpDigits(next);
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    const code = otpDigits.join('');
    if (!/^\d{6}$/.test(code)) {
      setError(t('auth.errors.invalidOtp'));
      return;
    }
    if (!firebaseConfirmation) {
      setError(t('auth.errors.firebaseCodeExpired'));
      return;
    }

    setLoading(true);
    try {
      const idToken = await verifyFirebasePhoneOtp(firebaseConfirmation, code);
      await authenticateWithFirebasePhoneToken(idToken);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      if (e instanceof FirebasePhoneAuthError) {
        if (e.translationKey === 'firebaseCodeExpired') {
          setFirebaseConfirmation(null);
        }
        setError(t(`auth.errors.${e.translationKey}`));
      } else if (e instanceof ApiError) {
        if (e.code === 'FIREBASE_TOKEN_EXPIRED' || e.code === 'FIREBASE_TOKEN_REVOKED') {
          setFirebaseConfirmation(null);
        }
        setError(e.message || t('auth.errors.genericAuthFailed'));
      } else {
        setError((e as Error).message || t('auth.errors.genericAuthFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError(t('auth.errors.emptyEmailPassword'));
      return;
    }
    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setError(t('auth.errors.shortName'));
        return;
      }
      if (password.length < 6) {
        setError(t('auth.errors.shortPassword'));
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'email') {
        await signIn(email.trim(), password);
      } else {
        await register({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          phone: phoneOptional.trim() || undefined,
          preferredLanguage: language,
        });
      }
    } catch (e) {
      setError((e as Error).message || t('auth.errors.genericAuthFailed'));
    } finally {
      setLoading(false);
    }
  };

  const renderLanguageSelector = () => (
    <View style={styles.langSection}>
      <Text style={styles.langLabel}>{t('welcome.preferredLanguage')}</Text>
      <View style={styles.langRow}>
        {LANGUAGE_META.map((item) => {
          const active = language === item.code;
          return (
            <Pressable
              key={item.code}
              onPress={() => {
                void Haptics.selectionAsync();
                void setLanguage(item.code);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${item.nativeLabel} (${item.englishLabel})`}
              style={[styles.langChip, active && styles.langChipActive]}
            >
              <Text
                style={[styles.langNative, active && styles.langTextActive]}
                numberOfLines={1}
              >
                {item.nativeLabel}
              </Text>
              <Text style={styles.langSub} numberOfLines={1}>
                {item.englishLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      {/* Full-bleed edge-to-edge portrait bullet train photography */}
      <Image
        source={require('../../assets/images/bullet-train-hero-portrait.jpg')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="center"
        transition={250}
      />

      {/* White photo overlay for crisp foreground legibility */}
      <LinearGradient
        colors={[
          'rgba(255, 255, 255, 0.42)',
          'rgba(255, 255, 255, 0.22)',
          'rgba(255, 255, 255, 0.78)',
          'rgba(255, 255, 255, 0.96)',
        ]}
        locations={[0, 0.34, 0.65, 1]}
        style={StyleSheet.absoluteFill}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top, 20) + SPACING.md,
              paddingBottom: Math.max(insets.bottom, 20) + SPACING.lg,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top Bar */}
          <Animated.View entering={FadeIn.duration(350)} style={styles.topHeader}>
            {mode !== 'welcome' ? (
              <Pressable
                onPress={() => {
                  setError(null);
                  setSmsNotConfigured(false);
                  if (mode === 'otp') {
                    setMode('mobile');
                  } else if (mode === 'register') {
                    setMode('email');
                  } else {
                    setMode('welcome');
                  }
                }}
                style={styles.backPill}
                accessibilityRole="button"
                accessibilityLabel={t('common.goBack')}
              >
                <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
                <Text style={styles.backPillText}>{t('common.back')}</Text>
              </Pressable>
            ) : (
              <View style={styles.corridorPill}>
                <LinearGradient
                  colors={['#7000F5', '#3045EE', '#00CFE8']}
                  locations={[0, 0.5, 1]}
                  start={{ x: 0, y: 0.33 }}
                  end={{ x: 1, y: 0.67 }}
                  pointerEvents="none"
                  style={styles.corridorGradient}
                />
                <View style={styles.corridorDot} />
                <Text style={styles.corridorPillText}>{t('welcome.corridorBadge')}</Text>
              </View>
            )}
          </Animated.View>

          <View style={styles.spacer} />

          {mode === 'welcome' ? (
            <Animated.View entering={FadeInDown.duration(380)} style={styles.bottomDeck}>
              <View style={styles.brandBlock}>
                <Text style={styles.heroTitle}>{t('welcome.title')}</Text>
                <Text style={styles.heroSubtitle}>{t('welcome.subtitle')}</Text>
                <Text style={styles.heroDesc}>{t('welcome.supportingText')}</Text>
              </View>

              {renderLanguageSelector()}

              <View style={styles.actionsWrap}>
                <AppButton
                  title={t('welcome.continueMobile')}
                  onPress={() => {
                    setError(null);
                    setSmsNotConfigured(false);
                    setMode('mobile');
                  }}
                  icon={<Ionicons name="call-outline" size={19} color={COLORS.bg} />}
                />

                <Pressable
                  onPress={() => void handleGoogleSignIn()}
                  disabled={loading}
                  style={({ pressed }) => [
                    styles.guestButton,
                    pressed && styles.guestButtonPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('welcome.continueGoogle')}
                >
                  <Ionicons name="logo-google" size={18} color={COLORS.textPrimary} />
                  <Text style={styles.guestButtonText}>{t('welcome.continueGoogle')}</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleGuest()}
                  disabled={loading}
                  style={({ pressed }) => [
                    styles.guestButton,
                    pressed && styles.guestButtonPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={t('welcome.continueGuest')}
                >
                  <Ionicons name="compass-outline" size={18} color={COLORS.textPrimary} />
                  <Text style={styles.guestButtonText}>{t('welcome.continueGuest')}</Text>
                </Pressable>

                {error ? <Text style={styles.errorText}>{error}</Text> : null}
              </View>

              <Text style={styles.disclaimer}>{t('welcome.disclaimer')}</Text>
            </Animated.View>
          ) : mode === 'mobile' ? (
            <Animated.View entering={FadeInDown.duration(280)} style={styles.authSheet}>
              <Text style={styles.sheetTitle}>{t('auth.mobileTitle')}</Text>
              <Text style={styles.sheetSubtitle}>{t('auth.mobileSubtitle')}</Text>

              <Text style={styles.fieldLabel}>{t('auth.countryLabel')}</Text>
              <Pressable
                onPress={() => setCountryModalOpen(true)}
                style={styles.countryPicker}
                accessibilityRole="button"
                accessibilityLabel={t('auth.selectCountry')}
              >
                <Text style={styles.countryFlag}>{country.flag}</Text>
                <Text style={styles.countryName}>{country.name}</Text>
                <Text style={styles.countryDial}>{country.dial}</Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.textSecondary} />
              </Pressable>

              <Text style={styles.fieldLabel}>{t('auth.mobileLabel')}</Text>
              <View style={styles.phoneInputRow}>
                <View style={styles.dialBadge}>
                  <Text style={styles.dialBadgeText}>{country.dial}</Text>
                </View>
                <TextInput
                  value={mobileDigits}
                  onChangeText={(txt) => {
                    setError(null);
                    setSmsNotConfigured(false);
                    setMobileDigits(txt.replace(/[^\d\s]/g, ''));
                  }}
                  placeholder={t('auth.mobilePlaceholder')}
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="phone-pad"
                  maxLength={15}
                  style={styles.phoneInput}
                  autoFocus
                />
              </View>

              {smsNotConfigured ? (
                <View style={styles.noticeBox}>
                  <View style={styles.noticeHeader}>
                    <Ionicons name="alert-circle" size={18} color={COLORS.warning} />
                    <Text style={styles.noticeTitle}>{t('auth.smsNotConfiguredTitle')}</Text>
                  </View>
                  <Text style={styles.noticeBody}>{t('auth.smsNotConfiguredBody')}</Text>
                </View>
              ) : null}

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <AppButton
                title={t('auth.continueBtn')}
                onPress={() => void handleRequestOtp()}
                loading={loading}
                icon={<Ionicons name="chatbubble-ellipses-outline" size={18} color={COLORS.bg} />}
              />

              <View style={styles.secondaryLinksRow}>
                <Pressable
                  onPress={() => {
                    setError(null);
                    setMode('email');
                  }}
                  style={styles.textLinkBtn}
                >
                  <Text style={styles.linkText}>{t('auth.emailLink')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleGuest()}
                  disabled={loading}
                  style={styles.textLinkBtn}
                >
                  <Text style={styles.mutedLinkText}>{t('welcome.continueGuest')}</Text>
                </Pressable>
              </View>
            </Animated.View>
          ) : mode === 'otp' ? (
            <Animated.View entering={FadeInDown.duration(280)} style={styles.authSheet}>
              <Text style={styles.sheetTitle}>{t('auth.otpTitle')}</Text>
              <Text style={styles.sheetSubtitle}>
                {t('auth.otpSubtitle', { phone: fullPhoneE164 })}
              </Text>

              <Text style={styles.fieldLabel}>{t('auth.otpLabel')}</Text>
              <View style={styles.otpRow}>
                {otpDigits.map((digit, idx) => (
                  <TextInput
                    key={idx}
                    ref={(el) => {
                      otpInputsRef.current[idx] = el;
                    }}
                    value={digit}
                    onChangeText={(val) => handleOtpChange(idx, val)}
                    onKeyPress={({ nativeEvent }) => handleOtpKeyPress(idx, nativeEvent.key)}
                    keyboardType="number-pad"
                    maxLength={6}
                    textContentType="oneTimeCode"
                    autoComplete="sms-otp"
                    style={[styles.otpBox, digit ? styles.otpBoxFilled : null]}
                    selectTextOnFocus
                  />
                ))}
              </View>

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <AppButton
                title={t('auth.otpVerifyBtn')}
                onPress={() => void handleVerifyOtp()}
                loading={loading}
                icon={<Ionicons name="shield-checkmark-outline" size={18} color={COLORS.bg} />}
              />

              <View style={styles.secondaryLinksRow}>
                {resendSeconds > 0 ? (
                  <Text style={styles.countdownText}>
                    {t('auth.otpResendIn', { seconds: resendSeconds })}
                  </Text>
                ) : (
                  <Pressable onPress={() => void handleRequestOtp()} disabled={loading}>
                    <Text style={styles.linkText}>{t('auth.otpResendBtn')}</Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => {
                    setError(null);
                    setFirebaseConfirmation(null);
                    setOtpDigits(['', '', '', '', '', '']);
                    setMode('mobile');
                  }}
                >
                  <Text style={styles.mutedLinkText}>{t('auth.otpChangeNumber')}</Text>
                </Pressable>
              </View>
            </Animated.View>
          ) : (
            <Animated.View entering={FadeInDown.duration(280)} style={styles.authSheet}>
              <Text style={styles.sheetTitle}>
                {mode === 'email' ? t('auth.emailTitle') : t('auth.registerTitle')}
              </Text>

              {mode === 'register' ? (
                <>
                  <AppInput
                    label={t('auth.fullNameLabel')}
                    placeholder={t('auth.fullNamePlaceholder')}
                    value={fullName}
                    onChangeText={setFullName}
                  />
                  <AppInput
                    label={t('auth.phoneOptionalLabel')}
                    placeholder={t('auth.phoneOptionalPlaceholder')}
                    keyboardType="phone-pad"
                    value={phoneOptional}
                    onChangeText={setPhoneOptional}
                  />
                </>
              ) : null}

              <AppInput
                label={t('auth.emailLabel')}
                placeholder={t('auth.emailPlaceholder')}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />

              <AppInput
                label={t('auth.passwordLabel')}
                placeholder={t('auth.passwordPlaceholder')}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <AppButton
                title={mode === 'email' ? t('auth.signInBtn') : t('auth.registerBtn')}
                onPress={() => void handleEmailSubmit()}
                loading={loading}
              />

              <Pressable
                onPress={() => {
                  setError(null);
                  setMode(mode === 'email' ? 'register' : 'email');
                }}
                style={styles.centerLink}
              >
                <Text style={styles.linkText}>
                  {mode === 'email'
                    ? t('auth.switchToRegister')
                    : t('auth.switchToLogin')}
                </Text>
              </Pressable>
            </Animated.View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Country Code Picker Modal */}
      <Modal
        visible={countryModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCountryModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCountryModalOpen(false)}
        >
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>{t('auth.selectCountry')}</Text>
            {COUNTRIES.map((item) => {
              const selected = item.code === country.code;
              return (
                <Pressable
                  key={item.code}
                  onPress={() => {
                    setCountry(item);
                    setCountryModalOpen(false);
                    setError(null);
                  }}
                  style={[styles.countryRow, selected && styles.countryRowActive]}
                >
                  <Text style={styles.countryFlag}>{item.flag}</Text>
                  <Text style={styles.countryRowName}>{item.name}</Text>
                  <Text style={styles.countryDial}>{item.dial}</Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.xl,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  corridorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  corridorGradient: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: RADII.pill,
    opacity: 0.24,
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
    letterSpacing: 1,
  },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  backPillText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  spacer: {
    flex: 1,
    minHeight: 160,
  },
  bottomDeck: {
    gap: SPACING.lg,
  },
  brandBlock: {
    gap: 6,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: COLORS.textPrimary,
  },
  heroSubtitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.accent,
    fontWeight: '600',
  },
  heroDesc: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  langSection: {
    gap: SPACING.xs + 2,
  },
  langLabel: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
  langRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  langChip: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.84)',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    gap: 2,
  },
  langChipActive: {
    borderColor: COLORS.accent,
    backgroundColor: 'rgba(237, 233, 254, 0.16)',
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
    gap: SPACING.md,
  },
  guestButton: {
    minHeight: 48,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
  },
  guestButtonPressed: {
    opacity: 0.85,
  },
  guestButtonText: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  disclaimer: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingHorizontal: SPACING.md,
  },
  authSheet: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  sheetTitle: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
  },
  sheetSubtitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: -6,
  },
  fieldLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginTop: 2,
  },
  countryPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    minHeight: 48,
  },
  countryFlag: {
    fontSize: 18,
  },
  countryName: {
    flex: 1,
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
  countryDial: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.accent,
    fontWeight: '700',
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 52,
    overflow: 'hidden',
  },
  dialBadge: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    backgroundColor: COLORS.elevated,
  },
  dialBadgeText: {
    ...TYPOGRAPHY.h3,
    color: COLORS.accent,
  },
  phoneInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '600',
    paddingHorizontal: SPACING.md,
    letterSpacing: 0.6,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  otpBox: {
    flex: 1,
    height: 54,
    borderRadius: RADII.md,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  otpBoxFilled: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.elevated,
  },
  noticeBox: {
    backgroundColor: COLORS.warningMuted,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: 'rgba(146, 64, 14, 0.45)',
    padding: SPACING.md,
    gap: 4,
  },
  noticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noticeTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.warning,
  },
  noticeBody: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  secondaryLinksRow: {
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 4,
  },
  textLinkBtn: {
    paddingVertical: 4,
  },
  centerLink: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  linkText: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.accent,
  },
  mutedLinkText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  countdownText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  modalSheet: {
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  modalTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
  },
  countryRowActive: {
    backgroundColor: COLORS.accentMuted,
  },
  countryRowName: {
    flex: 1,
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
});
