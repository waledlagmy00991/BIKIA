'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { killTimelines, playExit, playIntro, playIntroToSide, playToFront, playToSide, resetScene, sceneState, setFinalState, setSideState, skipIntro, skipIntroToSide } from '@/lib/animation/scene-state';
import FlairButton from '@/components/ui/FlairButton';
import LoginForm from './LoginForm';
import BikiaLogo from '@/components/brand/BikiaLogo';
import RegisterForm from '@/components/auth/RegisterForm';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

const IndustrialScene = dynamic(() => import('../scene/IndustrialScene'), { ssr: false });

// The three screens that live on the container, and the URL each one owns. `/` is the Home page, which is a separate route.
const PATH = { login: '/login', register: '/register', forgot: '/forgot-password' };
const TITLE = { login: 'Sign in · Bikia', register: 'Create account · Bikia', forgot: 'Forgot password · Bikia' };
// Which screen a URL belongs to, or null when it is not one of ours (e.g. the user pressed Back to the Home page).
const viewFromPath = (p) => (p.startsWith('/login') ? 'login' : p.startsWith('/register') ? 'register' : p.startsWith('/forgot-password') ? 'forgot' : null);
/* end views */

/* start webgl */
const hasWebGL = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };
/* end webgl */

/* start component */
/**
 * The page behind /login, /register and /forgot-password: the 3D scene on wide screens, a flat layout on phones and small tablets.
 *
 * Two pieces of state describe what is happening:
 *   - `view`  is the screen the URL is on (login, register or forgot).
 *   - `stage` is what the container is doing about it: login | toSide (turning away) | side | toFront (turning back).
 * `request()` records the screen someone wants (and updates the URL); `sync()` then plays the matching GSAP timeline. Only one
 * transition runs at a time and it always ends on the latest request, so rapid clicks or the Back button cannot leave the
 * container half-turned.
 *
 * The 3D scene is used only where it makes sense: wide screens that support WebGL and have not asked for reduced motion.
 * Everywhere else the same screens are shown as ordinary flat pages (see `containerForms`).
 */
export default function LoginExperience({ initialView = 'login' }) {
  const router = useRouter();
  const portal = useRef(null), ready = useRef(false), reduced = useRef(false), skipTapped = useRef(false);
  const [mode, setMode] = useState('pending');
  const [phase, setPhase] = useState('loading');
  const [covered, setCovered] = useState(false);
  const [formHidden, setFormHidden] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [compact, setCompact] = useState(false);
  const [view, setView] = useState(initialView);          // the screen the URL is on
  const [stage, setStage] = useState('login');           // what the container is showing / doing
  const [sideForm, setSideForm] = useState(null);
  const [reducedMo, setReducedMo] = useState(false);
  const wanted = useRef(initialView), shown = useRef('login'), busy = useRef(false);
  const phaseRef = useRef('loading'), cfRef = useRef(false);
  // a page opened straight on Create Account / Forgot Password shows its wall immediately (no door-shut + turn on first arrival)
  const instantSide = useRef(initialView !== 'login');
  // the container shows the account forms only where the 3D scene runs (wide screens, WebGL, motion allowed);
  // everywhere else the existing flat pages are used exactly as before
  const containerForms = mode === 'webgl' && !reducedMo;

  /* start effects */
  useEffect(() => {
    reduced.current = sceneState.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReducedMo(reduced.current);
    router.prefetch('/dashboard');
    return killTimelines;
  }, [router]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const apply = () => setCompact(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    setMode(compact || !hasWebGL() ? 'static' : 'webgl');
  }, [compact]);

  useEffect(() => {
    if (mode === 'static') { setPhase('ready'); return; }
    if (mode !== 'webgl') return;
    const t = setTimeout(() => { if (!ready.current) setMode('static'); }, 12000); // scene failed to start -> accessible fallback
    return () => clearTimeout(t);
  }, [mode]);
  /* end effects */

  /* start scene callbacks */
  const onSceneReady = useCallback(() => {
    resetScene(); // start from the pre-intro pose

    ready.current = true;
    if (reduced.current) { setFinalState(); setPhase('ready'); return; }
    setPhase('intro');
    // a page opened straight on an account screen rises, turns to its long side and shows the form; otherwise the usual door intro
    if (instantSide.current) {
      playIntroToSide(
        () => { setSideForm(wanted.current); shown.current = wanted.current; setStage('side'); }, // form fades in as the wall faces the camera
        () => { instantSide.current = false; setPhase('ready'); },
      );
    } else playIntro(() => setPhase('ready'));
  }, []);

  const onAuthenticated = useCallback(() => {
    setPhase('exiting');
    // fade the form out
    setTimeout(() => setFormHidden(true), mode === 'webgl' && !reduced.current ? 120 : 0);
    if (mode !== 'webgl' || reduced.current) { setCovered(true); setTimeout(() => router.push('/dashboard'), 700); return; }
    playExit(() => setCovered(true), () => router.push('/dashboard'));
  }, [mode, router]);

  const onSkipIntro = useCallback(() => {
    if (skipTapped.current || !ready.current) return; // ignore repeat taps and taps before the intro has started
    skipTapped.current = true;
    setSkipped(true);
    if (instantSide.current) {
      skipIntroToSide(() => { setSideForm(wanted.current); shown.current = wanted.current; setStage('side'); instantSide.current = false; setPhase('ready'); });
    } else skipIntro(() => setPhase('ready'));
  }, []);

  /* start view changes */
  // one place moves the container: it only ever runs one transition at a time and always ends on the latest request
  const sync = useCallback(() => {
    if (busy.current || !cfRef.current || phaseRef.current !== 'ready') return;
    const target = wanted.current, from = shown.current;
    if (target === from) return;
    busy.current = true; shown.current = target;
    const finish = () => { busy.current = false; sync(); };
    if (from === 'login') {                                   // login -> long side
      if (instantSide.current) {                              // arrived directly on an account page: skip the door-shut + turn, show the wall at once
        instantSide.current = false;
        setSideForm(target); shown.current = target;
        setSideState();
        setStage('side'); busy.current = false;
        return;
      }
      setSideForm(target); setStage('toSide');
      playToSide(() => setStage('side'), finish);               // the form is revealed at the viewing angle, the sequence ends a moment later
    } else if (target === 'login') {                          // long side -> login
      setStage('toFront');
      playToFront(() => { setStage('login'); setSideForm(null); }, finish);
    } else {                                                  // one account form -> the other, on the same wall
      setStage('toFront');
      setTimeout(() => { setSideForm(target); setStage('side'); finish(); }, 380);
    }
  }, []);

  const request = useCallback((target, push) => {
    wanted.current = target;
    setView(target);
    if (push && window.location.pathname !== PATH[target]) window.history.pushState({ bikia: target }, '', PATH[target]);
    document.title = TITLE[target];
    sync();
  }, [sync]);

  useEffect(() => { phaseRef.current = phase; cfRef.current = containerForms; sync(); }, [phase, containerForms, sync]);

  // browser Back/Forward and Esc move the container exactly like the on-screen links
  useEffect(() => {
    if (!containerForms) return;
    const onPop = () => {
      const target = viewFromPath(window.location.pathname);
      if (target) request(target, false); // anything else (like Home) is a normal page navigation that Next.js handles
    };
    const onKey = (e) => { if (e.key === 'Escape' && wanted.current !== 'login') request('login', true); };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('keydown', onKey); };
  }, [containerForms, request]);
  /* end view changes */
  /* end scene callbacks */

  /* start render */
  // reduced motion / compact / no WebGL: the account forms live in the same sign-in card as the login form, so
  // signing up looks and sits exactly like signing in instead of a separate bolted-on card
  const showForm = phase === 'ready';
  const loginStage = stage === 'login' && (view === 'login' || !containerForms); // login form + hero belong to the front view only
  const fallbackAccount = !containerForms && mode !== 'pending' && view !== 'login';
  const sceneFormVisible = !formHidden && (phase === 'ready' || phase === 'exiting');
  // is-3d: the dark cinematic scene keeps its dark look in both themes. The forms are not translated yet, so this screen stays English / LTR.
  return (
    <main lang="en" dir="ltr" className={`stage ${compact ? 'is-compact' : ''} ${mode === 'static' ? '' : 'is-3d'}`}>
      {/* start background */}
      <div className="photo-bg" aria-hidden />
      {/* a way back to the Home page that does not touch the scene (it is a plain link, rendered outside the canvas) */}
      <Link href="/" className={`home-link ${phase === 'exiting' || covered ? 'is-hidden' : ''}`}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
        Home
      </Link>
      {mode === 'webgl' && (
        <div className="canvas-wrap">
          <IndustrialScene onReady={onSceneReady} formVisible={sceneFormVisible && loginStage} interactive={showForm && loginStage} onAuthenticated={onAuthenticated} portal={portal}
            onNavigate={containerForms ? (to) => request(to, true) : undefined}
            sideForm={sideForm} sideVisible={stage === 'side'} onSideBack={() => request('login', true)} onAccountDone={() => router.push('/dashboard')} />
          {/* portal node for drei <Html> */}
          <div ref={portal} className="html-portal" />
        </div>
      )}
      <div className="vignette" aria-hidden />
      {/* end background */}

      {/* start hero */}
      {mode === 'webgl' && (
        <section className={`hero ${phase === 'ready' && loginStage ? '' : 'is-hidden'}`}>
          <div className="hero-brand">
            <BikiaLogo tagline="Circular Economy Marketplace" />
          </div>
          <h1>
            <span className="hl">From Waste</span>
            <span className="hl2">to New Value.</span>
          </h1>
        </section>
      )}
      {/* end hero */}

      {/* start fallback + overlays */}
      {mode !== 'webgl' && (
        <div className={`login-anchor login-static ${showForm ? 'is-in' : ''} ${phase === 'exiting' ? 'is-out' : ''}`} inert={!showForm}>
          <div className={`login-card${fallbackAccount ? ' is-account' : ''}`}>
            <div className="login-inner">
              <section className="hero hero-static">
                <div className="hero-brand">
                  <BikiaLogo tagline="Circular Economy Marketplace" />
                </div>
                <h1>
                  <span className="hl">From Waste</span>
                  <span className="hl2">to New Value.</span>
                </h1>
              </section>
              {(view === 'register' || view === 'forgot') && !containerForms ? (
                view === 'register' ? <RegisterForm onBack={() => request('login', true)} /> : <ForgotPasswordForm onBack={() => request('login', true)} />
              ) : (
                <LoginForm onAuthenticated={onAuthenticated} onNavigate={fallbackAccount ? (to) => request(to, true) : undefined} />
              )}
            </div>
          </div>
        </div>
      )}

      {phase === 'intro' && !skipped && (
        <div className="skip-wrap">
          <FlairButton onClick={onSkipIntro}>Skip intro<svg className="skip-ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 6 6 6-6 6M13 6l6 6-6 6" /></svg></FlairButton>
        </div>
      )}
      <div className={`boot ${phase === 'loading' ? '' : 'is-gone'}`} aria-hidden={phase !== 'loading'}><span>Bikia</span><i /></div>
      <div className={`cover ${covered ? 'is-on' : ''}`} aria-hidden><span>Preparing your workspace…</span></div>
      {/* end fallback + overlays */}
    </main>
  );
}
/* end component */
