import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { RootStackParamList } from '@/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList, 'Capture'>;

export default function CaptureScreen() {
  const navigation = useNavigation<Nav>();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [capturing, setCapturing] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);

  async function handleCapture() {
    if (!cameraRef.current || !isCameraReady) return;
    setCapturing(true);
    try {
      // RF01/RF03 (FA1): se a captura falhar, orienta o usuário a tentar novamente
      // em vez de travar a tela.
      const foto = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      if (!foto?.uri) {
        throw new Error('Captura sem retorno de imagem.');
      }
      navigation.navigate('ImageAnalysis', { imageUri: foto.uri });
    } catch {
      Alert.alert(
        'Não foi possível capturar a foto',
        'Tente novamente, posicionando o objeto ou texto no centro da tela.',
      );
    } finally {
      setCapturing(false);
    }
  }

  async function handlePickImage() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        navigation.navigate('ImageAnalysis', { imageUri: result.assets[0].uri });
      }
    } catch {
      Alert.alert(
        'Erro ao acessar a galeria',
        'Não foi possível carregar a imagem da galeria.',
      );
    }
  }

  if (!permission) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <ActivityIndicator color={colors.white} size="large" />
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]}>
        <Text style={styles.viewfinderIcon}>📷</Text>
        <Text style={styles.viewfinderText}>
          Precisamos da sua permissão para usar a câmera e reconhecer objetos ou ler textos.
        </Text>
        <TouchableOpacity
          style={styles.permissionButton}
          onPress={requestPermission}
          accessibilityRole="button"
          accessibilityLabel="Permitir uso da câmera"
        >
          <Text style={styles.permissionButtonText}>Permitir câmera</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => navigation.goBack()}
          accessibilityLabel="Cancelar e voltar"
          accessibilityRole="button"
        >
          <Text style={styles.cancelText}>Cancelar</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <CameraView
        ref={cameraRef}
        style={styles.viewfinder}
        facing="back"
        onCameraReady={() => setIsCameraReady(true)}
      />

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
          style={[styles.captureButton, (capturing || !isCameraReady) && styles.captureDisabled]}
          onPress={handleCapture}
          disabled={capturing || !isCameraReady}
          accessibilityLabel="Tirar foto"
          accessibilityRole="button"
        >
          {capturing ? (
            <ActivityIndicator color={colors.white} size="large" />
          ) : (
            <Text style={styles.captureIcon}>⬤</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.galleryButton}
          onPress={handlePickImage}
          accessibilityLabel="Escolher foto da galeria"
          accessibilityRole="button"
        >
          <Text style={styles.galleryIcon}>🖼️</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  viewfinder: { flex: 1 },
  viewfinderIcon: { fontSize: 80 },
  viewfinderText: {
    ...typography.body,
    color: colors.white,
    textAlign: 'center',
    opacity: 0.9,
  },
  permissionButton: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.lg,
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionButtonText: { ...typography.subtitle, color: colors.white },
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
  galleryButton: {
    width: 80,
    height: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryIcon: { fontSize: 32, color: colors.white },
});
