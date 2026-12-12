import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  View,
  type ImageResizeMode,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { spacing, usePalette } from '@/theme/tokens';
import { trainingApi } from '../api';

export function isPrivateExerciseImage(uri: string | null | undefined): uri is string {
  return Boolean(uri && uri.startsWith('/api/v1/'));
}

export function ExerciseImage({
  imageUrl,
  preview,
  accessibilityLabel,
  style,
  resizeMode = 'contain',
  fallback,
  accountId,
}: Readonly<{
  imageUrl: string | null | undefined;
  preview?: string;
  accessibilityLabel: string;
  style: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  fallback?: React.ReactNode;
  accountId?: number;
}>) {
  const [failedExternal, setFailedExternal] = useState<string | null>(null);
  if (preview) {
    return (
      <Image
        source={{ uri: preview }}
        accessibilityLabel={accessibilityLabel}
        resizeMode={resizeMode}
        style={style}
      />
    );
  }
  if (!imageUrl) {
    return <>{fallback ?? null}</>;
  }
  if (isPrivateExerciseImage(imageUrl)) {
    return (
      <PrivateExerciseImage
        path={imageUrl}
        accountId={accountId}
        accessibilityLabel={accessibilityLabel}
        style={style}
        resizeMode={resizeMode}
        fallback={fallback}
      />
    );
  }
  if (failedExternal === imageUrl) {
    return <>{fallback ?? null}</>;
  }
  return (
    <Image
      source={{ uri: imageUrl }}
      accessibilityLabel={accessibilityLabel}
      resizeMode={resizeMode}
      style={style}
      onError={() => setFailedExternal(imageUrl)}
    />
  );
}

function PrivateExerciseImage({
  path,
  accountId,
  accessibilityLabel,
  style,
  resizeMode,
  fallback,
}: Readonly<{
  path: string;
  accountId?: number;
  accessibilityLabel: string;
  style: StyleProp<ImageStyle>;
  resizeMode: ImageResizeMode;
  fallback?: React.ReactNode;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const [decoded, setDecoded] = useState<{ blob: Blob; uri?: string; failed?: boolean }>();
  const [failedUri, setFailedUri] = useState<string>();
  const picture = useQuery({
    queryKey: ['training', accountId ?? 'current', 'exercise-picture', path],
    queryFn: ({ signal }) => trainingApi.picture(path, signal),
    gcTime: 0,
    retry: false,
  });
  useEffect(() => {
    if (!picture.data) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setDecoded({ blob: picture.data, uri: reader.result });
    };
    reader.onerror = () => setDecoded({ blob: picture.data, failed: true });
    reader.readAsDataURL(picture.data);
    return () => {
      reader.onload = null;
      reader.onerror = null;
      if (reader.readyState === 1) reader.abort();
    };
  }, [picture.data]);
  const uri = decoded?.blob === picture.data ? decoded?.uri : undefined;
  const failed =
    picture.isError ||
    (decoded?.blob === picture.data && decoded?.failed) ||
    Boolean(uri && failedUri === uri);
  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        accessibilityLabel={accessibilityLabel}
        resizeMode={resizeMode}
        style={style}
        onError={() => setFailedUri(uri)}
      />
    );
  }
  if (failed) {
    return (
      <View
        style={[
          style,
          {
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: p['surface-300'],
          },
        ]}
      >
        {fallback ?? null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={getTranslation(language)('training.retryExercisePicture')}
          onPress={() => {
            setFailedUri(undefined);
            void picture.refetch();
          }}
          style={{
            position: 'absolute',
            inset: 0,
            alignItems: 'center',
            justifyContent: 'center',
            padding: spacing['space-2'],
            backgroundColor: p['surface-300'],
          }}
        >
          <Ionicons name="refresh-outline" size={20} color={p.ink} />
        </Pressable>
      </View>
    );
  }
  return (
    <View
      style={[
        style,
        {
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: p['surface-300'],
        },
      ]}
    >
      <ActivityIndicator
        accessibilityLabel={getTranslation(language)('training.loadingExercisePicture')}
        color={p['brand-ink']}
      />
    </View>
  );
}
