import { useFonts } from 'expo-font';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import React, { useEffect } from 'react';
import { Linking } from 'react-native';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/Toast';
import { getApiBaseUrl, getAuthMode } from '@/config/environment';
import { rememberNotificationUrl } from '@/features/notifications/pendingNotificationLink';
import { colors } from '@/theme/colors';

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceGrotesk600: SpaceGrotesk_600SemiBold,
    SpaceGrotesk700: SpaceGrotesk_700Bold,
    Inter400: Inter_400Regular,
    Inter500: Inter_500Medium,
    Inter600: Inter_600SemiBold,
    Inter700: Inter_700Bold,
  });
  // Reject invalid public configuration before any feature makes a request.
  getApiBaseUrl();
  getAuthMode();

  useEffect(() => {
    void Linking.getInitialURL().then(rememberNotificationUrl);
    const sub = Linking.addEventListener('url', ({ url }) => rememberNotificationUrl(url));
    return () => sub.remove();
  }, []);

  if (!loaded && !error) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ToastProvider>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          />
        </ToastProvider>
        <StatusBar style="light" />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
