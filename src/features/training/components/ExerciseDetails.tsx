import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedTextSelector } from '@/components/AnimatedTextSelector';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { Badge } from '@/components/Badge';
import { PageHeader } from '@/components/PageHeader';
import { IconButton } from '@/components/IconButton';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { trainingApi } from '../api';
import { catalogueLabel } from '../catalogueLabels';
import type { Exercise, ExerciseSummary } from '../schemas';
import { CustomExerciseForm } from './CustomExerciseForm';
import { ExerciseEvolution } from './ExerciseEvolution';
import { ExerciseHistory } from './ExerciseHistory';
import { ExerciseMedia } from './ExerciseMedia';
import { SessionWorkoutDetail } from './SessionWorkoutDetail';
import { Failure, Loading, ui } from './ui';

export function ExerciseDetails({
  accountId,
  exerciseId,
  onClose,
  onAdd,
  onUpdated,
  onDeleted,
}: Readonly<{
  accountId: number;
  exerciseId: number;
  onClose: () => void;
  onAdd?: (exercise: ExerciseSummary) => void;
  onUpdated?: (exercise: Exercise) => void;
  onDeleted?: (exerciseId: number) => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const es = language === 'es';
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'Instructions' | 'History' | 'Evolution'>('Instructions');
  const [workoutId, setWorkoutId] = useState<number | null>(null);
  const [actionsMode, setActionsMode] = useState<'menu' | 'confirmDelete' | null>(null);
  const [editing, setEditing] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => subscription.remove();
  }, []);

  const detail = useQuery({
    queryKey: ['training', accountId, 'exercise', exerciseId],
    queryFn: ({ signal }) => trainingApi.exercise(exerciseId, signal),
  });
  const bodyPartGroups = useQuery({
    queryKey: ['training', accountId, 'body-parts'],
    queryFn: ({ signal }) => trainingApi.bodyParts(signal),
    enabled: editing,
  });

  const remove = useMutation({
    mutationFn: () => trainingApi.deleteExercise(exerciseId),
    retry: false,
    onSuccess: () => {
      setActionsMode(null);
      queryClient.removeQueries({ queryKey: ['training', accountId, 'exercise', exerciseId] });
      void queryClient.invalidateQueries({ queryKey: ['training', accountId, 'exercises'] });
      void queryClient.invalidateQueries({ queryKey: ['training', accountId, 'body-parts'] });
      onDeleted?.(exerciseId);
      onClose();
    },
  });

  const closeWorkout = () => setWorkoutId(null);
  const closeActions = () => {
    if (remove.isPending) return;
    remove.reset();
    setActionsMode(null);
  };

  function handleRequestClose() {
    if (workoutId !== null) {
      closeWorkout();
      return;
    }
    if (actionsMode !== null) {
      closeActions();
      return;
    }
    if (editing) {
      setEditing(false);
      return;
    }
    onClose();
  }

  return (
    <Modal onRequestClose={handleRequestClose} animationType="slide">
      {workoutId !== null ? (
        <SessionWorkoutDetail
          accountId={accountId}
          sessionId={workoutId}
          backLabel={t('training.backToExerciseHistory_169d17')}
          onBack={closeWorkout}
        />
      ) : null}
      <SafeAreaView
        style={[
          ui.screen,
          { backgroundColor: p['surface-100'] },
          workoutId !== null && { display: 'none' },
        ]}
      >
        {editing && detail.data ? (
          <KeyboardAvoidingView
            style={ui.screen}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <CustomExerciseForm
              accountId={accountId}
              exercise={detail.data}
              bodyPartOptions={bodyPartGroups.data?.items ?? []}
              backLabel={t('training.cancel_a25d0b')}
              onCancel={() => setEditing(false)}
              onSaved={(updated) => {
                queryClient.setQueryData(['training', accountId, 'exercise', exerciseId], updated);
                void queryClient.invalidateQueries({
                  queryKey: ['training', accountId, 'exercises'],
                });
                void queryClient.invalidateQueries({
                  queryKey: ['training', accountId, 'body-parts'],
                });
                void queryClient.invalidateQueries({
                  queryKey: ['training', accountId, 'routines'],
                });
                onUpdated?.(updated);
                setEditing(false);
              }}
            />
          </KeyboardAvoidingView>
        ) : (
          <ScrollView contentContainerStyle={ui.content}>
            <PageHeader
              title={detail.data?.name ?? ''}
              backLabel={t('training.back_c16499')}
              navigationLabel={t('training.back_c16499')}
              onBack={onClose}
              meta={
                detail.data?.is_custom ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: spacing['space-2'],
                    }}
                  >
                    <Badge label={t('training.originCustom')} icon="person-outline" tone="brand" />
                    {detail.data.creator ? (
                      <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                        {t('training.createdBy', {
                          name: detail.data.creator.display_name || `#${detail.data.creator.id}`,
                        })}
                      </Text>
                    ) : null}
                  </View>
                ) : undefined
              }
              actions={
                detail.data?.is_custom && (detail.data.is_creator ?? !detail.data.creator) ? (
                  <IconButton
                    icon="ellipsis-vertical"
                    label={t('training.exerciseActions')}
                    onPress={() => {
                      remove.reset();
                      setActionsMode('menu');
                    }}
                  />
                ) : undefined
              }
            />
            {detail.isPending ? <Loading /> : null}
            {detail.isError ? (
              <Failure
                error={detail.error}
                retry={() => {
                  void detail.refetch();
                }}
              />
            ) : null}
            {detail.data ? (
              <>
                <View accessibilityRole="tablist" style={ui.row}>
                  {(['Instructions', 'History', 'Evolution'] as const).map((value) => (
                    <AnimatedTextSelector
                      key={value}
                      label={
                        es
                          ? {
                              Instructions: 'Instrucciones',
                              History: 'Historial',
                              Evolution: 'Evolución',
                            }[value]
                          : value
                      }
                      selected={tab === value}
                      role="tab"
                      reduceMotion={reduceMotion}
                      equalWidth
                      onPress={() => setTab(value)}
                    />
                  ))}
                </View>
                {tab === 'History' ? (
                  <ExerciseHistory
                    accountId={accountId}
                    exerciseId={exerciseId}
                    onOpenWorkout={setWorkoutId}
                  />
                ) : null}
                {tab === 'Evolution' ? (
                  <ExerciseEvolution
                    accountId={accountId}
                    exerciseId={exerciseId}
                    activityType={detail.data.activity_type}
                  />
                ) : null}
                {tab === 'Instructions' ? (
                  <ExerciseInstructions accountId={accountId} exercise={detail.data} />
                ) : null}
                {onAdd ? (
                  <AppAction
                    variant="positive"
                    icon="add"
                    label={t('training.add_8d5f06')}
                    accessibilityLabel={t('dynamicMessages.add_345e7a', {
                      value1: detail.data.name,
                    })}
                    onPress={() => {
                      if (detail.data) onAdd(detail.data);
                    }}
                  />
                ) : null}
              </>
            ) : null}
          </ScrollView>
        )}
        {actionsMode && detail.data ? (
          <CustomExerciseActionsDialog
            name={detail.data.name}
            mode={actionsMode}
            deleting={remove.isPending}
            deleteError={remove.error}
            onClose={closeActions}
            onEdit={() => {
              setActionsMode(null);
              setEditing(true);
            }}
            onAskDelete={() => {
              remove.reset();
              setActionsMode('confirmDelete');
            }}
            onBackToMenu={() => {
              remove.reset();
              setActionsMode('menu');
            }}
            onConfirmDelete={() => remove.mutate()}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function CustomExerciseActionsDialog({
  name,
  mode,
  deleting,
  deleteError,
  onClose,
  onEdit,
  onAskDelete,
  onBackToMenu,
  onConfirmDelete,
}: Readonly<{
  name: string;
  mode: 'menu' | 'confirmDelete';
  deleting: boolean;
  deleteError: unknown;
  onClose: () => void;
  onEdit: () => void;
  onAskDelete: () => void;
  onBackToMenu: () => void;
  onConfirmDelete: () => void;
}>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  const errorText =
    deleteError instanceof ApiError && deleteError.status === 409
      ? t('training.deleteExerciseInUse')
      : t('training.couldNotDeleteExercise');

  if (mode === 'confirmDelete') {
    return (
      <AppDialog title={t('training.deleteExerciseTitle')} busy={deleting} onClose={onClose}>
        <Text style={[textStyles.body, { color: p.ink }]}>
          {t('training.deleteExerciseConfirm', { name })}
        </Text>
        {deleteError ? (
          <Text accessibilityRole="alert" style={[textStyles['body-sm'], { color: p.danger }]}>
            {errorText}
          </Text>
        ) : null}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: spacing['space-3'],
          }}
        >
          <AppAction
            compact
            label={t('training.keepExercise')}
            disabled={deleting}
            onPress={onBackToMenu}
          />
          <AppAction
            compact
            variant="danger"
            icon="trash-outline"
            label={deleting ? t('training.deletingExercise') : t('training.deleteExerciseAction')}
            disabled={deleting}
            onPress={onConfirmDelete}
          />
        </View>
      </AppDialog>
    );
  }

  return (
    <AppDialog title={name} busy={deleting} onClose={onClose}>
      <View style={{ gap: spacing['space-3'] }}>
        <AppAction
          label={t('training.editExerciseAction')}
          icon="pencil-outline"
          onPress={onEdit}
        />
        <AppAction
          variant="danger"
          label={t('training.deleteExerciseAction')}
          icon="trash-outline"
          onPress={onAskDelete}
        />
      </View>
    </AppDialog>
  );
}

function ExerciseInstructions({
  accountId,
  exercise,
}: Readonly<{ accountId: number; exercise: Exercise }>) {
  const p = usePalette();
  const language = useLanguage();
  const t = getTranslation(language);
  return (
    <>
      <ExerciseMedia
        accountId={accountId}
        name={exercise.name}
        videoUrl={exercise.video_url}
        imageUrl={exercise.image_url}
      />
      {exercise.overview ? (
        <Text style={[textStyles.body, { color: p.ink }]}>{exercise.overview}</Text>
      ) : null}
      <View style={ui.gap}>
        {exercise.body_parts?.length ? (
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {t('training.bodyParts_aa2a01')}:{' '}
            {exercise.body_parts.map((value) => catalogueLabel(value, language)).join(' · ')}
          </Text>
        ) : null}
        {exercise.equipments?.length ? (
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
            {t('training.equipment_0cd9d5')}:{' '}
            {exercise.equipments.map((value) => catalogueLabel(value, language)).join(' · ')}
          </Text>
        ) : null}
      </View>
      <Text style={[ui.heading, { color: p.ink }]}>{t('training.instructions_37a236')}</Text>
      {exercise.instructions?.length ? (
        exercise.instructions.map((text, i) => (
          <Text key={text} style={[textStyles.body, { color: p.ink }]}>
            {i + 1}. {text}
          </Text>
        ))
      ) : (
        <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
          {t('training.noInstructionsAvailable_bfe88c')}
        </Text>
      )}
    </>
  );
}
