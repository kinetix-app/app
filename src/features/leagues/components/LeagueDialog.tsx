import React from 'react';
import { AppDialog } from '@/components/AppDialog';

export function LeagueDialog({
  title,
  children,
  onClose,
  busy = false,
}: React.PropsWithChildren<{
  title: string;
  onClose: () => void;
  busy?: boolean;
}>) {
  return (
    <AppDialog title={title} onClose={onClose} busy={busy}>
      {children}
    </AppDialog>
  );
}
