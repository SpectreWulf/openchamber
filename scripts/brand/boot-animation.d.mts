export type BootTiming = { minimumTotal: number; enter: number; exit: number; limit: number };
export const BOOT_TIMING: BootTiming;
export const BOOT_STORAGE_KEY: string;
export const bootAnimationScript: (page: 'splash' | 'app', timing?: BootTiming) => string;
