import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Modal,
  Dimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, typography, spacing, borderRadius } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { listarImagensLocais } from '@/services/imagemRepository';
import type { Imagem } from '@/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const NUM_COLUMNS = 3;
const TILE_GAP = spacing.sm;
const TILE_SIZE = (SCREEN_WIDTH - spacing.lg * 2 - TILE_GAP * (NUM_COLUMNS - 1)) / NUM_COLUMNS;

export default function ImageGalleryScreen() {
  const usuarioId = useAuthStore((s) => s.user?.usuario_id);
  const [imagens, setImagens] = useState<Imagem[]>([]);
  const [selecionada, setSelecionada] = useState<Imagem | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!usuarioId) return;
      listarImagensLocais(usuarioId).then(setImagens);
    }, [usuarioId]),
  );

  if (imagens.length === 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>📷</Text>
          <Text style={styles.emptyTitle}>Nenhuma foto salva</Text>
          <Text style={styles.emptyText}>
            Tire uma foto e salve para vê-la aqui.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        data={imagens}
        keyExtractor={(item) => item.imagemId}
        numColumns={NUM_COLUMNS}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.row}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.tile}
            onPress={() => setSelecionada(item)}
            accessibilityLabel={`Foto de ${item.finalidade}`}
            accessibilityRole="image"
          >
            <Image source={{ uri: item.caminhoArquivo }} style={styles.thumbnail} />
            <Text style={styles.tileDate} numberOfLines={1}>
              {format(new Date(item.capturadaEm), 'dd/MM/yy', { locale: ptBR })}
            </Text>
          </TouchableOpacity>
        )}
      />

      <Modal
        visible={!!selecionada}
        transparent
        animationType="fade"
        onRequestClose={() => setSelecionada(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalClose}
            onPress={() => setSelecionada(null)}
            accessibilityLabel="Fechar"
            accessibilityRole="button"
          >
            <Text style={styles.modalCloseText}>✕</Text>
          </TouchableOpacity>

          {selecionada && (
            <View style={styles.modalContent}>
              <Image
                source={{ uri: selecionada.caminhoArquivo }}
                style={styles.modalImage}
                resizeMode="contain"
              />
              <View style={styles.modalInfo}>
                <Text style={styles.modalInfoTitle}>{selecionada.finalidade}</Text>
                <Text style={styles.modalInfoDate}>
                  {format(new Date(selecionada.capturadaEm), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </Text>
                {selecionada.rotulosIA && selecionada.rotulosIA.length > 0 && (
                  <Text style={styles.modalInfoLabels} numberOfLines={3}>
                    {selecionada.rotulosIA.join(' · ')}
                  </Text>
                )}
              </View>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  emptyIcon: { fontSize: 64 },
  emptyTitle: { ...typography.subtitle, color: colors.textPrimary },
  emptyText: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
  grid: { padding: spacing.lg },
  row: { gap: TILE_GAP, marginBottom: TILE_GAP },
  tile: {
    width: TILE_SIZE,
    borderRadius: borderRadius.md,
    backgroundColor: colors.white,
    overflow: 'hidden',
    elevation: 1,
  },
  thumbnail: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    backgroundColor: colors.neutralLight,
  },
  tileDate: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.xs,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalClose: {
    position: 'absolute',
    top: 48,
    right: 24,
    zIndex: 10,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: { color: colors.white, fontSize: 28, fontWeight: '700' },
  modalContent: { width: '100%', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  modalImage: { width: SCREEN_WIDTH - spacing.lg * 2, height: SCREEN_WIDTH - spacing.lg * 2 },
  modalInfo: { alignItems: 'center', gap: spacing.xs },
  modalInfoTitle: { ...typography.subtitle, color: colors.white, textTransform: 'capitalize' },
  modalInfoDate: { ...typography.caption, color: colors.neutralMid },
  modalInfoLabels: { ...typography.caption, color: colors.neutralMid, textAlign: 'center' },
});
