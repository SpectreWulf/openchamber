declare global {
  interface Window {
    __OPENCHAMBER_BOOT_ANIMATION__?: { ready: () => void; skip: () => void };
  }
}

export const signalBootReady = (): void => window.__OPENCHAMBER_BOOT_ANIMATION__?.ready();

export const skipBootAnimation = (): void => window.__OPENCHAMBER_BOOT_ANIMATION__?.skip();
