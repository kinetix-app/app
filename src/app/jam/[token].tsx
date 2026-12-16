import { useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { AuthenticationScreen } from '@/features/auth/components/AuthenticationScreen';
import { rememberJamLink } from '@/features/jams/pendingLink';

export default function JamLinkRoute() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  // The shell opens the invitation on the Workout tab once the person is signed in.
  useEffect(() => {
    if (typeof token === 'string' && token) rememberJamLink(token);
  }, [token]);
  return <AuthenticationScreen initialTab="home" />;
}
