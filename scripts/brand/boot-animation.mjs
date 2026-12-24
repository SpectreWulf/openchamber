// The desktop boot animation: the logo cube waits closed, then opens and the app
// rises out of it. One inline script draws it in both startup documents, the
// Electron splash and the web index.html. See DOCUMENTATION.md, *Boot animation*.

import { CUBE_HALF_WIDTH, FLAT_TIER_OPACITY, TIER_SCALES } from './geometry.mjs';

/** `minimumTotal` runs from the splash's first script to the end of the exit. */
export const BOOT_TIMING = { minimumTotal: 0, enter: 850, exit: 650, limit: 10_000 };

export const BOOT_STORAGE_KEY = 'oc-boot-t0';

// The logo is drawn at 1.2 times its own units. Seen from the isometric angle, a
// cube edge spans its half-width times the square root of two.
const EDGE = Number((CUBE_HALF_WIDTH * 1.2 * Math.SQRT2).toFixed(1));
const HALF = `translateZ(${EDGE / 2}px)`;
const WALLS = { left: `rotateY(-90deg) ${HALF}`, right: HALF };
const LAYER = 2147483000;

const CSS = `
.oc-boot{position:fixed;inset:0;overflow:hidden;color:var(--splash-stroke);--glow:var(--splash-stroke);user-select:none}
#oc-boot-back{z-index:${LAYER}}
#root.oc-boot-rising{position:relative;z-index:${LAYER + 1}}
#oc-boot-front{z-index:${LAYER + 2}}
#root.oc-boot-rising~.oc-boot{pointer-events:none}
#root.oc-boot-rising .cm-cursorLayer{visibility:hidden}
.oc-boot-fill,.oc-boot-paper{position:absolute;inset:0;background:var(--splash-background)}
.oc-boot-paper{opacity:0;box-shadow:0 0 60px rgb(0 0 0/.5)}
.oc-boot-layer{position:absolute;inset:0;display:grid;place-items:center;transform-origin:50% calc(50% - 32px);will-change:transform,opacity}
.oc-boot-layer>*{grid-area:1/1}
.oc-boot-cube{position:relative;width:${EDGE}px;height:${EDGE}px;transform-style:preserve-3d;transform:rotateX(-35.264deg) rotateY(45deg)}
.oc-boot-face,.oc-boot-lid,.oc-boot-side{position:absolute;inset:0;box-sizing:border-box}
.oc-boot-face,.oc-boot-lid{transform-style:preserve-3d}
.oc-boot-skin{border:2.4px solid currentColor;background:var(--splash-background)}
.oc-boot-skin::before{content:"";position:absolute;inset:0;background:currentColor;opacity:var(--shade,.1)}
.oc-boot-rear{visibility:hidden}
.oc-boot-cast{background:currentColor;opacity:0}
.oc-boot-lid{transform-origin:right}
.oc-boot-side{backface-visibility:hidden}
.oc-boot-in{transform:rotateY(180deg) translateZ(1px);background:color-mix(in srgb,var(--glow) 35%,white);--shade:0}
.oc-boot-tier{position:absolute;background:currentColor}
.oc-boot-glow{position:absolute;left:50%;bottom:calc(50% - 3px);width:620px;height:300px;margin-left:-310px;opacity:0;clip-path:polygon(0 0,100% 0,calc(50% + 50px) calc(100% - 29px),50% 100%,calc(50% - 50px) calc(100% - 29px));background:radial-gradient(circle at 50% 100%,white 40px,color-mix(in srgb,var(--glow) 60%,white) 95px,color-mix(in srgb,var(--glow) 45%,transparent) 170px,transparent 300px)}
`.trim();

const face = (transform, className = 'oc-boot-skin', style = '') => (
  `<div class="oc-boot-face ${className}" style="transform:${transform};${style}"></div>`
);
const tiers = TIER_SCALES.map((scale, i) => (
  `<div class="oc-boot-tier" style="inset:${Number(((1 - scale) * 50).toFixed(1))}%;opacity:${FLAT_TIER_OPACITY[i]}"></div>`
)).join('');

// Paint order: rear walls, light, lid, the app (`#root`), front walls.
const backHtml = (fill) => (
  `<div class="oc-boot" id="oc-boot-back" aria-hidden="true">${fill ? '<div class="oc-boot-fill"></div>' : ''}<div class="oc-boot-layer">`
  + `<div class="oc-boot-cube oc-boot-rear">${face(`rotateY(180deg) ${HALF}`)}${face(`rotateY(90deg) ${HALF}`)}${face(`rotateX(-90deg) ${HALF}`)}</div>`
  + '<div class="oc-boot-glow"></div>'
  + `<div class="oc-boot-cube"><div class="oc-boot-face" style="transform:rotateX(90deg) ${HALF}"><div class="oc-boot-lid">`
  + `<div class="oc-boot-side oc-boot-skin">${tiers}</div><div class="oc-boot-side oc-boot-in oc-boot-skin"></div>`
  + '</div></div></div></div><div class="oc-boot-paper"></div></div>'
);
const FRONT_HTML = '<div class="oc-boot" id="oc-boot-front" aria-hidden="true"><div class="oc-boot-layer"><div class="oc-boot-cube">'
  + face(WALLS.left) + face(WALLS.right, 'oc-boot-skin', '--shade:.16')
  + face(WALLS.left, 'oc-boot-cast') + face(WALLS.right, 'oc-boot-cast')
  + '</div></div></div>';

// Runs inside the page from its own source text, so it uses nothing but `K` and
// the page's globals.
/* eslint-disable no-empty */
export const runBootAnimation = (K) => {
  const { enter, exit, minimumTotal, limit } = K.timing;
  const now = Date.now();
  let started = now;
  let stored = null;
  const markDone = () => {
    try { sessionStorage.setItem(K.key, 'done'); } catch {
      try { sessionStorage.removeItem(K.key); } catch {}
    }
  };
  try { stored = sessionStorage.getItem(K.key); } catch {}
  if (K.app) {
    started = Number(stored);
    if (!window.__OPENCHAMBER_ELECTRON__ || !(started > 0)) return;
    // The shell may load the app twice while starting; both loads are of type
    // `navigate`. Only a reload is not a continuation of the splash.
    if (performance.getEntriesByType('navigation')[0]?.type !== 'navigate') {
      markDone();
      return;
    }
  } else if (stored) {
    started = Number(stored);
    if (!(started > 0)) return;
  } else {
    try { sessionStorage.setItem(K.key, String(now)); } catch {}
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.getElementById('root');
  const timers = [];
  const anims = [];
  const pulses = [];
  const nodes = [];
  let observer;
  let limitTimer;
  let isReady = false;
  let skipWanted = false;
  let opened = false;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    observer?.disconnect();
    removeEventListener('pointerdown', onInput, true);
    removeEventListener('keydown', onInput, true);
    delete window.__OPENCHAMBER_BOOT_ANIMATION__;
    anims.forEach((anim) => { anim.onfinish = null; anim.cancel(); });
    nodes.forEach((node) => node.remove());
    root?.classList.remove('oc-boot-rising');
    markDone();
    // Whatever measured itself inside the scaled app measures again.
    if (opened) dispatchEvent(new Event('resize'));
  };
  const guard = (run) => () => {
    try { run(); } catch (error) { console.warn('Boot animation failed:', error); finish(); }
  };
  const onInput = (event) => {
    if (event.repeat || ['Alt', 'Control', 'Meta', 'Shift'].includes(event.key)) return;
    skipWanted = true;
    if (isReady) finish();
  };

  guard(() => {
    const insert = (html) => {
      document.body.insertAdjacentHTML('beforeend', html);
      nodes.push(document.body.lastElementChild);
      return document.body.lastElementChild;
    };
    insert(`<style>${K.css}</style>`);
    const back = insert(K.back);
    const front = insert(K.front);
    const all = (name) => [...back.getElementsByClassName(name), ...front.getElementsByClassName(name)];
    const layers = all('oc-boot-layer');
    const tierNodes = all('oc-boot-tier');
    // `elapsed` seeks into the animation, so both documents share one clock.
    const add = (el, frames, delay, duration, easing = 'ease-in-out', elapsed = 0, extra = {}) => {
      const anim = el.animate(frames, { delay, duration, easing, fill: 'both', ...extra });
      if (elapsed) anim.currentTime = elapsed;
      anims.push(anim);
      return anim;
    };

    if (!reduced) {
      const elapsed = Math.max(0, now - started);
      for (const layer of layers) add(layer, [{ opacity: 0 }, { opacity: 1 }], 0, 300, 'ease-out', elapsed);
      tierNodes.forEach((tier, i) => {
        const rest = K.tiers[i];
        add(tier, [{ opacity: 0 }, { opacity: rest }], 200 + i * 130, 350, 'ease-out', elapsed);
        pulses.push(add(tier, [{ opacity: rest }, { opacity: rest * .35 }, { opacity: rest }], enter, 800, 'ease-in-out', elapsed,
          { iterations: Infinity, fill: 'none' }));
      });
      all('oc-boot-cast').forEach((cast, i) => {
        const wall = i ? K.walls.right : K.walls.left;
        add(cast, [
          { opacity: 0, transform: `${wall} translateZ(0px)` },
          { opacity: .16, offset: .4 },
          { opacity: .16, transform: `${wall} translateZ(20px)` },
        ], 200, enter - 200, 'cubic-bezier(.2,.8,.2,1)', elapsed);
      });
    }
    if (!K.app) return;

    const open = () => {
      opened = true;
      markDone();
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--primary-base').trim();
      if (accent) back.style.setProperty('--glow', accent);
      const settling = tierNodes.map((tier) => getComputedStyle(tier).opacity);
      pulses.forEach((pulse) => pulse.cancel());
      if (Date.now() - started > enter) {
        tierNodes.forEach((tier, i) => add(tier, [{ opacity: settling[i] }, { opacity: K.tiers[i] }], 0, exit * .1, 'ease-out', 0, { fill: 'none' }));
      }
      all('oc-boot-rear')[0].style.visibility = 'visible';
      add(all('oc-boot-lid')[0], [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(118deg)' }], 0, exit * .4, 'cubic-bezier(.5,0,.2,1)');
      add(all('oc-boot-glow')[0], [{ opacity: 0 }, { opacity: .95 }], exit * .12, exit * .35);

      // One continuous move. Scale grows by a constant ratio, because linear
      // growth from a tiny size looks like a jump. The box zooms with the app
      // and has faded out before it is large enough to be costly to draw.
      const small = Math.min(26 / innerWidth, 17 / innerHeight);
      const start = exit * .14;
      const length = exit - start;
      const STEPS = 90;
      const BOX_MAX = 8;
      const appFrames = [];
      const boxFrames = [];
      const boxFade = [];
      let fadeFrom = 0;
      for (let step = 0; step <= STEPS; step += 1) {
        const t = step / STEPS;
        const rise = 1 - (1 - Math.min(t / .45, 1)) ** 3;
        const u = Math.max(0, (t - .1) / .9);
        const grow = 1 - (1 - u) ** 3 * (1 + 3 * u);
        const scale = small ** (1 - grow);
        const zoom = scale / small;
        const centred = (scale - small) / (1 - small);
        appFrames.push({ transform: `translateY(${-32 * (1 - centred) + 54 * (1 - rise) * zoom}px) scale(${scale})` });
        const boxZoom = Math.min(zoom, BOX_MAX);
        boxFrames.push({ transform: `translateY(${32 * (boxZoom * small - small) / (1 - small)}px) scale(${boxZoom})` });
        if (zoom <= 2) fadeFrom = t;
        else boxFade.push({ opacity: 1 - Math.min(Math.log(zoom / 2) / Math.log(BOX_MAX / 2), 1), offset: (t - fadeFrom) / (1 - fadeFrom) });
      }
      const paper = all('oc-boot-paper')[0];
      root.classList.add('oc-boot-rising');
      for (const el of [paper, root]) {
        add(el, [{ opacity: 0 }, { opacity: 1 }], start, exit * .08);
        add(el, appFrames, start, length, 'linear');
      }
      for (const layer of layers) {
        add(layer, boxFrames, start, length, 'linear', 0, { fill: 'forwards' });
        add(layer, [{ opacity: 1 }, ...boxFade], start + length * fadeFrom, length * (1 - fadeFrom), 'linear', 0, { fill: 'forwards' });
      }
      // A window with a translucent background gets it back at the very end.
      for (const el of [paper, all('oc-boot-fill')[0]]) {
        add(el, [{ opacity: 1 }, { opacity: 0 }], exit * .88, exit * .12, 'linear', 0, { fill: 'forwards' });
      }
      anims[anims.length - 1].onfinish = finish;
      timers.push(setTimeout(finish, exit + 1000));
    };

    addEventListener('pointerdown', onInput, true);
    addEventListener('keydown', onInput, true);
    window.__OPENCHAMBER_BOOT_ANIMATION__ = {
      ready: guard(() => {
        if (isReady || finished) return;
        isReady = true;
        observer?.disconnect();
        clearTimeout(limitTimer);
        if (reduced || skipWanted) finish();
        else timers.push(setTimeout(guard(open), Math.max(0, started + minimumTotal - exit - Date.now())));
      }),
      skip: finish,
    };
    // React's first commit removes `#initial-loading`. Until then the server may
    // legitimately still be starting; after it, a missing signal is a bug.
    const loading = document.getElementById('initial-loading');
    const watchMounted = () => {
      if (loading?.isConnected) return;
      observer.disconnect();
      limitTimer = setTimeout(finish, limit);
      timers.push(limitTimer);
    };
    observer = new MutationObserver(watchMounted);
    observer.observe(root, { childList: true });
    watchMounted();
  })();
};
/* eslint-enable no-empty */

/** The inline script for one document: `splash` (Electron) or `app` (index.html). */
export const bootAnimationScript = (page, timing = BOOT_TIMING) => {
  const app = page === 'app';
  const config = { app, key: BOOT_STORAGE_KEY, timing, css: CSS, back: backHtml(app), front: FRONT_HTML, walls: WALLS, tiers: FLAT_TIER_OPACITY };
  // `<` is escaped so no string inside can close the script element.
  return `(${runBootAnimation.toString()})(${JSON.stringify(config).replaceAll('<', '\\u003c')})`;
};
