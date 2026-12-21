import { getTranslation } from '@/i18n/catalog';
import React, { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { PageHeader } from '@/components/PageHeader';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { useLanguage } from '@/i18n/Language';
import { apiClient } from '@/services/apiClient';
import { textStyles, usePalette } from '@/theme/tokens';
import { updateProfile } from '../api';
import { profileDefaults, type ProfileFormValues } from '../profileForm';
import type { Account } from '../schemas';
import { ActivityFields } from './ProfileEditor';
import { setupStyles as s } from './SetupUI';

export function ActivityEditor({
  account,
  onSaved,
  onCancel,
  active = true,
}: Readonly<{
  account: Account;
  onSaved: (account: Account) => void;
  onCancel: () => void;
  active?: boolean;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const form = useForm<ProfileFormValues>({ defaultValues: profileDefaults(account) });
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState('');
  const busy = useRef(false);

  useHardwareBack(() => {
    if (!busy.current) onCancel();
    return true;
  }, active);

  async function save() {
    if (busy.current) return;
    const activity = form.getValues('activity_level');
    if (!activity) {
      form.setError('activity_level', { message: 'Choose your usual activity level.' });
      return;
    }
    busy.current = true;
    setPending(true);
    setFailure('');
    try {
      const updated = await updateProfile(apiClient, { activity_level: activity });
      onSaved(updated);
    } catch {
      setFailure(t('accountsUi.could_not_save_your_activity_please_try_again'));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[s.screen, { backgroundColor: p['surface-100'] }]}
    >
      <PageHeader
        sticky
        title={t('accountsUi.usual_activity')}
        onBack={() => {
          if (!pending) onCancel();
        }}
        backLabel={t('accountsUi.back_to_profile')}
        navigationLabel={t('accountsUi.profile')}
        disabled={pending}
      />
      <ScrollView contentContainerStyle={s.content}>
        <ActivityFields
          form={form}
          disabled={pending}
          error={form.formState.errors.activity_level?.message}
        />
      </ScrollView>
      <View style={[s.footer, { backgroundColor: p['surface-100'], borderTopColor: p.line }]}>
        {failure ? (
          <Text
            accessibilityRole="alert"
            style={[
              textStyles['body-sm'],
              { color: p.danger, width: '100%', maxWidth: 640, alignSelf: 'center' },
            ]}
          >
            {failure}
          </Text>
        ) : null}
        <View style={s.footerRow}>
          <AppAction
            label={t('accountsUi.cancel')}
            variant="neutral"
            fill
            disabled={pending}
            onPress={onCancel}
          />
          <AppAction
            label={pending ? t('accountsUi.saving') : t('accountsUi.save_activity')}
            variant="primary"
            fill
            disabled={pending}
            onPress={() => {
              void save();
            }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
