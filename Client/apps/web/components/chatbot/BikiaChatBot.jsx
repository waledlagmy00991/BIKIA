'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { DIRS } from '@bikia/i18n/config';
import { getAccessToken, post } from '@/api/client';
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
      'Sorry, Bikia AI is temporarily busy right now. Please try again in a moment.',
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
      'عذراً، مساعد بيكيا مشغول مؤقتاً الآن. يرجى المحاولة مرة أخرى بعد لحظات.',
  },
};

const ARABIC_RE = /[\u0600-\u06FF]/;

function isArabicText(text) {
  return ARABIC_RE.test(String(text || ''));
}

function renderInline(line, onNavigate) {
  // Parse **bold** and [label](/path) inline tokens cleanly without raw markdown
  const tokenRe = /(\*\*[^*]+\*\*|\[[^\]]+\]\(\/[^)\s]+\))/g;
  const parts = String(line).split(tokenRe);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} style={{ fontWeight: 700, color: '#14331f' }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((\/[^)\s]+)\)$/);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      return (
        <button
          key={i}
          type="button"
          onClick={() => onNavigate(href)}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            color: '#1f6f43',
            fontWeight: 600,
            textDecoration: 'underline',
            cursor: 'pointer',
            font: 'inherit',
          }}
        >
          {label}
        </button>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function FormattedMessage({ text, isUser, onNavigate }) {
  const rtl = isArabicText(text);
  if (isUser) {
    return (
      <div dir={rtl ? 'rtl' : 'ltr'} style={{ textAlign: rtl ? 'right' : 'left', lineHeight: 1.55 }}>
        {text}
      </div>
    );
  }

  const lines = String(text || '').split('\n');
  return (
    <div
      dir={rtl ? 'rtl' : 'ltr'}
      style={{
        textAlign: rtl ? 'right' : 'left',
        display: 'flex',
        flexDirection: 'column',
        gap: '5px',
        lineHeight: 1.6,
        fontSize: '0.9rem',
      }}
    >
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} style={{ height: '4px' }} />;

        const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '7px',
                paddingInlineStart: '2px',
              }}
            >
              <span style={{ color: '#2e7d32', fontWeight: 700, lineHeight: 1.5 }}>•</span>
              <span style={{ flex: 1 }}>{renderInline(bulletMatch[1], onNavigate)}</span>
            </div>
          );
        }

        return <div key={idx}>{renderInline(line, onNavigate)}</div>;
      })}
    </div>
  );
}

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

function getOrCreateSessionId() {
  if (typeof window === 'undefined') return 'bikia-web-session';
  try {
    const existing = window.sessionStorage.getItem('bikia_bot_session_id');
    if (existing) return existing;
    const next =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `bikia-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem('bikia_bot_session_id', next);
    return next;
  } catch {
    return `bikia-${Date.now()}`;
  }
}

async function askBikiaAI({ sessionId, text, button, locale, fallback }) {
  try {
    const hasToken = Boolean(getAccessToken());
    const response = await post(
      '/bot/message',
      {
        sessionId,
        text: text || '',
        ...(button ? { button } : {}),
        locale,
      },
      { auth: hasToken },
    );
    const data = response?.data ?? response ?? {};
    const replies = Array.isArray(data.replies) && data.replies.length > 0 ? data.replies : [fallback];
    const buttons = Array.isArray(data.buttons) ? data.buttons : [];
    return { replies, buttons };
  } catch {
    return { replies: [fallback], buttons: [] };
  }
}

export default function BikiaChatBot() {
  const pathname = usePathname();
  const router = useRouter();
  const { lang } = usePreferences();
  const locale = lang === 'ar' ? 'ar' : 'en';
  const t = COPY[locale];
  const hidden = HIDE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));

  const [open, setOpen] = useState(false);
  const [walking, setWalking] = useState(false);
  const [singlePane, setSinglePane] = useState(false);
  const [messages, setMessages] = useState(() => [{ id: 'welcome', from: 'bot', text: COPY.en.welcome, buttons: [] }]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [attachedMedia, setAttachedMedia] = useState([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const listRef = useRef(null);
  const walkTimer = useRef(null);
  const sessionIdRef = useRef(null);
  const fileInputRef = useRef(null);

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

  const sendText = async (raw, buttonId = null) => {
    const text = String(raw ?? '').trim();
    if ((!text && !buttonId) || typing) return;
    if (!sessionIdRef.current) sessionIdRef.current = getOrCreateSessionId();

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, from: 'user', text: text || buttonId }]);
    setInput('');
    setTyping(true);

    const { replies, buttons } = await askBikiaAI({
      sessionId: sessionIdRef.current,
      text,
      button: buttonId || undefined,
      locale,
      fallback: t.fallbackReply,
    });

    setTyping(false);
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      ...replies.map((replyText, idx) => ({
        id: `b-${now}-${idx}`,
        from: 'bot',
        text: replyText,
        buttons: idx === replies.length - 1 ? buttons : [],
      })),
    ]);
  };

  const handleAttachFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (!sessionIdRef.current) sessionIdRef.current = getOrCreateSessionId();

    const formData = new FormData();
    formData.append('sessionId', sessionIdRef.current);
    const previews = [];
    for (const file of files) {
      if (file.type.startsWith('video/')) {
        formData.append('videos', file);
        previews.push({ id: `${file.name}-${Date.now()}-${Math.random()}`, name: file.name, kind: 'video', url: URL.createObjectURL(file) });
      } else if (file.type.startsWith('image/')) {
        formData.append('images', file);
        previews.push({ id: `${file.name}-${Date.now()}-${Math.random()}`, name: file.name, kind: 'image', url: URL.createObjectURL(file) });
      }
    }
    if (!previews.length) return;

    setUploadingMedia(true);
    try {
      await post('/bot/media', formData, { auth: Boolean(getAccessToken()) });
      setAttachedMedia((prev) => [...prev, ...previews].slice(0, 12));
    } catch {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    } finally {
      setUploadingMedia(false);
    }
  };

  const clearAttached = async () => {
    attachedMedia.forEach((p) => URL.revokeObjectURL(p.url));
    setAttachedMedia([]);
    if (sessionIdRef.current) {
      const base = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/+$/, '');
      fetch(`${base}/bot/media/${encodeURIComponent(sessionIdRef.current)}`, { method: 'DELETE' }).catch(() => {});
    }
  };

  const onSubmit = (event) => {
    event.preventDefault();
    if (!input.trim() && attachedMedia.length > 0) {
      sendText(locale === 'ar' ? `رفعت ${attachedMedia.length} ملف (صور/فيديو) للإعلان` : `Attached ${attachedMedia.length} photo/video file(s) for the listing`);
      return;
    }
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
                    <div
                      key={msg.id}
                      className={msg.from === 'user' ? styles.bubbleUser : styles.bubbleBot}
                    >
                      <FormattedMessage
                        text={msg.text}
                        isUser={msg.from === 'user'}
                        onNavigate={(href) => {
                          setOpen(false);
                          router.push(href);
                        }}
                      />
                      {Array.isArray(msg.buttons) && msg.buttons.length > 0 && (
                        <div
                          dir={isArabicText(msg.text) ? 'rtl' : 'ltr'}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '6px',
                            marginTop: '10px',
                            paddingTop: '8px',
                            borderTop: '1px solid rgba(31, 111, 67, 0.12)',
                          }}
                        >
                          {msg.buttons.map((btn) => {
                            const btnId = Array.isArray(btn) ? btn[0] : btn?.id ?? String(btn);
                            const btnLabel = Array.isArray(btn) ? btn[1] : btn?.label ?? String(btn);
                            const btnHref = !Array.isArray(btn) ? btn?.href : null;
                            return (
                              <button
                                key={btnId}
                                type="button"
                                disabled={typing}
                                onClick={() => {
                                  if (btnHref) {
                                    setOpen(false);
                                    router.push(btnHref);
                                  } else {
                                    sendText(btnLabel, btnId);
                                  }
                                }}
                                style={{
                                  padding: '6px 13px',
                                  borderRadius: '999px',
                                  border: '1px solid rgba(31, 111, 67, 0.35)',
                                  background: btnHref ? '#eef7f1' : '#ffffff',
                                  color: '#175432',
                                  fontSize: '0.8rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                <span>{btnLabel}</span>
                                {btnHref && <span aria-hidden="true">↗</span>}
                              </button>
                            );
                          })}
                        </div>
                      )}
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

                {attachedMedia.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      overflowX: 'auto',
                      borderTop: '1px solid rgba(31, 111, 67, 0.12)',
                      background: '#f5faf6',
                    }}
                  >
                    {attachedMedia.map((m) => (
                      <span
                        key={m.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 6px',
                          borderRadius: '8px',
                          background: '#ffffff',
                          border: '1px solid #cfe3d5',
                          fontSize: '0.75rem',
                          color: '#175432',
                          flexShrink: 0,
                        }}
                      >
                        {m.kind === 'image' ? (
                          <img src={m.url} alt="" style={{ width: 22, height: 22, objectFit: 'cover', borderRadius: 4 }} />
                        ) : (
                          <span>🎬</span>
                        )}
                        <span style={{ maxWidth: 70, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={clearAttached}
                      title={locale === 'ar' ? 'مسح المرفقات' : 'Clear attachments'}
                      style={{
                        marginInlineStart: 'auto',
                        border: 'none',
                        background: 'transparent',
                        color: '#b71c1c',
                        fontWeight: 700,
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                      }}
                    >
                      ✕
                    </button>
                  </div>
                )}

                <form className={styles.form} onSubmit={onSubmit}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    hidden
                    onChange={handleAttachFiles}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingMedia || typing}
                    title={locale === 'ar' ? 'إرفاق صور أو فيديو للإعلان' : 'Attach photos or video for a listing'}
                    aria-label={locale === 'ar' ? 'إرفاق صور أو فيديو' : 'Attach photos or video'}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      border: '1px solid rgba(31, 111, 67, 0.25)',
                      background: attachedMedia.length > 0 ? '#e8f5e9' : '#ffffff',
                      color: '#1f6f43',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                    </svg>
                  </button>
                  <input type="text" className={styles.input} value={input} onChange={(event) => setInput(event.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} />
                  <button type="submit" className={styles.sendBtn} disabled={(!input.trim() && attachedMedia.length === 0) || typing || uploadingMedia} aria-label={t.sendLabel}>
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
