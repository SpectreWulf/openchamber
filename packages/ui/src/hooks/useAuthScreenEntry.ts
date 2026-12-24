import React from 'react';
import { skipBootAnimation } from '@/lib/bootAnimation';
import type { GateState } from '@/components/auth/sessionAuthGateState';

export const useAuthScreenEntry = (
  state: GateState,
  isSubmitting: boolean,
  passwordInputRef: React.RefObject<HTMLInputElement | null>,
): void => {
  React.useEffect(() => {
    if (state === 'locked' || state === 'error' || state === 'rate-limited') skipBootAnimation();
  }, [state]);

  React.useEffect(() => {
    if (state === 'locked' && !isSubmitting && passwordInputRef.current) {
      passwordInputRef.current.focus();
      passwordInputRef.current.select();
    }
  }, [state, isSubmitting, passwordInputRef]);
};
