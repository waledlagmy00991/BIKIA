'use client';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { killTimelines, playExit, playIntro, resetScene, sceneState, setFinalState, skipIntro } from '@/lib/animation/scene-state';
import FlairButton from '@/components/ui/FlairButton';
import LoginForm from './LoginForm';
import BikiaLogo from './BikiaLogo';

const IndustrialScene = dynamic(() => import('../scene/IndustrialScene'), { ssr: false });
type Phase = 'loading' | 'intro' | 'ready' | 'exiting';

/* start webgl */
const hasWebGL = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };
/* end webgl */

/* start component */
export default function LoginExperience() {
  const router = useRouter();
  const portal = useRef<HTMLDivElement>(null!), ready = useRef(false), reduced = useRef(false);
  const [mode, setMode] = useState<'pending' | 'webgl' | 'static'>('pending');
  const [phase, setPhase] = useState<Phase>('loading');
  const [covered, setCovered] = useState(false);
  const [formHidden, setFormHidden] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [compact, setCompact] = useState(false);

  /* start effects */
  useEffect(() => {
    reduced.current = sceneState.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    router.prefetch('/dashboard');
    return killTimelines;
  }, [router]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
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
    playIntro(() => setPhase('ready'));
  }, []);

  const onAuthenticated = useCallback(() => {
    setPhase('exiting');
    // fade the form out
    setTimeout(() => setFormHidden(true), mode === 'webgl' && !reduced.current ? 120 : 0);
    if (mode !== 'webgl' || reduced.current) { setCovered(true); setTimeout(() => router.push('/dashboard'), 700); return; }
    playExit(() => setCovered(true), () => router.push('/dashboard'));
  }, [mode, router]);

  const onSkipIntro = useCallback(() => {
    setSkipped(true);
    skipIntro(() => setPhase('ready'));
  }, []);
  /* end scene callbacks */

  /* start render */
  const showForm = phase === 'ready';
  const sceneFormVisible = !formHidden && (phase === 'ready' || phase === 'exiting');
  return (
    <main className={`stage ${compact ? 'is-compact' : ''}`}>
      {/* start background */}
      <div className="photo-bg" aria-hidden />
      {mode === 'webgl' && (
        <div className="canvas-wrap">
          <IndustrialScene onReady={onSceneReady} formVisible={sceneFormVisible} interactive={showForm} onAuthenticated={onAuthenticated} portal={portal} />
          {/* portal node for drei <Html> */}
          <div ref={portal} className="html-portal" />
        </div>
      )}
      <div className="vignette" aria-hidden />
      {/* end background */}

      {/* start hero */}
      {mode === 'webgl' && (
        <section className={`hero ${phase === 'ready' ? '' : 'is-hidden'}`}>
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
          <div className="login-card">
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
              <LoginForm onAuthenticated={onAuthenticated} />
            </div>
          </div>
        </div>
      )}

      {phase === 'intro' && !skipped && (
        <div className="skip-wrap">
          <FlairButton onClick={onSkipIntro}>Skip intro</FlairButton>
        </div>
      )}
      <div className={`boot ${phase === 'loading' ? '' : 'is-gone'}`} aria-hidden={phase !== 'loading'}><span>Bikia</span><i /></div>
      <div className={`cover ${covered ? 'is-on' : ''}`} aria-hidden><span>Preparing your workspace…</span></div>
      {/* end fallback + overlays */}
    </main>
  );
}
/* end component */
