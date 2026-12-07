'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { DIRS } from '@bikia/i18n/config';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './BikiaChatBot.module.css';

const HIDE_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

const COPY = {
  en: {
    askButton: 'Ask',
    askAria: 'Open Bikia AI assistant',
    title: 'Bikia AI',
    subtitle: 'Circular Trade Assistant',
    welcome: 'Hi! I am Bikia AI. Ask me about materials, listings, auctions, or company verification.',
    placeholder: 'Ask anything about Bikia...',
    closeLabel: 'Close assistant',
    toggleFoldLabel: 'Toggle foldable dual screen',
    sendLabel: 'Send message',
    briefTitle: 'Bikia Brief',
    promptsTitle: 'Quick Prompts',
    shortcutsTitle: 'Jump To',
    chips: ['Find scrap metals', 'How do auctions work?', 'Verify my company', 'Create a listing'],
    links: [
      { href: '/listings', label: 'Listings' },
      { href: '/auctions', label: 'Auctions' },
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/dashboard?section=profile', label: 'Profile' },
    ],
    fallbackReply:
      'Great question! My AI brain is ready to be connected to the AI team endpoint. Meanwhile, you can explore Listings, Auctions, or verify your company from your profile.',
  },
  ar: {
    askButton: 'Ask',
    askAria: 'افتح مساعد بيكيا الذكي',
    title: 'بيكيا AI',
    subtitle: 'مساعد التجارة الدائرية',
    welcome: 'أهلاً بك! أنا مساعد بيكيا. اسألني عن المواد المتاحة، الإعلانات، المزادات، أو توثيق شركتك.',
    placeholder: 'اكتب سؤالك عن بيكيا...',
    closeLabel: 'إغلاق المساعد',
    toggleFoldLabel: 'تبديل الشاشة المزدوجة',
    sendLabel: 'إرسال',
    briefTitle: 'دليل بيكيا',
    promptsTitle: 'أسئلة سريعة',
    shortcutsTitle: 'انتقل إلى',
    chips: ['ابحث عن خردة معادن', 'إزاي المزادات بتشتغل؟', 'توثيق الشركة', 'إضافة إعلان جديد'],
    links: [
      { href: '/listings', label: 'الإعلانات' },
      { href: '/auctions', label: 'المزادات' },
      { href: '/dashboard', label: 'لوحة التحكم' },
      { href: '/dashboard?section=profile', label: 'الملف الشخصي' },
    ],
    fallbackReply:
      'سؤال ممتاز! المساعد الذكي جاهز للربط مع سيرفر الـ AI الخاص بالفريق. حالياً تقدر تتصفح الإعلانات والمزادات أو توثق شركتك من حسابك.',
  },
};

function RobotBot() {
  return (
    <div className={styles.robot}>
      <div className={styles.robotHead}>
        <i />
        <i />
      </div>
      <div className={styles.robotBody} />
      <div className={styles.robotArms}>
        <i />
        <i />
      </div>
      <div className={styles.robotLegs}>
        <span />
        <span />
      </div>
    </div>
  );
}

async function askBikiaAI(_prompt, fallback) {
  await new Promise((resolve) => window.setTimeout(resolve, 600));
  return fallback;
}

export default function BikiaChatBot() {
  const pathname = usePathname();
  const { lang } = usePreferences();
  const locale = lang === 'ar' ? 'ar' : 'en';
  const t = COPY[locale];
  const hidden = HIDE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  const [open, setOpen] = useState(false);
  const [walking, setWalking] = useState(false);
  const [singlePane, setSinglePane] = useState(false);
  const [messages, setMessages] = useState(() => [{ id: 'welcome', from: 'bot', text: COPY.en.welcome }]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const listRef = useRef(null);
  const walkTimer = useRef(null);

  useEffect(() => () => clearTimeout(walkTimer.current), []);

  const openAssistant = () => {
    if (walking) return;
    setWalking(true);
    walkTimer.current = window.setTimeout(() => {
      setWalking(false);
      setOpen(true);
    }, 1650);
  };

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome' ? [{ id: 'welcome', from: 'bot', text: t.welcome }] : prev,
    );
  }, [t.welcome]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, typing, open]);

  if (hidden) return null;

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

  return (
    <div className={styles.root} dir={DIRS[locale]} lang={locale}>
      {walking && (
        <div className={styles.robotWalk} aria-hidden="true">
          <RobotBot />
        </div>
      )}
      {!open ? (
        <button type="button" className={styles.askPill} onClick={openAssistant} aria-label={t.askAria}>
          <span className={styles.askDot} aria-hidden />
          <span>{t.askButton}</span>
        </button>
      ) : (
        <div className={styles.foldStage}>
          <section className={`${styles.foldDevice} ${singlePane ? styles.foldDeviceSingle : ''}`} aria-label={t.title}>
            <div className={styles.foldInnerScreen}>
              <div className={styles.foldPaneStart}>
                <header className={styles.phoneHeader}>
                  <span className={styles.phoneCameraDot} aria-hidden />
                  <div className={styles.headInfo}>
                    <span className={styles.headBadge} aria-hidden>
                      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 3l2.2 4.8L19 10l-4.8 2.2L12 17l-2.2-4.8L5 10l4.8-2.2L12 3z" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <div>
                      <h2 className={styles.headTitle}>{t.title}</h2>
                      <p className={styles.headSub}>{t.subtitle}</p>
                    </div>
                  </div>
                  <div className={styles.headControls}>
                    <button type="button" className={styles.iconBtn} onClick={() => setSinglePane((v) => !v)} aria-label={t.toggleFoldLabel} title={t.toggleFoldLabel}>
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <path d="M12 5v14" />
                      </svg>
                    </button>
                    <button type="button" className={styles.iconBtn} onClick={() => setOpen(false)} aria-label={t.closeLabel}>
                      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                      </svg>
                    </button>
                  </div>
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

                <div className={styles.compactChips}>
                  {t.chips.map((chip) => (
                    <button key={chip} type="button" className={styles.compactChip} onClick={() => sendText(chip)}>
                      {chip}
                    </button>
                  ))}
                </div>

                <form className={styles.form} onSubmit={onSubmit}>
                  <input type="text" className={styles.input} value={input} onChange={(event) => setInput(event.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} />
                  <button type="submit" className={styles.sendBtn} disabled={!input.trim() || typing} aria-label={t.sendLabel}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </form>
              </div>

              {!singlePane && <div className={styles.foldHinge} aria-hidden />}

              {!singlePane && (
                <aside className={styles.foldPaneEnd} aria-label={t.briefTitle}>
                  <div className={styles.briefHeader}>
                    <h3 className={styles.briefTitle}>{t.briefTitle}</h3>
                  </div>

                  <div className={styles.briefSection}>
                    <span className={styles.briefLabel}>{t.promptsTitle}</span>
                    {t.chips.map((chip) => (
                      <button key={chip} type="button" className={styles.promptCard} onClick={() => sendText(chip)}>
                        <span>{chip}</span>
                        <span className={styles.promptArrow} aria-hidden>
                          {locale === 'ar' ? '←' : '→'}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className={styles.briefSection}>
                    <span className={styles.briefLabel}>{t.shortcutsTitle}</span>
                    <div className={styles.navGrid}>
                      {t.links.map((item) => (
                        <Link key={item.href} href={item.href} className={styles.navTile} onClick={() => setOpen(false)}>
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  </div>

                </aside>
              )}

              {!singlePane && (
                <div className={styles.paneRobot} aria-hidden="true">
                  <RobotBot />
                </div>
              )}
            </div>

            <div className={styles.foldHomeBar} aria-hidden />
          </section>
        </div>
      )}
    </div>
  );
}
