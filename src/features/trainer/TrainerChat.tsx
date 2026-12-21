import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PageHeader } from '@/components/PageHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { Failure } from '@/features/training/components/ui';
import { useLanguage } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';
import { trainerApi, type Question } from './api';

function CoachBadge({ label }: Readonly<{ label: string }>) {
  const p = usePalette();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: spacing['space-1'],
        paddingHorizontal: spacing['space-2'],
        paddingVertical: 2,
        borderRadius: radii['radius-pill'],
        borderWidth: 1,
        backgroundColor: p['brand-soft'],
        borderColor: p.brand,
      }}
    >
      <MaterialCommunityIcons name="robot" size={12} color={p['brand-ink']} />
      <Text style={[textStyles.caption, { color: p['brand-ink'] }]}>{label}</Text>
    </View>
  );
}

export function TrainerChat({
  accountId,
  bottomOffset = 112,
  renderTrigger,
}: Readonly<{
  accountId: number;
  bottomOffset?: number;
  renderTrigger?: (open: () => void) => React.ReactNode;
}>) {
  const [visible, setVisible] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const language = useLanguage();
  const es = language === 'es';
  const p = usePalette();
  const cache = useQueryClient();
  const key = ['trainer', accountId];
  const history = useQuery({
    queryKey: key,
    enabled: visible,
    queryFn: ({ signal }) => trainerApi.history(signal),
  });
  const analysis = useMutation({
    mutationFn: ({ question, requestId }: { question: Question; requestId: string }) =>
      trainerApi.analyze(question, language, requestId),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: key });
    },
  });
  const questions = (lang: string): Record<Question, string> =>
    lang === 'es'
      ? {
          weight_loss: '¿Por qué no pierdo el peso que me gustaría?',
          muscle_gain: '¿Por qué no consigo ganar músculo?',
        }
      : {
          weight_loss: 'Why am I not losing the weight I want?',
          muscle_gain: 'Why am I not gaining muscle?',
        };

  return (
    <>
      {renderTrigger ? (
        renderTrigger(() => setVisible(true))
      ) : (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            bottom: bottomOffset,
            right: spacing['space-4'],
            zIndex: 20,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={es ? 'Abrir entrenador IA' : 'Open AI trainer'}
            onPress={() => setVisible(true)}
            style={({ pressed }) => ({
              paddingBottom: 9,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <View
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                paddingHorizontal: spacing['space-3'],
                paddingVertical: spacing['space-2'],
                borderTopLeftRadius: radii['radius-lg'],
                borderTopRightRadius: radii['radius-lg'],
                borderBottomLeftRadius: radii['radius-lg'],
                borderBottomRightRadius: 0,
                borderWidth: 1,
                borderColor: p.line,
                backgroundColor: p['surface-200'],
              }}
            >
              <MaterialCommunityIcons name="robot" size={22} color={p['brand-ink']} />
              <Text style={[textStyles.caption, { color: p['brand-ink'], fontWeight: '700' }]}>
                trAIner
              </Text>
            </View>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                width: 10,
                height: 10,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  top: -13.14,
                  width: 20,
                  height: 20,
                  backgroundColor: p['surface-200'],
                  borderBottomWidth: 1,
                  borderColor: p.line,
                  transform: [{ rotate: '45deg' }],
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 0,
                  bottom: 0,
                  width: 1,
                  backgroundColor: p.line,
                }}
              />
            </View>
          </Pressable>
        </View>
      )}
      <Modal visible={visible} animationType="slide" onRequestClose={() => setVisible(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: p['surface-100'] }}>
          <PageHeader
            sticky
            backLabel={es ? 'Volver' : 'Back'}
            navigationLabel={es ? 'Inicio' : 'Feed'}
            onBack={() => setVisible(false)}
            leading={
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radii['radius-pill'],
                  backgroundColor: p['brand-soft'],
                  borderWidth: 1,
                  borderColor: p.brand,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MaterialCommunityIcons name="robot" size={22} color={p.brand} />
              </View>
            }
            title={es ? 'Tu entrenador IA' : 'Your AI trainer'}
            subtitle={es ? 'Tu progreso, en perspectiva' : 'Your progress, in perspective'}
          />
          <ScrollView
            ref={scroll}
            style={{ flex: 1 }}
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
            contentContainerStyle={{ padding: spacing['space-4'], gap: spacing['space-4'] }}
          >
            <SurfaceCard
              style={{
                alignSelf: 'flex-start',
                maxWidth: '94%',
                borderTopLeftRadius: radii['radius-sm'],
                gap: spacing['space-2'],
              }}
            >
              <CoachBadge label={es ? 'Entrenador Kinetix' : 'Kinetix coach'} />
              <Text style={[textStyles.body, { color: p.ink }]}>
                {es
                  ? 'Hola 👋 ¿En qué te gustaría centrarte? Revisaré tus comidas y entrenamientos de los últimos 30 días para ayudarte a dar el siguiente paso.'
                  : 'Hi 👋 What would you like to focus on? I’ll review your meals and workouts from the last 30 days to help you take the next step.'}
              </Text>
            </SurfaceCard>
            {history.isPending && <ActivityIndicator color={p.brand} />}
            {history.isError && (
              <Failure error={history.error} retry={() => void history.refetch()} />
            )}
            {history.data?.length === 0 && (
              <Text style={[textStyles['body-sm'], { color: p['ink-muted'], textAlign: 'center' }]}>
                {es ? 'Tus análisis aparecerán aquí.' : 'Your analyses will appear here.'}
              </Text>
            )}
            {history.data?.map((item) => (
              <View key={item.id} style={{ gap: spacing['space-3'] }}>
                <Text style={[textStyles.caption, { color: p['ink-muted'], textAlign: 'center' }]}>
                  {new Date(item.created_at).toLocaleString(language, {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
                <View
                  style={{
                    alignSelf: 'flex-end',
                    maxWidth: '86%',
                    backgroundColor: p.brand,
                    borderRadius: radii['radius-lg'],
                    borderBottomRightRadius: radii['radius-sm'],
                    paddingHorizontal: spacing['space-4'],
                    paddingVertical: spacing['space-3'],
                    marginLeft: spacing['space-8'],
                  }}
                >
                  <Text style={[textStyles.body, { color: p['on-brand'], fontWeight: '600' }]}>
                    {questions(item.language)[item.question]}
                  </Text>
                </View>
                <SurfaceCard
                  style={{
                    alignSelf: 'flex-start',
                    maxWidth: '94%',
                    borderTopLeftRadius: radii['radius-sm'],
                    gap: spacing['space-3'],
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: spacing['space-2'],
                    }}
                  >
                    <CoachBadge label={es ? 'Entrenador Kinetix' : 'Kinetix coach'} />
                    <Text style={[textStyles.caption, { color: p['ink-muted'] }]}>
                      {item.metrics.start} – {item.metrics.end} · {item.metrics.food_days_logged}/
                      {Math.round(
                        (Date.parse(item.metrics.end) - Date.parse(item.metrics.start)) / 86400000,
                      ) + 1}{' '}
                      {es ? 'días' : 'days'}
                    </Text>
                  </View>
                  <View style={{ gap: spacing['space-1'] }}>
                    <Text style={[textStyles.label, { color: p.brand }]}>
                      {item.language === 'es' ? 'Análisis' : 'Assessment'}
                    </Text>
                    <Text style={[textStyles.body, { color: p.ink }]}>
                      {item.answer.assessment}
                    </Text>
                  </View>
                  <View style={{ gap: spacing['space-1'] }}>
                    <Text style={[textStyles.label, { color: p.brand }]}>
                      {item.language === 'es' ? 'Qué puedes hacer' : 'What you can do'}
                    </Text>
                    <Text style={[textStyles.body, { color: p.ink }]}>{item.answer.solution}</Text>
                  </View>
                  <View
                    style={{
                      backgroundColor: p['surface-300'],
                      borderRadius: radii['radius-md'],
                      paddingHorizontal: spacing['space-3'],
                      paddingVertical: spacing['space-2'],
                    }}
                  >
                    <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                      {item.answer.data_quality}
                    </Text>
                  </View>
                </SurfaceCard>
              </View>
            ))}
            {analysis.isPending && (
              <View style={{ gap: spacing['space-3'] }}>
                <View
                  style={{
                    alignSelf: 'flex-end',
                    maxWidth: '86%',
                    borderRadius: radii['radius-lg'],
                    borderBottomRightRadius: radii['radius-sm'],
                    paddingHorizontal: spacing['space-4'],
                    paddingVertical: spacing['space-3'],
                    backgroundColor: p.brand,
                  }}
                >
                  <Text style={[textStyles.body, { color: p['on-brand'], fontWeight: '600' }]}>
                    {analysis.variables && questions(language)[analysis.variables.question]}
                  </Text>
                </View>
                <SurfaceCard
                  style={{
                    alignSelf: 'flex-start',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing['space-3'],
                  }}
                >
                  <ActivityIndicator color={p.brand} />
                  <Text accessibilityRole="alert" style={[textStyles.body, { color: p.ink }]}>
                    {es ? 'Analizando tus registros…' : 'Analyzing your records…'}
                  </Text>
                </SurfaceCard>
              </View>
            )}
            {analysis.isError && (
              <Failure
                error={analysis.error}
                retry={() => analysis.variables && analysis.mutate(analysis.variables)}
              />
            )}
          </ScrollView>
          <View
            style={{
              padding: spacing['space-4'],
              gap: spacing['space-3'],
              borderTopWidth: 1,
              borderTopColor: p.line,
              backgroundColor: p['surface-200'],
            }}
          >
            <Text style={[textStyles.label, { color: p['ink-muted'] }]}>
              {es ? '¿Qué quieres revisar?' : 'What would you like to review?'}
            </Text>
            {(Object.keys(questions(language)) as Question[]).map((question) => (
              <Pressable
                key={question}
                accessibilityRole="button"
                accessibilityLabel={questions(language)[question]}
                accessibilityState={{ disabled: analysis.isPending }}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing['space-3'],
                  minHeight: sizes['tap-min'],
                  padding: spacing['space-3'],
                  borderWidth: 1,
                  borderColor: p['line-strong'],
                  borderRadius: radii['radius-lg'],
                  backgroundColor: pressed ? p['surface-300'] : p['surface-100'],
                  opacity: analysis.isPending ? 0.5 : 1,
                })}
                disabled={analysis.isPending}
                onPress={() => analysis.mutate({ question, requestId: randomUUID() })}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: radii['radius-md'],
                    backgroundColor: p['brand-soft'],
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={question === 'weight_loss' ? 'trending-down' : 'trending-up'}
                    size={18}
                    color={p.brand}
                  />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[textStyles.label, { color: p.ink }]}>
                    {question === 'weight_loss'
                      ? es
                        ? '¿Por qué no pierdo peso?'
                        : 'Why am I not losing weight?'
                      : es
                        ? '¿Por qué no gano músculo?'
                        : 'Why am I not gaining muscle?'}
                  </Text>
                  <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
                    {question === 'weight_loss'
                      ? es
                        ? 'Revisar calorías, comidas y evolución'
                        : 'Review calories, intake and progress'
                      : es
                        ? 'Revisar entrenamientos, volumen y proteína'
                        : 'Review workouts, volume and protein'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={p['ink-muted']} />
              </Pressable>
            ))}
            <Text style={[textStyles.caption, { color: p['ink-muted'], textAlign: 'center' }]}>
              {es
                ? 'Resumen enviado a OpenAI · Orientación, no diagnóstico médico'
                : 'Summary sent to OpenAI · Coaching, not medical diagnosis'}
            </Text>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}
