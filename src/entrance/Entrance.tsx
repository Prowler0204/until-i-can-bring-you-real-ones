import { useCallback, useEffect, useRef, useState } from 'react';
import { usePrivate, PUBLIC_DEFAULTS } from '../private/content';
import { useSettings, prefersReducedMotion, resolvedTheme } from '../app/settings';
import { sfx } from '../audio/sfx';
import { TITLE } from '../app/constants';
import { setCovered } from '../app/cover';
import SkyCanvas from '../sky/SkyCanvas';
import type { EntranceLook, EntranceScene } from './scene';
import './entrance.css';

/**
 * The entrance: a sealed letter on a table out under the night sky, lit by a candle. Touching the seal
 * warms the wax, the paper burns away from it, and the embers rise into the sky as stars while the
 * view tilts up to the title. Skippable at any moment (Skip or Escape); reduced-motion users get a
 * still scene and a quiet cross-fade; without WebGL the title simply waits under the stars.
 */

type Phase = 'loading' | 'idle' | 'burning' | 'revealed' | 'leaving';

const LOOKS: Record<'midnight' | 'dusk', Omit<EntranceLook, 'name'>> = {
  // navy wax with gilt relief
  midnight: { wax: [24, 34, 74], waxEdge: [44, 60, 118], ink: '#1b2440' },
  // dusty purple wax with gilt relief
  dusk: { wax: [70, 52, 88], waxEdge: [112, 90, 128], ink: '#2e2436' },
};

export default function Entrance({ onDone, onLeave }: { onDone: () => void; onLeave?: () => void }) {
  // the site starts building behind the title once it has settled in (shaders compile in parallel,
  // so the stars keep moving), and is ready by the time "Open your flowers" is pressed
  const pack = usePrivate((s) => s.pack);
  const motion = useSettings((s) => s.motion);
  const visits = useSettings((s) => s.visits);
  const theme = useSettings((s) => s.theme);
  const reduced = prefersReducedMotion(motion);
  const skyTheme = resolvedTheme(theme) === 'dusk' ? 'dusk' : 'midnight';
  const glRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<EntranceScene | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [sealPos, setSealPos] = useState<{ x: number; y: number; r: number } | null>(null);
  const lines = pack?.welcomeLines?.length ? pack.welcomeLines : PUBLIC_DEFAULTS.welcomeLines;
  const welcome = lines[visits % lines.length];
  const name = pack?.recipientName ? `for ${pack.recipientName}` : 'for you';

  useEffect(() => {
    if (phase !== 'revealed') return;
    const id = setTimeout(() => onLeave?.(), 2600);
    return () => clearTimeout(id);
  }, [phase, onLeave]);

  const finish = useCallback(() => {
    setPhase('leaving');
    onLeave?.();
    setCovered(false);
    setTimeout(onDone, reduced ? 200 : 1100);
  }, [onDone, onLeave, reduced]);

  const open = useCallback(() => {
    const s = sceneRef.current;
    if (!s) return;
    sfx('envelope');
    if (reduced) {
      setPhase('revealed');
      return;
    }
    s.start();
  }, [reduced]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      if ((e.key === 'Enter' || e.key === ' ') && phase === 'idle' && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [finish, open, phase]);

  useEffect(() => {
    // a fresh canvas per mount: a disposed scene forces its context lost, and a lost canvas can't be reused
    const canvas = document.createElement('canvas');
    glRef.current!.appendChild(canvas);
    let cancelled = false;
    let scene: EntranceScene | null = null;
    const onResize = () => {
      if (!scene) return;
      scene.resize();
      setSealPos(scene.sealScreen());
    };
    (async () => {
      try {
        const { createEntranceScene } = await import('./scene');
        const s = await createEntranceScene(
          canvas,
          { ...LOOKS[skyTheme], name },
          {
            reduced,
            mobile: Math.min(window.innerWidth, window.innerHeight) < 600,
            onPhase: (p) => setPhase((cur) => (cur === 'leaving' ? cur : p)),
            onEmber: () => sfx('ember'),
          },
        );
        if (cancelled) {
          s.dispose();
          return;
        }
        scene = s;
        sceneRef.current = s;
        setSealPos(s.sealScreen());
        setPhase((cur) => (cur === 'loading' ? 'idle' : cur));
        window.addEventListener('resize', onResize);
      } catch {
        // no WebGL (or it failed): the title waits under the stars
        if (!cancelled) setPhase('revealed');
      }
    })();
    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      sceneRef.current = null;
      // release the GL context right away so it never counts against the browser's limit
      scene?.dispose();
      canvas.remove();
    };
  }, [name, reduced, skyTheme]);

  return (
    <div className={'entrance phase-' + phase + (reduced ? ' is-reduced' : '')} role="dialog" aria-modal="true" aria-label="A letter for you">
      {/* the sky exists from the start, but only appears as the view lifts off the table */}
      {phase !== 'loading' && <SkyCanvas intensity={1} theme={skyTheme} reduced={reduced} className=" entrance-sky" />}
      <div ref={glRef} className="entrance-gl" aria-hidden="true" />
      <div className="entrance-reveal">
        <h1 className="display entrance-title">
          {TITLE.split(' ').map((w, i) => (
            <span key={i} style={{ animationDelay: `${0.1 + i * 0.11}s` }}>
              {w}
            </span>
          ))}
        </h1>
        <p className="entrance-welcome">{welcome}</p>
        <button className="btn gold entrance-enter" onClick={finish} tabIndex={phase === 'revealed' ? 0 : -1}>
          Open your flowers
        </button>
      </div>
      {phase === 'idle' && sealPos && (
        <button
          className="seal-hit"
          style={{ left: sealPos.x, top: sealPos.y, width: Math.max(56, sealPos.r * 2.2), height: Math.max(56, sealPos.r * 2.2) }}
          onClick={open}
          aria-label="Break the seal and open the letter"
        >
          <span className="seal-ring" />
        </button>
      )}
      {phase === 'idle' && <p className="entrance-hint">Touch the seal</p>}
      <button className="btn small ghost entrance-skip" onClick={finish}>
        Skip
      </button>
    </div>
  );
}
