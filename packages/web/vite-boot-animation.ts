import type { Plugin } from 'vite';
import { bootAnimationScript } from '../../scripts/brand/boot-animation.mjs';

const MARKER = '<!-- openchamber:boot-animation -->';

export const bootAnimationPlugin = (): Plugin => ({
  name: 'openchamber-boot-animation',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace(MARKER, () => `<script>${bootAnimationScript('app')}</script>`),
  },
});
