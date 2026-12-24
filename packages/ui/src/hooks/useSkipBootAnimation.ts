import React from 'react';
import { skipBootAnimation } from '@/lib/bootAnimation';

export const useSkipBootAnimation = (showsError: boolean): void => {
  React.useEffect(() => {
    if (showsError) skipBootAnimation();
  }, [showsError]);
};
