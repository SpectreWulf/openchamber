import React, { act } from 'react';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { createRoot, type Root } from 'react-dom/client';
import type { GateState } from '@/components/auth/sessionAuthGateState';
import type { DesktopBootView } from '@/lib/desktopBoot';
import { useAuthScreenEntry } from './useAuthScreenEntry';
import { useInitialLoadingScreen } from './useInitialLoadingScreen';

let dom: Window;
let root: Root;
let signals: string[];
const originalFetch = globalThis.fetch;

beforeEach(() => {
  dom = new Window({ url: 'http://localhost' });
  Object.assign(globalThis, {
    window: dom,
    document: dom.document,
    navigator: dom.navigator,
    HTMLElement: dom.HTMLElement,
    Element: dom.Element,
    Node: dom.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  globalThis.fetch = Object.assign(async () => new Response('', { status: 503 }), originalFetch);
  signals = [];
  Object.assign(dom, {
    __OPENCHAMBER_BOOT_ANIMATION__: {
      ready: () => { signals.push('ready'); },
      skip: () => { signals.push('skip'); },
    },
  });
  root = createRoot(document.createElement('div'));
});

afterEach(async () => {
  await act(async () => root.unmount());
  globalThis.fetch = originalFetch;
  dom.close();
});

function AuthScreen({ state }: { state: GateState }) {
  useAuthScreenEntry(state, false, React.useRef<HTMLInputElement>(null));
  return null;
}

function AppStart({ bootView }: { bootView: DesktopBootView }) {
  useInitialLoadingScreen({ isDesktopRuntime: true, bootInjectionStatus: 'valid', bootView, initRetryExhausted: false });
  return null;
}

test('sign-in is usable at once: the boot animation is skipped, not opened', async () => {
  await act(async () => root.render(<AuthScreen state="pending" />));
  expect(signals).toEqual([]);
  await act(async () => root.render(<AuthScreen state="locked" />));
  expect(signals).toEqual(['skip']);
});

test('the first-launch chooser is usable at once: the boot animation is skipped, not opened', async () => {
  await act(async () => root.render(<AppStart bootView={{ screen: 'chooser' }} />));
  expect(signals).toEqual(['skip']);
});

test('the main app opens the boot animation', async () => {
  await act(async () => root.render(<AppStart bootView={{ screen: 'main' }} />));
  expect(signals).toEqual(['ready']);
});
