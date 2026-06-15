import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';

export default function CaptureScreen() {
  const navigation = useNavigation();
  const [capturing, setCapturing] = useState(false);

  async function handleCapture() {
    setCapturing(true);
    // TODO (fase-3 T3.2): usar expo-camera para capturar imagem
    // TODO (fase-3 T3.3/T3.4): rodar OCR e object detection via ML Kit
    setCapturing(false);
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Viewfinder placeholder — fase-3 integra expo-camera */}
      <View style={styles.viewfinder}>
        <Text style={styles.viewfinderIcon}>📷</Text>
        <Text style={styles.viewfinderText}>
          A câmera será integrada na fase 3.{'\n'}Tire uma foto para reconhecer objetos ou ler texto.
        </Text>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => navigation.goBack()}
          accessibilityLabel="Cancelar e voltar"
          accessibilityRole="button"
        >
          <Text style={styles.cancelText}>Cancelar</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.captureButton, capturing && styles.captureDisabled]}
          onPress={handleCapture}
          disabled={capturing}
          accessibilityLabel="Tirar foto"
          accessibilityRole="button"
        >
          {capturing ? (
            <ActivityIndicator color={colors.white} size="large" />
          ) : (
            <Text style={styles.captureIcon}>⬤</Text>
          )}
        </TouchableOpacity>

        <View style={{ width: 80 }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  viewfinder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  viewfinderIcon: { fontSize: 80 },
  viewfinderText: {
    ...typography.body,
    color: colors.white,
    textAlign: 'center',
    opacity: 0.8,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  cancelButton: {
    width: 80,
    height: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { ...typography.body, color: colors.white },
  captureButton: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.full,
    width: 80,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.neutralMid,
  },
  captureDisabled: { opacity: 0.5 },
  captureIcon: { fontSize: 48, color: colors.neutralDark, lineHeight: 56 },
});
