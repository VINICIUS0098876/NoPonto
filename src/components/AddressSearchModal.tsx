import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Modal, FlatList, Pressable, ActivityIndicator, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing } from '../theme/tokens';
import IconButton from './IconButton';
import { logger } from '../utils/logger';
import { getGeocodingUrl } from '../config/mapConfig';

const DEBOUNCE_MS = 500;
const MIN_QUERY_LENGTH = 3;
const RESULT_LIMIT = 6;

export interface AddressSearchResult {
  label: string;
  latitude: number;
  longitude: number;
}

interface AddressSearchModalProps {
  visible: boolean;
  onDismiss: () => void;
  onSelectResult: (result: AddressSearchResult) => void;
}

interface MapTilerFeature {
  place_name?: string;
  text?: string;
  center?: [number, number];
}

export default function AddressSearchModal({ visible, onDismiss, onSelectResult }: AddressSearchModalProps) {
  const { colors } = useThemeMode();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setResults([]);
      setErrorMessage(null);
      setIsLoading(false);
    }
  }, [visible]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortControllerRef.current) abortControllerRef.current.abort();

    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setIsLoading(false);
      setErrorMessage(null);
      return;
    }

    const url = getGeocodingUrl(trimmed, RESULT_LIMIT);
    if (!url) {
      setResults([]);
      setIsLoading(false);
      setErrorMessage('Busca de endereços indisponível no momento.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    debounceRef.current = setTimeout(() => {
      const controller = new AbortController();
      abortControllerRef.current = controller;

      (async () => {
        try {
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          const features: MapTilerFeature[] = Array.isArray(data?.features) ? data.features : [];
          const parsed: AddressSearchResult[] = features
            .filter((f) => Array.isArray(f.center) && f.center.length === 2)
            .map((f) => ({
              label: f.place_name || f.text || trimmed,
              longitude: f.center![0],
              latitude: f.center![1],
            }));
          setResults(parsed);
          setErrorMessage(parsed.length === 0 ? 'Nenhum endereço encontrado.' : null);
        } catch (error) {
          if ((error as Error).name === 'AbortError') return;
          logger.warn('AddressSearchModal: falha na busca de endereço', (error as Error).message);
          setResults([]);
          setErrorMessage('Não foi possível buscar agora. Tente de novo.');
        } finally {
          setIsLoading(false);
        }
      })();
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleSelect = (result: AddressSearchResult) => {
    onSelectResult(result);
    onDismiss();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onDismiss}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <View style={[styles.content, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <View style={[styles.searchBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Feather name="search" size={18} color={colors.textSecondary} />
              <TextInput
                autoFocus
                style={[styles.searchInput, { color: colors.textPrimary }]}
                placeholder="Buscar endereço ou bairro..."
                placeholderTextColor={colors.textSecondary}
                value={query}
                onChangeText={setQuery}
              />
              {query.length > 0 && (
                <Pressable onPress={() => setQuery('')} hitSlop={8}>
                  <Feather name="x-circle" size={18} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>
            <IconButton icon="x" onPress={onDismiss} accessibilityLabel="Fechar busca" variant="ghost" color={colors.textSecondary} size={44} />
          </View>

          {isLoading && (
            <View style={styles.statusRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[styles.statusText, { color: colors.textSecondary }]}>Buscando...</Text>
            </View>
          )}

          {!isLoading && errorMessage && (
            <View style={styles.statusRow}>
              <Feather name="alert-circle" size={16} color={colors.warning} />
              <Text style={[styles.statusText, { color: colors.textSecondary }]}>{errorMessage}</Text>
            </View>
          )}

          <FlatList
            data={results}
            keyExtractor={(item, index) => `${item.label}-${index}`}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable onPress={() => handleSelect(item)} style={styles.resultRow}>
                <Feather name="map-pin" size={18} color={colors.primary} />
                <Text style={[styles.resultText, { color: colors.textPrimary }]} numberOfLines={2}>{item.label}</Text>
              </Pressable>
            )}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-start', paddingTop: 60 },
  content: { flex: 1, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet, padding: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radii.input, paddingHorizontal: spacing.md, height: 48, gap: spacing.sm },
  searchInput: { flex: 1, fontSize: 15, height: '100%' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  statusText: { fontSize: 13 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, minHeight: 48 },
  resultText: { flex: 1, fontSize: 14 },
});
