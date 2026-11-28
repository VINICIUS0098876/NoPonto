import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { View, Text, FlatList, StyleSheet, Animated, PanResponder, Dimensions, Pressable, Linking, Alert, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Destination } from '../types';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing } from '../theme/tokens';
import DestinationCard from './DestinationCard';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.82;
const COMPACT_VISIBLE_HEIGHT = 150;
const COLLAPSED_TRANSLATE_Y = SHEET_HEIGHT - COMPACT_VISIBLE_HEIGHT;
const EXPANDED_TRANSLATE_Y = 0;
const TAP_THRESHOLD_PX = 6;
const FLING_VELOCITY_THRESHOLD = 0.3;
const ANIMATION_DURATION = 280;
const FEEDBACK_EMAIL_URL = 'mailto:viniciusg.r2303@gmail.com?subject=Feedback%20NoPonto%20Beta';
// Aproximação da safe area sem depender de react-native-safe-area-context (que exigiria
// instalar um módulo nativo novo e gerar outro dev-client): folga fixa pro indicador de
// home do iOS e pra barra de navegação por gestos do Android.
const BOTTOM_INSET = Platform.OS === 'ios' ? 34 : 16;

export interface MainBottomSheetHandle {
  expand: () => void;
  collapse: () => void;
}

interface MainBottomSheetProps {
  destinations: Destination[];
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onAddPress: () => void;
  onEdit: (destination: Destination) => void;
  onDelete: (id: number) => void;
  onToggleActive: (id: number, currentStatus: number) => void;
  onShare: (destination: Destination) => void;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

const MainBottomSheet = forwardRef<MainBottomSheetHandle, MainBottomSheetProps>(function MainBottomSheet(
  { destinations, expanded, onExpandedChange, onAddPress, onEdit, onDelete, onToggleActive, onShare },
  ref
) {
  const { colors } = useThemeMode();
  const translateY = useRef(new Animated.Value(expanded ? EXPANDED_TRANSLATE_Y : COLLAPSED_TRANSLATE_Y)).current;
  const currentValueRef = useRef(expanded ? EXPANDED_TRANSLATE_Y : COLLAPSED_TRANSLATE_Y);
  const dragStartValueRef = useRef(0);
  const expandedRef = useRef(expanded);

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);

  const animateTo = useCallback((toExpanded: boolean) => {
    Animated.timing(translateY, {
      toValue: toExpanded ? EXPANDED_TRANSLATE_Y : COLLAPSED_TRANSLATE_Y,
      duration: ANIMATION_DURATION,
      useNativeDriver: true,
    }).start();
    currentValueRef.current = toExpanded ? EXPANDED_TRANSLATE_Y : COLLAPSED_TRANSLATE_Y;
  }, [translateY]);

  useEffect(() => {
    animateTo(expanded);
  }, [expanded, animateTo]);

  useImperativeHandle(ref, () => ({
    expand: () => onExpandedChange(true),
    collapse: () => onExpandedChange(false),
  }));

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_evt, gestureState) => Math.abs(gestureState.dy) > 2 || Math.abs(gestureState.dx) > 2,
      onPanResponderGrant: () => {
        translateY.stopAnimation((value) => {
          dragStartValueRef.current = value;
          currentValueRef.current = value;
        });
      },
      onPanResponderMove: (_evt, gestureState) => {
        const next = clamp(dragStartValueRef.current + gestureState.dy, EXPANDED_TRANSLATE_Y, COLLAPSED_TRANSLATE_Y);
        translateY.setValue(next);
        currentValueRef.current = next;
      },
      onPanResponderRelease: (_evt, gestureState) => {
        const isTap = Math.abs(gestureState.dx) < TAP_THRESHOLD_PX && Math.abs(gestureState.dy) < TAP_THRESHOLD_PX;
        if (isTap) {
          const next = !expandedRef.current;
          animateTo(next);
          onExpandedChange(next);
          return;
        }

        let shouldExpand: boolean;
        if (gestureState.vy < -FLING_VELOCITY_THRESHOLD) {
          shouldExpand = true;
        } else if (gestureState.vy > FLING_VELOCITY_THRESHOLD) {
          shouldExpand = false;
        } else {
          shouldExpand = currentValueRef.current < COLLAPSED_TRANSLATE_Y / 2;
        }
        animateTo(shouldExpand);
        onExpandedChange(shouldExpand);
      },
    })
  ).current;

  const hasDestinations = destinations.length > 0;

  const handleSendFeedback = useCallback(async () => {
    try {
      const supported = await Linking.canOpenURL(FEEDBACK_EMAIL_URL);
      if (!supported) {
        Alert.alert("Nenhum app de e-mail", "Não encontramos um aplicativo de e-mail configurado neste aparelho.");
        return;
      }
      await Linking.openURL(FEEDBACK_EMAIL_URL);
    } catch (e) {
      Alert.alert("Aviso", "Não foi possível abrir o aplicativo de e-mail.");
    }
  }, []);

  return (
    <Animated.View
      style={[
        styles.sheet,
        { height: SHEET_HEIGHT, backgroundColor: colors.surface, borderColor: colors.border, transform: [{ translateY }] },
      ]}
    >
      <View {...panResponder.panHandlers} style={styles.handleArea}>
        <View style={[styles.handleBar, { backgroundColor: colors.border }]} />
        <Feather name={expanded ? 'chevron-down' : 'chevron-up'} size={20} color={colors.textSecondary} />
      </View>

      {!expanded && (
        <View style={styles.compactRow}>
          {hasDestinations ? (
            <Text style={[styles.compactText, { color: colors.textSecondary }]}>
              {destinations.length} {destinations.length === 1 ? 'alarme salvo' : 'alarmes salvos'}
            </Text>
          ) : (
            <Pressable onPress={onAddPress} style={[styles.compactAddButton, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Feather name="plus" size={18} color={colors.primary} />
              <Text style={[styles.compactAddText, { color: colors.primary }]}>Adicionar alarme</Text>
            </Pressable>
          )}
        </View>
      )}

      {expanded && (
        <>
          <View style={styles.betaBar}>
            <View style={[styles.betaBadge, { borderColor: colors.border }]}>
              <Text style={[styles.betaBadgeText, { color: colors.textSecondary }]}>v1.0 • Beta</Text>
            </View>
            <Pressable onPress={handleSendFeedback} style={styles.feedbackButton} hitSlop={8}>
              <Feather name="message-circle" size={14} color={colors.textSecondary} />
              <Text style={[styles.feedbackText, { color: colors.textSecondary }]}>Enviar feedback</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={onAddPress}
            style={[styles.addButton, { backgroundColor: colors.background, borderColor: colors.border }]}
          >
            <Feather name="plus" size={20} color={colors.primary} />
            <Text style={[styles.addButtonText, { color: colors.primary }]}>Criar Novo Alarme</Text>
          </Pressable>

          <FlatList
            data={destinations}
            keyExtractor={(item) => String(item.id)}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Feather name="map-pin" size={36} color={colors.border} />
                <Text style={[styles.emptyStateText, { color: colors.textSecondary }]}>
                  Nenhum alarme configurado.{'\n'}Pesquise um local ou toque no mapa!
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable onPress={() => onEdit(item)}>
                <DestinationCard
                  title={item.title}
                  radius_meters={item.radius_meters}
                  sound_enabled={item.sound_enabled}
                  vibration_enabled={item.vibration_enabled}
                  is_active={item.is_active}
                  onToggle={() => onToggleActive(item.id, item.is_active)}
                  onDelete={() => onDelete(item.id)}
                  onShare={() => onShare(item)}
                />
              </Pressable>
            )}
          />
        </>
      )}
    </Animated.View>
  );
});

export default MainBottomSheet;

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
  },
  handleArea: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.xs },
  handleBar: { width: 40, height: 5, borderRadius: 5, marginBottom: spacing.xs },
  compactRow: { paddingTop: spacing.md, paddingBottom: spacing.md + BOTTOM_INSET, alignItems: 'center' },
  compactText: { fontSize: 14, fontWeight: '600' },
  compactAddButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: spacing.sm, paddingHorizontal: spacing.lg,
    borderRadius: radii.chip, borderWidth: 1, minHeight: 48,
  },
  compactAddText: { marginLeft: spacing.sm, fontWeight: 'bold', fontSize: 15 },
  addButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: spacing.md, borderRadius: radii.chip, borderWidth: 1,
    marginBottom: spacing.sm, minHeight: 48,
  },
  addButtonText: { fontWeight: 'bold', marginLeft: spacing.sm, fontSize: 16 },
  list: { flex: 1 },
  listContent: { paddingBottom: spacing.xl + BOTTOM_INSET },
  emptyState: { alignItems: 'center', justifyContent: 'center', marginTop: spacing.xxl, padding: spacing.xl },
  emptyStateText: { textAlign: 'center', marginTop: spacing.md, fontSize: 14 },
  betaBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  betaBadge: { borderWidth: 1, borderRadius: 6, paddingVertical: 3, paddingHorizontal: spacing.sm },
  betaBadgeText: { fontSize: 11, fontWeight: '600' },
  feedbackButton: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    minHeight: 40, paddingHorizontal: spacing.sm, justifyContent: 'center',
  },
  feedbackText: { fontSize: 12, fontWeight: '600' },
});
