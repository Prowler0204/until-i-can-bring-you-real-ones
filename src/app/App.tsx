import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { setCovered } from './cover';
import { useRoute, href } from './router';
import { useSettings, resolvedTheme, prefersReducedMotion } from './settings';
import { Toasts, Icon, BrandMark } from './ui';
import SkyCanvas from '../sky/SkyCanvas';
import { usePrivate } from '../private/content';
import '../studio/studio.css';
import '../pages/pages.css';

const Atelier = lazy(() => import('../pages/Atelier'));
const Studio = lazy(() => import('../pages/Studio'));
const Library = lazy(() => import('../pages/Library'));
const Collection = lazy(() => import('../pages/Collection'));
const Keepsakes = lazy(() => import('../pages/Keepsakes'));
const Preferences = lazy(() => import('../pages/Preferences'));
const Setup = lazy(() => import('../pages/Setup'));
const Receive = lazy(() => import('../pages/Receive'));
const ContactSheet = lazy(() => import('../pages/ContactSheet'));
const Entrance = lazy(() => import('../entrance/Entrance'));

import { TITLE } from './constants';

const NAV = [
  { path: '/', label: 'Atelier', icon: Icon.home },
  { path: '/library', label: 'Library', icon: Icon.library },
  { path: '/studio', label: 'Studio', icon: Icon.studio },
  { path: '/collection', label: 'Collection', icon: Icon.collection },
  { path: '/keepsakes', label: 'Keepsakes', icon: Icon.letter },
];

const THEME_COLOR = {
  daylight: '#e2d8c6',
  midnight: '#0a1222',
  dusk: '#18161b',
};

let entranceShownThisLoad = false;

/** Start fetching the opening (component and 3D scene) at once, in parallel, so nothing waits in line. */
function preloadEntrance() {
  void import('../entrance/Entrance');
  void import('../entrance/scene');
}

export default function App() {
  const route = useRoute();
  const theme = useSettings((s) => s.theme);
  const motion = useSettings((s) => s.motion);
  const setS = useSettings((s) => s.set);
  const introEvery = useSettings((s) => s.introOnEveryVisit);
  const visits = useSettings((s) => s.visits);
  const [, force] = useState(0);
  const resolved = resolvedTheme(theme);
  const reduced = prefersReducedMotion(motion);
  const loadPrivate = usePrivate((s) => s.load);
  const [entrance, setEntrance] = useState(() => {
    if (entranceShownThisLoad) return false;
    const h = window.location.hash;
    const direct = h.startsWith('#/gift') || h.startsWith('#/contact') || h.startsWith('#/setup') || h.includes('noentrance');
    const show = !direct && (introEvery || visits === 0);
    if (show) preloadEntrance();
    return show;
  });
  // While the opening plays, the site itself isn't mounted: nothing flashes behind the letter, and the
  // GPU and main thread are the opening's alone. The site mounts as the opening fades away.
  const [siteReady, setSiteReady] = useState(() => !entrance);
  // the opening clears this itself the moment it starts to leave
  useLayoutEffect(() => {
    if (entrance) setCovered(true);
  }, [entrance]);

  useEffect(() => {
    loadPrivate();
    setS({ visits: visits + 1 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[resolved]);
  }, [resolved, reduced]);

  useEffect(() => {
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const f = () => force((x) => x + 1);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [theme]);

  useEffect(() => {
    const onReplay = () => {
      preloadEntrance();
      setEntrance(true);
    };
    window.addEventListener('replay-entrance', onReplay);
    return () => window.removeEventListener('replay-entrance', onReplay);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.path]);

  // the top bar is see-through over the sky until the page scrolls under it
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 8);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, []);

  if (route.path === '/contact')
    return (
      <Suspense fallback={null}>
        <ContactSheet />
      </Suspense>
    );

  const cycleTheme = () => {
    const order = ['midnight', 'daylight', 'dusk'] as const;
    setS({
      theme: order[(order.indexOf(resolved) + 1) % order.length],
      themeChosen: true,
    });
  };
  const ThemeIcon = resolved === 'midnight' ? Icon.moon : resolved === 'dusk' ? Icon.dusk : Icon.sun;
  const studio = route.path === '/studio';

  const entranceEl = entrance && (
    <Suspense fallback={<div className="entrance-shell" aria-hidden="true" />}>
      <Entrance
        onLeave={() => setSiteReady(true)}
        onDone={() => {
          entranceShownThisLoad = true;
          setSiteReady(true);
          setCovered(false);
          setEntrance(false);
        }}
      />
    </Suspense>
  );

  return (
    <div className={'app route-' + (route.path.slice(1) || 'home')}>
      {siteReady && (
        <>
          <SkyCanvas intensity={1} theme={resolved} reduced={reduced} />
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          <header className={'topbar' + (scrolled ? ' scrolled' : '')}>
            <a className="brand" href={href('/')} aria-label={TITLE + ', home'}>
              <BrandMark />
              <span className="brand-name">{TITLE}</span>
            </a>
            <nav className="nav" aria-label="Main">
              {NAV.map((n) => (
                <a key={n.path} href={href(n.path)} aria-current={route.path === n.path ? 'page' : undefined}>
                  {n.label}
                </a>
              ))}
            </nav>
            <div className="topbar-actions">
              <button className="btn icon small ghost" onClick={cycleTheme} aria-label={`Theme: ${resolved}. Change theme`} title="Change theme">
                <ThemeIcon />
              </button>
              <SoundToggle />
              <a className="btn icon small ghost" href={href('/preferences')} aria-label="Preferences" title="Preferences">
                <Icon.settings />
              </a>
            </div>
          </header>
          <main id="main" className={studio ? 'main-studio' : ''}>
            <Suspense fallback={<div className="page-loading" aria-busy="true" />}>
              {route.path === '/' && <Atelier />}
              {route.path === '/studio' && <Studio />}
              {route.path === '/library' && <Library />}
              {route.path === '/collection' && <Collection />}
              {route.path === '/keepsakes' && <Keepsakes />}
              {route.path === '/preferences' && <Preferences />}
              {route.path === '/setup' && <Setup />}
              {route.path === '/gift' && <Receive payload={route.rest} />}
              {!['/', '/studio', '/library', '/collection', '/keepsakes', '/preferences', '/setup', '/gift'].includes(route.path) && (
                <div className="page">
                  <h1 className="display">There is no page at this address.</h1>
                  <p>
                    <a href={href('/')}>Return to the atelier</a>
                  </p>
                </div>
              )}
            </Suspense>
          </main>
          <nav className="mobile-nav" aria-label="Main">
            {NAV.map((n) => (
              <a key={n.path} href={href(n.path)} aria-current={route.path === n.path ? 'page' : undefined}>
                <n.icon />
                <span>{n.label}</span>
              </a>
            ))}
          </nav>
          <Toasts />
        </>
      )}
      {entranceEl}
    </div>
  );
}

function SoundToggle() {
  const sound = useSettings((s) => s.sound);
  const set = useSettings((s) => s.set);
  return (
    <button
      className="btn icon small ghost"
      onClick={() => set({ sound: !sound })}
      aria-pressed={sound}
      aria-label={sound ? 'Sound effects on. Turn off' : 'Sound effects off. Turn on'}
      title={sound ? 'Sound on' : 'Sound off'}
    >
      {sound ? <Icon.sound /> : <Icon.mute />}
    </button>
  );
}
