'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { DIRS } from '@bikia/i18n/config';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './BikiaChatBot.module.css';

const HIDE_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

const COPY = {
  en: {
    dockLabel: 'Ask Bikia AI',
    title: 'Bikia Eco-Bot',
    subtitle: 'Circular Trade Assistant',
    welcome: 'Hi! I am Bikia Eco-Bot. Ask me about materials, listings, auctions, or company verification.',
    placeholder: 'Ask anything about Bikia...',
    closeLabel: 'Send Eco-Bot back',
    sendLabel: 'Send message',
    chips: ['Find scrap metals', 'How do auctions work?', 'Verify my company', 'Create a listing'],
    fallbackReply:
      'Great question! My AI brain is ready to be connected to the AI team endpoint. Meanwhile, you can explore Listings, Auctions, or verify your company from your profile.',
  },
  ar: {
    dockLabel: 'اسأل بيكيا AI',
    title: 'روبوت بيكيا البيئي',
    subtitle: 'مساعد التجارة الدائرية',
    welcome: 'أهلاً بك! أنا روبوت بيكيا. اسألني عن المواد المتاحة، الإعلانات، المزادات، أو توثيق شركتك.',
    placeholder: 'اكتب سؤالك عن بيكيا...',
    closeLabel: 'إرجاع المساعد للداخل',
    sendLabel: 'إرسال',
    chips: ['ابحث عن خردة معادن', 'إزاي المزادات بتشتغل؟', 'توثيق الشركة', 'إضافة إعلان جديد'],
    fallbackReply:
      'سؤال ممتاز! المساعد الذكي جاهز للربط مع سيرفر الـ AI الخاص بالفريق. حالياً تقدر تتصفح الإعلانات والمزادات أو توثق شركتك من حسابك.',
  },
};

function EcoBotMascot({ walking, label, onClick }) {
  return (
    <button type="button" className={styles.mascotBtn} onClick={onClick} aria-label={label}>
      <svg
        className={`${styles.mascotSvg} ${walking ? styles.isWalking : ''}`}
        viewBox="0 0 78 92"
        fill="none"
        aria-hidden
      >
        <g className={styles.legLeft}>
          <rect x="27" y="64" width="8" height="17" rx="4" fill="#1e3526" stroke="#49d464" strokeWidth="1.8" />
          <rect x="23" y="77" width="14" height="7" rx="3.5" fill="#49d464" />
        </g>
        <g className={styles.legRight}>
          <rect x="43" y="64" width="8" height="17" rx="4" fill="#1e3526" stroke="#49d464" strokeWidth="1.8" />
          <rect x="41" y="77" width="14" height="7" rx="3.5" fill="#49d464" />
        </g>
        <g className={styles.botBody}>
          <g className={styles.armLeft}>
            <rect x="9" y="42" width="10" height="20" rx="5" fill="#182c1f" stroke="#49d464" strokeWidth="1.8" />
            <circle cx="14" cy="63" r="4" fill="#49d464" />
          </g>
          <g className={styles.armRight}>
            <rect x="59" y="42" width="10" height="20" rx="5" fill="#182c1f" stroke="#49d464" strokeWidth="1.8" />
            <circle cx="64" cy="63" r="4" fill="#49d464" />
          </g>
          <line x1="39" y1="6" x2="39" y2="15" stroke="#49d464" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M39 6 C44 2, 48 5, 45 9 C42 11, 39 9, 39 6 Z" fill="#49d464" />
          <rect x="21" y="15" width="36" height="24" rx="11" fill="#142319" stroke="#49d464" strokeWidth="2.2" />
          <rect x="26" y="20" width="26" height="14" rx="6" fill="#09110c" />
          <circle className={styles.eye} cx="33" cy="27" r="3" fill="#49d464" />
          <circle className={styles.eye} cx="45" cy="27" r="3" fill="#49d464" />
          <rect x="19" y="41" width="40" height="26" rx="11" fill="#182b1f" stroke="#49d464" strokeWidth="2.2" />
          <circle cx="39" cy="54" r="7.5" fill="#0b150e" stroke="#49d464" strokeWidth="1.5" />
          <path
            d="M36 52.5 L39 49.5 L42 52.5 M42.5 55.5 L39 58.5 L35.5 55.5"
            stroke="#49d464"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </button>
  );
}

async function askBikiaAI(_prompt, fallback) {
  await new Promise((resolve) => window.setTimeout(resolve, 650));
  return fallback;
}

export default function BikiaChatBot() {
  const pathname = usePathname();
  const { lang } = usePreferences();
  const locale = lang === 'ar' ? 'ar' : 'en';
  const t = COPY[locale];
  const hidden = HIDE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  const [phase, setPhase] = useState('docked');
  const [messages, setMessages] = useState(() => [{ id: 'welcome', from: 'bot', text: COPY.en.welcome }]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const listRef = useRef(null);
  const timerRef = useRef(0);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome' ? [{ id: 'welcome', from: 'bot', text: t.welcome }] : prev,
    );
  }, [t.welcome]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, typing, phase]);

  if (hidden) return null;

  const summonBot = () => {
    if (phase !== 'docked') return;
    setPhase('walking-out');
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setPhase('open'), 850);
  };

  const dismissBot = () => {
    if (phase === 'docked' || phase === 'walking-in') return;
    setPhase('walking-in');
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setPhase('docked'), 750);
  };

  const sendText = async (raw) => {
    const text = raw.trim();
    if (!text || typing) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, from: 'user', text }]);
    setInput('');
    setTyping(true);
    const reply = await askBikiaAI(text, t.fallbackReply);
    setTyping(false);
    setMessages((prev) => [...prev, { id: `b-${Date.now()}`, from: 'bot', text: reply }]);
  };

  const onSubmit = (event) => {
    event.preventDefault();
    sendText(input);
  };

  const botClass =
    phase === 'walking-out'
      ? styles.botWalkingOut
      : phase === 'walking-in'
        ? styles.botWalkingIn
        : styles.botIdle;

  return (
    <div className={styles.root} dir={DIRS[locale]} lang={locale}>
      {phase === 'docked' ? (
        <button type="button" className={styles.dockButton} onClick={summonBot}>
          <span className={styles.dockPeek} aria-hidden>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="5" y="7" width="14" height="11" rx="4" />
              <path d="M12 3v4M9 12h.01M15 12h.01" strokeLinecap="round" />
            </svg>
          </span>
          <span>{t.dockLabel}</span>
          <span className={styles.dockDot} aria-hidden />
        </button>
      ) : (
        <div className={styles.stage}>
          {phase === 'open' && (
            <section className={styles.panel} aria-label={t.title}>
              <header className={styles.panelHead}>
                <div className={styles.headInfo}>
                  <span className={styles.headAvatar} aria-hidden>
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="5" y="7" width="14" height="11" rx="4" />
                      <path d="M12 3v4M9 12h.01M15 12h.01" strokeLinecap="round" />
                    </svg>
                  </span>
                  <div>
                    <h2 className={styles.headTitle}>{t.title}</h2>
                    <p className={styles.headSub}>{t.subtitle}</p>
                  </div>
                </div>
                <button type="button" className={styles.closeBtn} onClick={dismissBot} aria-label={t.closeLabel}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                  </svg>
                </button>
              </header>

              <div className={styles.messages} ref={listRef}>
                {messages.map((msg) => (
                  <div key={msg.id} className={msg.from === 'user' ? styles.bubbleUser : styles.bubbleBot}>
                    {msg.text}
                  </div>
                ))}
                {typing && (
                  <div className={styles.bubbleBot}>
                    <span className={styles.typing} aria-label="Typing">
                      <span />
                      <span />
                      <span />
                    </span>
                  </div>
                )}
              </div>

              <div className={styles.chips}>
                {t.chips.map((chip) => (
                  <button key={chip} type="button" className={styles.chip} onClick={() => sendText(chip)}>
                    {chip}
                  </button>
                ))}
              </div>

              <form className={styles.form} onSubmit={onSubmit}>
                <input
                  type="text"
                  className={styles.input}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={t.placeholder}
                  aria-label={t.placeholder}
                />
                <button type="submit" className={styles.sendBtn} disabled={!input.trim() || typing} aria-label={t.sendLabel}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </form>
            </section>
          )}

          <div className={`${styles.botWrap} ${botClass}`}>
            <EcoBotMascot
              walking={phase === 'walking-out' || phase === 'walking-in'}
              label={t.closeLabel}
              onClick={dismissBot}
            />
          </div>
        </div>
      )}
    </div>
  );
}
