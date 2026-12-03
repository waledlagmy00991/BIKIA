'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken } from '@/api/client';
import {
  killTimelines,
  playExit,
  playIntro,
  playIntroToSide,
  playToFront,
  playToSide,
  resetScene,
  sceneState,
  setFinalState,
  setSideState,
  skipIntro,
  skipIntroToSide,
} from '@/lib/animation/scene-state';
import FlairButton from '@bikia/ui/FlairButton';
import LoginForm from './LoginForm';
import BikiaLogo from '@/components/brand/BikiaLogo';
import LanguageSwitch from '@/components/navbar/LanguageSwitch';
import RegisterForm from '@/components/auth/RegisterForm';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';
import { usePreferences } from '@/components/providers/PreferencesProvider';

const IndustrialScene = dynamic(() => import('../scene/IndustrialScene'), { ssr: false });

const PATH = { login: '/login', register: '/register', forgot: '/forgot-password', reset: '/reset-password' };
const TITLE_KEY = { login: 'login.docTitle', register: 'register.docTitle', forgot: 'forgot.docTitle', reset: 'reset.docTitle' };

const viewFromPath = (path) => {
  if (path.startsWith('/login')) return 'login';
  if (path.startsWith('/register')) return 'register';
  if (path.startsWith('/forgot-password')) return 'forgot';
  if (path.startsWith('/reset-password')) return 'reset';
  return null;
};

const hasWebGL = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};

export default function LoginExperience({ initialView = 'login', nextPath = '/dashboard' }) {
  const router = useRouter();
  const { lang, dir, t } = usePreferences();
  const portal = useRef(null);
  const ready = useRef(false);
  const reduced = useRef(false);
  const skipTapped = useRef(false);

  const [mode, setMode] = useState('pending');
  const [phase, setPhase] = useState('loading');

  useEffect(() => {
    if (initialView === 'login' && getAccessToken()) {
      router.replace(nextPath);
    }
  }, [initialView, nextPath, router]);
  const [covered, setCovered] = useState(false);
  const [formHidden, setFormHidden] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [compact, setCompact] = useState(false);
  const [view, setView] = useState(initialView);
  const [stage, setStage] = useState('login');
  const [sideForm, setSideForm] = useState(null);
  const [reducedMo, setReducedMo] = useState(false);

  const wanted = useRef(initialView);
  const shown = useRef('login');
  const busy = useRef(false);
  const phaseRef = useRef('loading');
  const cfRef = useRef(false);
  const instantSide = useRef(initialView !== 'login');
  const containerForms = mode === 'webgl' && !reducedMo;

  useEffect(() => {
    reduced.current = sceneState.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReducedMo(reduced.current);
    router.prefetch(nextPath);
    return killTimelines;
  }, [router, nextPath]);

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
    if (mode === 'static') {
      setPhase('ready');
      return;
    }

    if (mode !== 'webgl') return;

    const t = setTimeout(() => {
      if (!ready.current) setMode('static');
    }, 12000);

    return () => clearTimeout(t);
  }, [mode]);

  const onSceneReady = useCallback(() => {
    resetScene();

    ready.current = true;

    if (reduced.current) {
      setFinalState();
      setPhase('ready');
      return;
    }

    setPhase('intro');

    if (instantSide.current) {
      playIntroToSide(
        () => {
          setSideForm(wanted.current);
          shown.current = wanted.current;
          setStage('side');
        },
        () => {
          instantSide.current = false;
          setPhase('ready');
        },
      );
    } else playIntro(() => setPhase('ready'));
  }, []);

  const onAuthenticated = useCallback(() => {
    setPhase('exiting');
    setTimeout(() => setFormHidden(true), mode === 'webgl' && !reduced.current ? 120 : 0);

    const goDashboard = () => {
      router.push(nextPath);
      router.refresh();
    };

    if (mode !== 'webgl' || reduced.current) {
      setCovered(true);
      setTimeout(goDashboard, 700);
      return;
    }

    playExit(() => setCovered(true), goDashboard);
  }, [mode, router, nextPath]);

  const onSkipIntro = useCallback(() => {
    if (skipTapped.current || !ready.current) return;
    skipTapped.current = true;
    setSkipped(true);
    if (instantSide.current) {
      skipIntroToSide(() => {
        setSideForm(wanted.current);
        shown.current = wanted.current;
        setStage('side');
        instantSide.current = false;
        setPhase('ready');
      });
    } else skipIntro(() => setPhase('ready'));
  }, []);

  const sync = useCallback(() => {
    if (busy.current || !cfRef.current || phaseRef.current !== 'ready') return;
    const target = wanted.current;
    const from = shown.current;

    if (target === from) return;

    busy.current = true;
    shown.current = target;

    const finish = () => {
      busy.current = false;
      sync();
    };

    if (from === 'login') {
      if (instantSide.current) {
        instantSide.current = false;
        setSideForm(target);
        shown.current = target;
        setSideState();
        setStage('side');
        busy.current = false;
        return;
      }

      setSideForm(target);
      setStage('toSide');
      playToSide(() => setStage('side'), finish);
    } else if (target === 'login') {
      setStage('toFront');
      playToFront(() => {
        setStage('login');
        setSideForm(null);
      }, finish);
    } else {
      setStage('toFront');
      setTimeout(() => {
        setSideForm(target);
        setStage('side');
        finish();
      }, 380);
    }
  }, []);

  const request = useCallback(
    (target, push) => {
      wanted.current = target;
      setView(target);
      if (push && window.location.pathname !== PATH[target]) {
        window.history.pushState({ bikia: target }, '', PATH[target]);
      }
      document.title = t(TITLE_KEY[target]);
      sync();
    },
    [sync, t],
  );

  useEffect(() => {
    phaseRef.current = phase;
    cfRef.current = containerForms;
    sync();
  }, [phase, containerForms, sync]);

  useEffect(() => {
    if (!containerForms) return;
    const onPop = () => {
      const target = viewFromPath(window.location.pathname);
      if (target) request(target, false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && wanted.current !== 'login') request('login', true);
    };

    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
    };
  }, [containerForms, request]);

  const showForm = phase === 'ready';
  const loginStage = stage === 'login' && (view === 'login' || !containerForms);
  const fallbackAccount = !containerForms && mode !== 'pending' && view !== 'login';
  const sceneFormVisible = !formHidden && (phase === 'ready' || phase === 'exiting');

  return (
    <main lang={lang} dir="ltr" className={`stage ${compact ? 'is-compact' : ''} ${mode === 'static' ? '' : 'is-3d'}`}>
      <div className="photo-bg" aria-hidden />
      <Link href="/" className={`home-link ${phase === 'exiting' || covered ? 'is-hidden' : ''}`}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
        {t('login.home')}
      </Link>
      <div className={`auth-lang ${phase === 'exiting' || covered ? 'is-hidden' : ''}`}>
        <LanguageSwitch />
      </div>
      {mode === 'webgl' && (
        <div className="canvas-wrap">
          <IndustrialScene lang={lang} onReady={onSceneReady} formVisible={sceneFormVisible && loginStage} interactive={showForm && loginStage} onAuthenticated={onAuthenticated} portal={portal} onNavigate={containerForms ? (to) => request(to, true) : undefined} sideForm={sideForm} sideVisible={stage === 'side'} onSideBack={() => request('login', true)} onAccountDone={() => { router.push(nextPath); router.refresh(); }} />
          <div ref={portal} className="html-portal" />
        </div>
      )}
      <div className="vignette" aria-hidden />

      {mode === 'webgl' && (
        <section dir={dir} className={`hero ${phase === 'ready' && loginStage ? '' : 'is-hidden'}`}>
          <div className="hero-brand">
            <BikiaLogo tagline={t('login.tagline')} />
          </div>
          <h1>
            <span className="hl">{t('login.hl1')}</span>
            <span className="hl2">{t('login.hl2')}</span>
          </h1>
        </section>
      )}

      {mode !== 'webgl' && (
        <div className={`login-anchor login-static ${showForm ? 'is-in' : ''} ${phase === 'exiting' ? 'is-out' : ''}`} inert={!showForm}>
          <div className={`login-card${fallbackAccount ? ' is-account' : ''}`}>
            <div className="login-inner">
              <section dir={dir} className="hero hero-static">
                <div className="hero-brand">
                  <BikiaLogo tagline={t('login.tagline')} />
                </div>
                <h1>
                  <span className="hl">{t('login.hl1')}</span>
                  <span className="hl2">{t('login.hl2')}</span>
                </h1>
              </section>
              {(view === 'register' || view === 'forgot' || view === 'reset') && !containerForms ? view === 'register' ? <RegisterForm lang={lang} onBack={() => request('login', true)} /> : view === 'reset' ? <ResetPasswordForm lang={lang} onBack={() => request('login', true)} /> : <ForgotPasswordForm lang={lang} onBack={() => request('login', true)} /> : <LoginForm lang={lang} onAuthenticated={onAuthenticated} onNavigate={fallbackAccount ? (to) => request(to, true) : undefined} />}
            </div>
          </div>
        </div>
      )}

      {phase === 'intro' && !skipped && (
        <div className="skip-wrap">
          <FlairButton onClick={onSkipIntro}>
            {t('login.skip')}
            <svg className="skip-ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m6 6 6 6-6 6M13 6l6 6-6 6" />
            </svg>
          </FlairButton>
        </div>
      )}
      <div className={`boot ${phase === 'loading' ? '' : 'is-gone'}`} aria-hidden={phase !== 'loading'}>
        <span>{t('login.boot')}</span>
        <i />
      </div>
      <div className={`cover ${covered ? 'is-on' : ''}`} aria-hidden>
        <span>{t('login.cover')}</span>
      </div>
    </main>
  );
}
