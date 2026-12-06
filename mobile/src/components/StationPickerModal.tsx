import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getStateLocalizedName, getStationLocalizedName } from '../constants/stations';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Station } from '../types/models';

interface StationPickerModalProps {
  visible: boolean;
  title: string;
  stations: Station[];
  selectedCode: string;
  disabledCode?: string;
  onSelect: (station: Station) => void;
  onClose: () => void;
}

export const StationPickerModal: React.FC<StationPickerModalProps> = ({
  visible,
  title,
  stations,
  selectedCode,
  disabledCode,
  onSelect,
  onClose,
}) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stations;
    return stations.filter((s) => {
      const localName = getStationLocalizedName(t, s.code, s.name).toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        localName.includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.state.toLowerCase().includes(q)
      );
    });
  }, [stations, query, t]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{t('stationPicker.subtitle')}</Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
          >
            <Ionicons name="close" size={22} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('stationPicker.searchPlaceholder')}
            placeholderTextColor={COLORS.textMuted}
            style={styles.searchInput}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.code}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const isSelected = item.code === selectedCode;
            const isDisabled = item.code === disabledCode;
            const stationDisplay = getStationLocalizedName(t, item.code, item.name);
            const stateDisplay = getStateLocalizedName(t, item.state);

            return (
              <Pressable
                disabled={isDisabled}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setQuery('');
                  onSelect(item);
                  onClose();
                }}
                style={[
                  styles.row,
                  isSelected && styles.rowSelected,
                  isDisabled && styles.rowDisabled,
                ]}
              >
                <View style={styles.seqPill}>
                  <Text style={styles.seqText}>
                    {item.sequenceOrder.toString().padStart(2, '0')}
                  </Text>
                </View>

                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    <Text style={styles.stationName}>{stationDisplay}</Text>
                    <View style={styles.codeBadge}>
                      <Text style={styles.codeText}>{item.code}</Text>
                    </View>
                  </View>
                  <Text style={styles.metaText}>
                    {stateDisplay} • {item.kmFromMumbai} {t('common.km')} •{' '}
                    {item.isUnderground
                      ? t('stationPicker.underground')
                      : t('stationPicker.elevated')}
                  </Text>
                </View>

                {isSelected ? (
                  <Ionicons name="checkmark-circle" size={22} color={COLORS.accent} />
                ) : isDisabled ? (
                  <Text style={styles.disabledLabel}>{t('stationPicker.selected')}</Text>
                ) : (
                  <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                )}
              </Pressable>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: SPACING.md,
  },
  title: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.bgSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    margin: SPACING.lg,
    paddingHorizontal: SPACING.md,
    height: 46,
    borderRadius: RADII.md,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 15,
  },
  list: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surfaceTint,
  },
  rowDisabled: {
    opacity: 0.4,
  },
  seqPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.bgSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seqText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  stationName: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  codeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: COLORS.accentMuted,
  },
  codeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
  },
  metaText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  disabledLabel: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textMuted,
  },
});
