import { getTranslation } from '@/i18n/catalog';
import { useLanguage, type Language } from '@/i18n/Language';
import React, { useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TextField } from '@/components/TextField';
import { Button, IconButton, ui } from '@/features/training/components/ui';
import { useHardwareBack } from '@/hooks/useHardwareBack';
import { ApiError } from '@/services/apiClient';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { feedApi } from '../api';
import { MAX_POST_CAPTION, MAX_POST_DESCRIPTION, type Post } from '../schemas';

type EditPostScreenProps = Readonly<{
  post: Post;
  active: boolean;
  onClose: () => void;
  onSaved: (post: Post) => void;
  /** The post was deleted or hidden while it was being edited. */
  onGone: (post: Post) => void;
}>;

/** Edits the caption and description of the person's own post. */
export function EditPostScreen({ post, active, onClose, onSaved, onGone }: EditPostScreenProps) {
  const language = useLanguage();
  const p = usePalette();
  const [caption, setCaption] = useState(post.caption);
  const [description, setDescription] = useState(post.description);
  const [error, setError] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const t = getTranslation(language);

  const changed = caption.trim() !== post.caption || description.trim() !== post.description;
  const needsText = !post.workout && !post.media.length;
  const empty = needsText && !caption.trim() && !description.trim();
  const canSave = changed && !empty;

  function back() {
    if (busy.current) return;
    if (changed) setDiscardOpen(true);
    else onClose();
  }

  useHardwareBack(() => {
    back();
    return true;
  }, active && !discardOpen);

  async function save() {
    if (busy.current || !canSave) return;
    busy.current = true;
    setPending(true);
    setError('');
    let saved: Post;
    try {
      saved = await feedApi.update(post.id, { caption, description });
    } catch (error_) {
      busy.current = false;
      setPending(false);
      if (error_ instanceof ApiError && [403, 404].includes(error_.status)) {
        onGone(post);
        return;
      }
      // Keep the entered text so the person can retry.
      setError(saveErrorMessage(error_, language));
      return;
    }
    busy.current = false;
    // The parent closes this screen; no state updates may follow.
    onSaved(saved);
  }

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[ui.screen, { backgroundColor: p['surface-100'] }]}
    >
      <ScrollView
        aria-hidden={discardOpen}
        accessibilityElementsHidden={discardOpen}
        importantForAccessibility={discardOpen ? 'no-hide-descendants' : 'auto'}
        contentContainerStyle={ui.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={ui.row}>
          <IconButton
            icon="arrow-left"
            label={t('feed.backToFeed')}
            disabled={pending}
            onPress={back}
          />
          <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
            {t('feed.editPost')}
          </Text>
        </View>

        <View style={ui.gap}>
          <Text nativeID="edit-caption-label" style={[textStyles['title-md'], { color: p.ink }]}>
            {t('socialAdditional.caption_30b86d')}
          </Text>
          <TextField
            accessibilityLabel={t('socialAdditional.caption_30b86d')}
            accessibilityLabelledBy="edit-caption-label"
            placeholder={t('socialAdditional.addAShortCaption_e144e0')}
            value={caption}
            onChangeText={setCaption}
            maxLength={MAX_POST_CAPTION}
            editable={!pending}
          />
        </View>

        <View style={ui.gap}>
          <Text
            nativeID="edit-description-label"
            style={[textStyles['title-md'], { color: p.ink }]}
          >
            {t('socialAdditional.description_1a7d6f')}
          </Text>
          <TextField
            accessibilityLabel={t('socialAdditional.description_1a7d6f')}
            accessibilityLabelledBy="edit-description-label"
            placeholder={t('socialAdditional.howDidItGo_3f223b')}
            value={description}
            onChangeText={setDescription}
            maxLength={MAX_POST_DESCRIPTION}
            multiline
            editable={!pending}
            inputStyle={{ minHeight: 96, textAlignVertical: 'top' }}
          />
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'], textAlign: 'right' }]}>
            {description.length}/{MAX_POST_DESCRIPTION}
          </Text>
        </View>

        {post.workout || post.media.length ? (
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {t('feed.photosAndTheSharedWorkoutCannotBeChanged')}
          </Text>
        ) : null}
        {empty ? (
          <Text accessibilityRole="alert" style={{ color: p['ink-muted'] }}>
            {t('feed.aPostWithoutAWorkoutOrPhotosNeedsText')}
          </Text>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: p.danger }}>
            {error}
          </Text>
        ) : null}
        <Button
          title={pending ? t('feed.saving') : t('feed.saveChanges')}
          disabled={pending || !canSave}
          onPress={() => {
            void save();
          }}
        />
      </ScrollView>
      <Modal
        visible={discardOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDiscardOpen(false)}
      >
        <View style={[styles.scrim, { backgroundColor: p.scrim }]}>
          <View
            accessibilityViewIsModal
            style={[ui.card, styles.dialog, { backgroundColor: p['surface-200'] }]}
          >
            <Text accessibilityRole="header" style={[ui.heading, { color: p.ink }]}>
              {t('feed.discardYourChanges')}
            </Text>
            <Button title={t('feed.keepEditing')} secondary onPress={() => setDiscardOpen(false)} />
            <Button title={t('feed.discard')} tone="danger" onPress={onClose} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export function saveErrorMessage(error: unknown, language: Language = 'en') {
  const t = getTranslation(language);
  if (error instanceof ApiError && error.status === 422)
    return t('feed.aPostWithoutAWorkoutOrPhotosNeedsText');
  return t('feed.couldNotSaveYourChangesTryAgain');
}

const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing['space-6'] },
  dialog: { width: '100%', maxWidth: 420 },
});
