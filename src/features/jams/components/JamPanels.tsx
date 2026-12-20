import React from 'react';
import { JamInvitationScreen } from './JamInvitationScreen';
import { JamScreen, type JamWorkoutActions } from './JamScreen';
import { JamsScreen } from './JamsScreen';

export type JamView =
  | { kind: 'list' }
  | { kind: 'detail'; id: number; link?: string | null }
  | { kind: 'invite'; token: string };

/** The Jam screens shown over the Workout tab; `onChange(null)` returns to the routines. */
export function JamPanels({
  accountId,
  view,
  active,
  workoutActions,
  onChange,
}: Readonly<{
  accountId: number;
  view: JamView;
  active: boolean;
  workoutActions: JamWorkoutActions;
  onChange: (view: JamView | null) => void;
}>) {
  if (view.kind === 'invite')
    return (
      <JamInvitationScreen
        accountId={accountId}
        token={view.token}
        active={active}
        onJoined={(id) => onChange({ kind: 'detail', id })}
        onBack={() => onChange(null)}
      />
    );
  if (view.kind === 'detail')
    return (
      <JamScreen
        key={view.id}
        accountId={accountId}
        jamId={view.id}
        initialLink={view.link}
        active={active}
        workoutActions={workoutActions}
        onBack={() => onChange({ kind: 'list' })}
      />
    );
  return (
    <JamsScreen
      accountId={accountId}
      active={active}
      onOpen={(id, link) => onChange({ kind: 'detail', id, link })}
      onBack={() => onChange(null)}
    />
  );
}
