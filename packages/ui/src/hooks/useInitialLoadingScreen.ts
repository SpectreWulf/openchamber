import React from 'react';
import { signalBootReady, skipBootAnimation } from '@/lib/bootAnimation';
import { canDismissInitialLoading, type BootInjectionStatus, type DesktopBootView } from '@/lib/desktopBoot';
import { preloadFileTypeSprite } from '@/lib/fileTypeIcons';

export const useInitialLoadingScreen = ({ isDesktopRuntime, bootInjectionStatus, bootView, initRetryExhausted }: {
  isDesktopRuntime: boolean;
  bootInjectionStatus: BootInjectionStatus;
  bootView: DesktopBootView | null;
  initRetryExhausted: boolean;
}): void => {
  const bootOutcomeKnown = bootInjectionStatus === 'valid';
  const bootViewIsSetup = bootView?.screen === 'chooser' || bootView?.screen === 'recovery';

  // Splash dismissal: the shell and composer are usable before OpenCode is
  // ready, so the splash leaves as soon as the shell mounts. Desktop shells
  // still require a valid boot outcome, which picks main, chooser or recovery.
  React.useEffect(() => {
    if (!canDismissInitialLoading({
      isDesktopShell: isDesktopRuntime,
      bootOutcomeKnown,
    })) {
      return;
    }

    if (bootViewIsSetup) skipBootAnimation();
    else signalBootReady();

    // The shell is now interactive: fetch the file-type icons off the startup path.
    preloadFileTypeSprite();

    const timer = setTimeout(() => {
      const loadingElement = document.getElementById('initial-loading');
      if (loadingElement) {
        loadingElement.classList.add('fade-out');
        setTimeout(() => {
          loadingElement.remove();
        }, 300);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [isDesktopRuntime, bootOutcomeKnown, bootViewIsSetup]);

  // Deterministic malformed handling: update splash text so the user
  // sees a specific error instead of a generic spinner, but do NOT
  // dismiss the splash (that only happens on a valid outcome).
  React.useEffect(() => {
    if (!isDesktopRuntime || bootInjectionStatus !== 'malformed') {
      return;
    }

    skipBootAnimation();
    const loadingElement = document.getElementById('initial-loading');
    if (loadingElement) {
      loadingElement.textContent = 'Desktop startup failed — please restart the app.';
    }
  }, [isDesktopRuntime, bootInjectionStatus]);

  React.useEffect(() => {
    if (!initRetryExhausted) return;

    skipBootAnimation();
    const loadingElement = document.getElementById('initial-loading');
    if (loadingElement) {
      loadingElement.classList.add('fade-out');
      setTimeout(() => {
        loadingElement.remove();
      }, 300);
    }
  }, [initRetryExhausted]);
};
