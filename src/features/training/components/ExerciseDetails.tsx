import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppAction } from '@/components/AppAction';
import { AppDialog } from '@/components/AppDialog';
import { Badge } from '@/components/Badge';
import { IconButton } from '@/components/IconButton';
import { PageHeader } from '@/components/PageHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { TabBar } from '@/components/TabBar';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { ApiError } from '@/services/apiClient';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';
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

  const canManageCustom = Boolean(
    detail.data?.is_custom && (detail.data.is_creator ?? !detail.data.creator),
  );
  const showAdd = Boolean(onAdd && detail.data);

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
          <>
            <PageHeader
              sticky
              title={detail.data?.name ?? ''}
              backLabel={t('training.back_c16499')}
              navigationLabel={t('training.back_c16499')}
              onBack={onClose}
              meta={
                detail.data?.is_custom ? (
                  <View style={styles.customMeta}>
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
                showAdd || canManageCustom ? (
                  <View style={styles.headerActions}>
                    {showAdd && detail.data ? (
                      <AppAction
                        variant="positive"
                        compact
                        icon="add"
                        label={t('training.add_8d5f06')}
                        accessibilityLabel={t('dynamicMessages.add_345e7a', {
                          value1: detail.data.name,
                        })}
                        onPress={() => {
                          if (detail.data) onAdd?.(detail.data);
                        }}
                      />
                    ) : null}
                    {canManageCustom ? (
                      <IconButton
                        icon="ellipsis-vertical"
                        label={t('training.exerciseActions')}
                        onPress={() => {
                          remove.reset();
                          setActionsMode('menu');
                        }}
                      />
                    ) : null}
                  </View>
                ) : undefined
              }
            />
            <ScrollView contentContainerStyle={ui.content}>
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
                  <TabBar
                    options={[
                      { value: 'Instructions', label: es ? 'Instrucciones' : 'Instructions' },
                      { value: 'History', label: es ? 'Historial' : 'History' },
                      { value: 'Evolution', label: es ? 'Evolución' : 'Evolution' },
                    ]}
                    value={tab}
                    onChange={setTab}
                  />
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
                </>
              ) : null}
            </ScrollView>
          </>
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
  const bodyParts = exercise.body_parts ?? [];
  const equipments = exercise.equipments ?? [];
  return (
    <>
      <ExerciseMedia
        accountId={accountId}
        name={exercise.name}
        videoUrl={exercise.video_url}
        imageUrl={exercise.image_url}
      />
      {exercise.overview ? <ExpandableOverview text={exercise.overview} /> : null}
      {bodyParts.length > 0 || equipments.length > 0 ? (
        <View style={styles.metaGroups}>
          {bodyParts.length > 0 ? (
            <MetadataChipGroup
              label={t('training.bodyParts_aa2a01')}
              values={bodyParts.map((value) => catalogueLabel(value, language))}
            />
          ) : null}
          {equipments.length > 0 ? (
            <MetadataChipGroup
              label={t('training.equipment_0cd9d5')}
              values={equipments.map((value) => catalogueLabel(value, language))}
            />
          ) : null}
        </View>
      ) : null}
      <View style={styles.sectionBlock}>
        <Text accessibilityRole="header" style={[textStyles['title-md'], { color: p.ink }]}>
          {t('training.instructions_37a236')}
        </Text>
        {exercise.instructions?.length ? (
          <SurfaceCard style={styles.stepsCard}>
            {exercise.instructions.map((text, i) => (
              <View
                key={`${i}-${text}`}
                style={[
                  styles.stepRow,
                  i > 0 && [styles.stepDivider, { borderTopColor: p.line }],
                ]}
              >
                <View style={[styles.stepBadge, { backgroundColor: p['brand-soft'] }]}>
                  <Text
                    style={[textStyles['label-sm'], styles.tabular, { color: p['brand-ink'] }]}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </Text>
                </View>
                <Text style={[textStyles.body, styles.stepText, { color: p.ink }]}>{text}</Text>
              </View>
            ))}
          </SurfaceCard>
        ) : (
          <SurfaceCard>
            <Text style={[textStyles.body, { color: p['ink-muted'] }]}>
              {t('training.noInstructionsAvailable_bfe88c')}
            </Text>
          </SurfaceCard>
        )}
      </View>
    </>
  );
}

const OVERVIEW_CHAR_LIMIT = 100;

function ExpandableOverview({ text }: Readonly<{ text: string }>) {
  const p = usePalette();
  const es = useLanguage() === 'es';
  const [expanded, setExpanded] = useState(false);

  if (text.length <= OVERVIEW_CHAR_LIMIT) {
    return <Text style={[textStyles.body, { color: p.ink }]}>{text}</Text>;
  }

  const trimmed = text.slice(0, OVERVIEW_CHAR_LIMIT).trimEnd();
  return (
    <Text style={[textStyles.body, { color: p.ink }]}>
      {expanded ? `${text} ` : `${trimmed}... `}
      <Text
        accessibilityRole="button"
        onPress={() => setExpanded((value) => !value)}
        style={[textStyles.label, { color: p['brand-ink'] }]}
      >
        {expanded ? (es ? 'Ver menos' : 'View less') : es ? 'Ver más' : 'View more'}
      </Text>
    </Text>
  );
}

function MetadataChipGroup({
  label,
  values,
}: Readonly<{ label: string; values: readonly string[] }>) {
  const p = usePalette();
  return (
    <View style={styles.metaGroup}>
      <Text style={[textStyles['label-sm'], { color: p['ink-muted'] }]}>{label}</Text>
      <View style={styles.chipRow}>
        {values.map((value) => (
          <View
            key={value}
            style={[styles.metaChip, { backgroundColor: p['surface-300'], borderColor: p.line }]}
          >
            <Text style={[textStyles['body-sm'], { color: p.ink }]}>{value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  customMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing['space-2'],
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-2'],
  },
  metaGroups: { gap: spacing['space-3'] },
  metaGroup: { gap: spacing['space-2'] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing['space-2'] },
  metaChip: {
    borderWidth: 1,
    borderRadius: radii['radius-sm'],
    paddingHorizontal: spacing['space-3'],
    paddingVertical: spacing['space-1'],
  },
  sectionBlock: { gap: spacing['space-3'] },
  stepsCard: { gap: spacing['space-3'] },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing['space-3'] },
  stepDivider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing['space-3'] },
  stepBadge: {
    minWidth: 28,
    height: 28,
    borderRadius: radii['radius-sm'],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing['space-1'],
  },
  stepText: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
});
