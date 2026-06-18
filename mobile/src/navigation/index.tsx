import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, Text, View } from 'react-native';
import { colors } from '@/theme';

import HomeScreen from '@/screens/HomeScreen';
import LoginScreen from '@/screens/LoginScreen';
import OnboardingScreen from '@/screens/OnboardingScreen';
import ChatScreen from '@/screens/ChatScreen';
import RemindersScreen from '@/screens/RemindersScreen';
import CaptureScreen from '@/screens/CaptureScreen';
import ImageAnalysisScreen from '@/screens/ImageAnalysisScreen';
import EventHistoryScreen from '@/screens/EventHistoryScreen';
import ProfileScreen from '@/screens/ProfileScreen';
import MessagesScreen from '@/screens/MessagesScreen';
import ImageGalleryScreen from '@/screens/ImageGalleryScreen';

import { useAuthStore } from '@/store/authStore';
import { useDeviceRegistration } from '@/hooks/useDeviceRegistration';
import { useConnectivity } from '@/hooks/useConnectivity';

export type RootStackParamList = {
  Login: undefined;
  Onboarding: undefined;
  Main: undefined;
  Capture: undefined;
  ImageAnalysis: { imageUri: string };
  EventHistory: undefined;
  Profile: undefined;
  ImageGallery: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Chat: undefined;
  Reminders: undefined;
  Messages: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function SyncBadge() {
  const { isOnline, isSyncing, pendentes } = useConnectivity();

  if (isOnline && pendentes === 0 && !isSyncing) return null;

  const texto = !isOnline
    ? `Offline${pendentes > 0 ? ` · ${pendentes} pendente(s)` : ''}`
    : isSyncing
      ? 'Sincronizando...'
      : `${pendentes} pendente(s)`;

  return (
    <View
      style={{
        backgroundColor: isOnline ? colors.warning : colors.neutralMid,
        paddingVertical: 4,
        alignItems: 'center',
      }}
      accessibilityLiveRegion="polite"
    >
      <Text style={{ fontSize: 12, color: colors.white, fontWeight: '600' }}>{texto}</Text>
    </View>
  );
}

function MainTabs() {
  return (
    <>
      <SyncBadge />
      <Tab.Navigator
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.neutralMid,
          tabBarStyle: { height: 64, paddingBottom: 8, paddingTop: 4 },
          tabBarLabelStyle: { fontSize: 13, fontWeight: '600' },
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: colors.white,
          headerTitleStyle: { fontSize: 20, fontWeight: '700' },
        }}
      >
        <Tab.Screen
          name="Home"
          component={HomeScreen}
          options={{
            title: 'Início',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 24, color }}>🏠</Text>,
          }}
        />
        <Tab.Screen
          name="Chat"
          component={ChatScreen}
          options={{
            title: 'Assistente',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 24, color }}>💬</Text>,
          }}
        />
        <Tab.Screen
          name="Reminders"
          component={RemindersScreen}
          options={{
            title: 'Lembretes',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 24, color }}>🔔</Text>,
          }}
        />
        <Tab.Screen
          name="Messages"
          component={MessagesScreen}
          options={{
            title: 'Mensagens',
            tabBarIcon: ({ color }) => <Text style={{ fontSize: 24, color }}>✉️</Text>,
          }}
        />
      </Tab.Navigator>
    </>
  );
}

export default function Navigation() {
  const { isAuthenticated, isLoading, loadUser } = useAuthStore();
  useDeviceRegistration();

  useEffect(() => {
    loadUser();
  }, []);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isAuthenticated ? (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen
              name="Capture"
              component={CaptureScreen}
              options={{ presentation: 'fullScreenModal' }}
            />
            <Stack.Screen
              name="ImageAnalysis"
              component={ImageAnalysisScreen}
              options={{ presentation: 'fullScreenModal' }}
            />
            <Stack.Screen
              name="EventHistory"
              component={EventHistoryScreen}
              options={{ headerShown: true, title: 'Histórico de Alertas', headerStyle: { backgroundColor: colors.primary }, headerTintColor: colors.white }}
            />
            <Stack.Screen
              name="Profile"
              component={ProfileScreen}
              options={{ headerShown: true, title: 'Perfil e Responsáveis', headerStyle: { backgroundColor: colors.primary }, headerTintColor: colors.white }}
            />
            <Stack.Screen
              name="ImageGallery"
              component={ImageGalleryScreen}
              options={{ headerShown: true, title: 'Minhas Fotos', headerStyle: { backgroundColor: colors.primary }, headerTintColor: colors.white }}
            />
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Onboarding" component={OnboardingScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
