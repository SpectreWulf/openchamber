import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { BOOT_STORAGE_KEY, bootAnimationScript } from '../../../../scripts/brand/boot-animation.mjs';

const TIMING = { minimumTotal: 0, enter: 850, exit: 650, limit: 10_000 };
const START = 1_000_000;

type FakeAnimation = { currentTime: number; onfinish: (() => void) | null; cancelled: boolean; cancel: () => void };
type PageWindow = { __OPENCHAMBER_ELECTRON__?: object; __OPENCHAMBER_BOOT_ANIMATION__?: { ready: () => void; skip: () => void } };
type Timer = { at: number; run: () => void };

let dom: Window;
let page: PageWindow;
let now: number;
let timers: Map<number, Timer>;
let animations: FakeAnimation[];
let observers: Set<() => void>;
let warnings: unknown[];
let storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
let reducedMotion: boolean;
let navigationType: string;

const at = (id: string) => dom.document.getElementById(id);
const fakeAnimate = (animate: () => FakeAnimation) => Object.defineProperty(dom.HTMLElement.prototype, 'animate', { value: animate, configurable: true });
const covered = () => at('oc-boot-back') !== null;
const opening = () => at('root')!.classList.contains('oc-boot-rising');

const advance = (ms: number) => {
  const end = now + ms;
  for (;;) {
    const due = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    timers.delete(due[0]);
    now = due[1].at;
    due[1].run();
  }
  now = end;
};

const run = (documentKind: 'splash' | 'app', timing = TIMING) => {
  let nextTimer = timers.size + now;
  const globals = {
    window: page,
    document: dom.document,
    sessionStorage: storage,
    matchMedia: () => ({ matches: reducedMotion }),
    performance: { getEntriesByType: () => [{ type: navigationType }] },
    getComputedStyle: dom.getComputedStyle.bind(dom),
    addEventListener: dom.addEventListener.bind(dom),
    removeEventListener: dom.removeEventListener.bind(dom),
    dispatchEvent: dom.dispatchEvent.bind(dom),
    Event: dom.Event,
    innerWidth: 1280,
    innerHeight: 800,
    Date: { now: () => now },
    setTimeout: (callback: () => void, ms: number) => {
      nextTimer += 1;
      timers.set(nextTimer, { at: now + ms, run: callback });
      return nextTimer;
    },
    clearTimeout: (id: number) => timers.delete(id),
    MutationObserver: class {
      constructor(private readonly callback: () => void) {}
      observe() { observers.add(this.callback); }
      disconnect() { observers.delete(this.callback); }
    },
    console: { warn: (...args: unknown[]) => warnings.push(args) },
  };
  new Function(...Object.keys(globals), bootAnimationScript(documentKind, timing))(...Object.values(globals));
};

const mountReact = () => {
  at('initial-loading')?.remove();
  for (const notify of [...observers]) notify();
};

/** Nothing of the animation is left: no element, class, timer, observer or API. */
const expectClean = () => {
  expect(dom.document.querySelectorAll('.oc-boot').length).toBe(0);
  expect(dom.document.querySelectorAll('body > style').length).toBe(0);
  expect(at('root')!.className).toBe('');
  expect(timers.size).toBe(0);
  expect(observers.size).toBe(0);
  expect(animations.every((animation) => animation.cancelled)).toBe(true);
  expect(page.__OPENCHAMBER_BOOT_ANIMATION__).toBeUndefined();
};

beforeEach(() => {
  dom = new Window({ url: 'http://localhost' });
  dom.document.body.innerHTML = '<div id="root"><div id="initial-loading"></div></div>';
  page = { __OPENCHAMBER_ELECTRON__: {} };
  now = START;
  timers = new Map();
  animations = [];
  observers = new Set();
  warnings = [];
  reducedMotion = false;
  navigationType = 'navigate';
  const values = new Map<string, string>();
  storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
  fakeAnimate(() => {
    const animation: FakeAnimation = { currentTime: 0, onfinish: null, cancelled: false, cancel: () => { animation.cancelled = true; } };
    animations.push(animation);
    return animation;
  });
});

afterEach(() => dom.close());

test('the splash starts the clock once: a splash reload keeps the first start', () => {
  run('splash');
  expect(storage.getItem(BOOT_STORAGE_KEY)).toBe(String(START));
  now += 3000;
  run('splash');
  expect(storage.getItem(BOOT_STORAGE_KEY)).toBe(String(START));
});

test('the app document continues the splash animation where it was', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START - 400));
  run('app');
  expect(covered()).toBe(true);
  expect(animations.every((animation) => animation.currentTime === 400)).toBe(true);
});

test('no animation outside the desktop shell, in a window without a splash, or after it has played', () => {
  run('app');
  expect(covered()).toBe(false);

  storage.setItem(BOOT_STORAGE_KEY, 'done');
  run('app');
  run('splash');
  expect(covered()).toBe(false);

  storage.setItem(BOOT_STORAGE_KEY, String(START));
  delete page.__OPENCHAMBER_ELECTRON__;
  run('app');
  expect(covered()).toBe(false);
});

test('blocked storage: without a verified splash the app shows no animation', () => {
  const blocked = () => { throw new Error('blocked'); };
  storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  run('app');
  expect(covered()).toBe(false);
  expectClean();
});

test('the shell loading the app a second time while starting continues the cube', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START - 400));
  run('app');
  dom.document.querySelectorAll('.oc-boot, body > style').forEach((node) => node.remove());
  animations = [];
  now += 300;
  run('app');
  expect(covered()).toBe(true);
  expect(animations.every((animation) => animation.currentTime === 700)).toBe(true);
});

test('a reload before the app is ready does not play the cube, and neither does a later load', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START - 400));
  navigationType = 'reload';
  run('app');
  expect(covered()).toBe(false);
  expectClean();

  navigationType = 'navigate';
  run('app');
  expect(covered()).toBe(false);
});

test('the ten second limit does not cut an opening that has started', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app');
  mountReact();
  advance(TIMING.limit - 100);
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  advance(TIMING.exit);
  expect(opening()).toBe(true);
  advance(1000);
  expectClean();
});

test('React mounting after the ready signal does not start the limit', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app', { ...TIMING, limit: 100 });
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  mountReact();
  advance(TIMING.exit);
  expect(opening()).toBe(true);
});

test('ready opens at once without a minimum, even during the entrance, and leaves nothing behind', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START - 100));
  let resizes = 0;
  dom.addEventListener('resize', () => { resizes += 1; });
  run('app');
  mountReact();
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  advance(0);
  expect(opening()).toBe(true);
  expect(storage.getItem(BOOT_STORAGE_KEY)).toBe('done');
  animations.find((animation) => animation.onfinish)!.onfinish!();
  expectClean();
  expect(resizes).toBe(1);
});

test('the minimum counts from the splash to the end of the opening', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START - 500));
  run('app', { ...TIMING, minimumTotal: 2000 });
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  advance(2000 - 650 - 500 - 1);
  expect(opening()).toBe(false);
  advance(1);
  expect(opening()).toBe(true);
});

test('a timer cleans up when the end event never fires', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app');
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  advance(TIMING.exit + 1000);
  expectClean();
});

test('without a ready signal the cube leaves ten seconds after React mounts, not before', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app');
  advance(60_000);
  expect(covered()).toBe(true);
  mountReact();
  advance(TIMING.limit - 1);
  expect(covered()).toBe(true);
  advance(1);
  expectClean();
});

test('a key press skips once the app is ready, and is not swallowed', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app', { ...TIMING, minimumTotal: 2000 });
  const press = (key: string) => {
    const event = new dom.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    dom.document.body.dispatchEvent(event);
    return event.defaultPrevented;
  };
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  press('Shift');
  expect(covered()).toBe(true);
  expect(press('a')).toBe(false);
  expectClean();
});

test('a click before the app is ready waits for it, then skips the opening', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app');
  dom.document.body.dispatchEvent(new dom.Event('pointerdown', { bubbles: true }));
  expect(covered()).toBe(true);
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  expectClean();
});

test('clicks reach the app while it rises, but not before', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app');
  // happy-dom keeps old computed styles when a sibling's class changes, so match the rule itself.
  const rule = '#root.oc-boot-rising~.oc-boot';
  const passing = () => ['oc-boot-back', 'oc-boot-front'].map((id) => at(id)!.matches(rule));
  expect(bootAnimationScript('app')).toContain(`${rule}{pointer-events:none}`);
  expect(passing()).toEqual([false, false]);
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  advance(0);
  expect(passing()).toEqual([true, true]);
});

test('the composer cursor is hidden only while the app rises', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app');
  at('root')!.insertAdjacentHTML('beforeend', '<div class="cm-cursorLayer"></div>');
  const rule = '#root.oc-boot-rising .cm-cursorLayer';
  const hidden = () => dom.document.querySelector('.cm-cursorLayer')!.matches(rule);
  expect(bootAnimationScript('app')).toContain(`${rule}{visibility:hidden}`);
  expect(hidden()).toBe(false);
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  advance(0);
  expect(hidden()).toBe(true);
  page.__OPENCHAMBER_BOOT_ANIMATION__!.skip();
  expect(hidden()).toBe(false);
});

test('an error screen is uncovered at once', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app');
  page.__OPENCHAMBER_BOOT_ANIMATION__!.skip();
  expectClean();
});

test('reduced motion: a still cube, then the app, without a minimum', () => {
  reducedMotion = true;
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app', { ...TIMING, minimumTotal: 2000 });
  expect(covered()).toBe(true);
  expect(animations.length).toBe(0);
  page.__OPENCHAMBER_BOOT_ANIMATION__!.ready();
  expectClean();
});

test('a failing animation removes itself', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  fakeAnimate(() => { throw new Error('no animations'); });
  run('app');
  expect(warnings.length).toBe(1);
  expectClean();
});

test('decorative, inert and small', () => {
  storage.setItem(BOOT_STORAGE_KEY, String(START));
  run('app');
  for (const id of ['oc-boot-back', 'oc-boot-front']) expect(at(id)!.getAttribute('aria-hidden')).toBe('true');
  for (const script of [bootAnimationScript('splash'), bootAnimationScript('app')]) {
    expect(script.toLowerCase().includes('</script')).toBe(false);
    expect(Buffer.byteLength(script)).toBeLessThanOrEqual(12 * 1024);
  }
});
