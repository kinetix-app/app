import React, { useEffect } from 'react';
import { Linking } from 'react-native';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { getApiBaseUrl, getAuthMode } from '@/config/environment';
import { rememberNotificationUrl } from '@/features/notifications/pendingNotificationLink';
import { colors } from '@/theme/colors';

export default function RootLayout() {
  // Reject invalid public configuration before any feature makes a request.
  getApiBaseUrl();
  getAuthMode();

  useEffect(() => {
    void Linking.getInitialURL().then(rememberNotificationUrl);
    const sub = Linking.addEventListener('url', ({ url }) => rememberNotificationUrl(url));
    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
        <StatusBar style="light" />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
