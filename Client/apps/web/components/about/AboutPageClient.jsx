'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { BlurFade } from './BlurFade';
import TeamGallery from './TeamGallery';
import s from './AboutPage.module.css';

const TEAM_MEMBERS = [
  { id: 'malak', name: 'Malak Hany', email: 'malakhany1422006@gmail.com', src: '/images/team/member-1.png', roleKey: 'aboutPage.member1Role' },
  { id: 'bassant', name: 'Bassant Farag', email: 'bassanttech@gmail.com', src: '/images/team/member-2.jpg', roleKey: 'aboutPage.member2Role' },
  { id: 'eslam', name: 'Eslam Najm', email: 'eslamnagm61@gmail.com', src: '/images/team/member-4.jpg', roleKey: 'aboutPage.member3Role' },
  { id: 'amr', name: 'Amr Khaled', email: 'amrkhaledhassan72@gmail.com', src: '/images/team/member-3.jpg', roleKey: 'aboutPage.member4Role' },
];

const GUIDE_STEPS = [
  {
    key: 'step1',
    titleKey: 'aboutPage.step1Title',
    descKey: 'aboutPage.step1Desc',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'step2',
    titleKey: 'aboutPage.step2Title',
    descKey: 'aboutPage.step2Desc',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M8 10h8M8 14h5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'step3',
    titleKey: 'aboutPage.step3Title',
    descKey: 'aboutPage.step3Desc',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
      </svg>
    ),
  },
  {
    key: 'step4',
    titleKey: 'aboutPage.step4Title',
    descKey: 'aboutPage.step4Desc',
    icon: (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20" />
      </svg>
    ),
  },
];

const FAQ_KEYS = [
  { q: 'aboutPage.faq1Q', a: 'aboutPage.faq1A' },
  { q: 'aboutPage.faq2Q', a: 'aboutPage.faq2A' },
  { q: 'aboutPage.faq3Q', a: 'aboutPage.faq3A' },
  { q: 'aboutPage.faq4Q', a: 'aboutPage.faq4A' },
  { q: 'aboutPage.faq5Q', a: 'aboutPage.faq5A' },
  { q: 'aboutPage.faq6Q', a: 'aboutPage.faq6A' },
];

const MODAL_COPY = {
  en: {
    ctaLabel: 'Send Email',
    titlePrefix: 'Email',
    subject: 'Subject',
    message: 'Message',
    messagePh: 'Write your message here...',
    cancel: 'Cancel',
    sendGmail: 'Send via Gmail',
    sendMailApp: 'Mail App',
  },
  ar: {
    ctaLabel: 'ابعت إيميل',
    titlePrefix: 'إرسال إيميل إلى',
    subject: 'الموضوع',
    message: 'الرسالة',
    messagePh: 'اكتب رسالتك هنا...',
    cancel: 'إلغاء',
    sendGmail: 'إرسال عبر Gmail',
    sendMailApp: 'تطبيق البريد',
  },
};

export default function AboutPageClient() {
  const { t, lang } = usePreferences();
  const mc = MODAL_COPY[lang === 'ar' ? 'ar' : 'en'];
  const [openFaq, setOpenFaq] = useState(0);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ subject: '', message: '' });

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setSelected(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected]);

  const openModalFor = (member) => {
    setSelected(member);
    setForm({ subject: '', message: '' });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!selected) return;
    const su = encodeURIComponent(form.subject.trim());
    const body = encodeURIComponent(form.message.trim());
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(selected.email)}&su=${su}&body=${body}`;
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
    setSelected(null);
  };

  const mailtoHref = selected
    ? `mailto:${selected.email}?subject=${encodeURIComponent(form.subject.trim())}&body=${encodeURIComponent(form.message.trim())}`
    : '#';

  const teamSlides = TEAM_MEMBERS.map((member) => ({
    id: member.id,
    name: member.name,
    email: member.email,
    src: member.src,
    role: t(member.roleKey),
    ctaLabel: mc.ctaLabel,
  }));

  return (
    <main className={s.page}>
      <section className={s.heroSection} aria-labelledby="about-hero-title">
        <BlurFade delay={0.05} inView>
          <div className={s.heroTop}>
            <div className={s.eyebrowRow}>
              <span className={s.eyebrow}>{t('aboutPage.eyebrow')}</span>
              <span className={s.brandTag}>BIKIA · {t('aboutPage.brandTag')}</span>
            </div>
            <h1 id="about-hero-title" className={s.heroTitle}>
              {t('aboutPage.heroTitle')}
            </h1>
            <p className={s.heroLead}>{t('aboutPage.heroLead')}</p>
          </div>
        </BlurFade>

        <div className={s.teamBlock} id="photos">
          <BlurFade delay={0.12} inView>
            <div className={s.sectionHead}>
              <h2 className={s.sectionTitle}>{t('aboutPage.teamTitle')}</h2>
              <p className={s.sectionSub}>{t('aboutPage.teamSub')}</p>
            </div>
          </BlurFade>

          <BlurFade delay={0.2} inView>
            <TeamGallery slides={teamSlides} onSelectMember={openModalFor} />
          </BlurFade>
        </div>
      </section>

      <section className={s.guideSection} aria-labelledby="about-guide-title">
        <BlurFade delay={0.08} inView>
          <div className={s.sectionHead}>
            <span className={s.eyebrow}>{t('aboutPage.guideEyebrow')}</span>
            <h2 id="about-guide-title" className={s.sectionTitle}>
              {t('aboutPage.guideTitle')}
            </h2>
            <p className={s.sectionSub}>{t('aboutPage.guideSub')}</p>
          </div>
        </BlurFade>

        <div className={s.stepsGrid}>
          {GUIDE_STEPS.map((step, idx) => (
            <BlurFade key={step.key} delay={0.12 + idx * 0.06} inView>
              <article className={s.stepCard}>
                <span className={s.stepIcon} aria-hidden>
                  {step.icon}
                </span>
                <h3 className={s.stepTitle}>{t(step.titleKey)}</h3>
                <p className={s.stepDesc}>{t(step.descKey)}</p>
              </article>
            </BlurFade>
          ))}
        </div>
      </section>

      <section className={s.faqSection} aria-labelledby="about-faq-title">
        <BlurFade delay={0.08} inView>
          <div className={s.sectionHead}>
            <span className={s.eyebrow}>{t('aboutPage.faqEyebrow')}</span>
            <h2 id="about-faq-title" className={s.sectionTitle}>
              {t('aboutPage.faqTitle')}
            </h2>
            <p className={s.sectionSub}>{t('aboutPage.faqSub')}</p>
          </div>
        </BlurFade>

        <div className={s.faqList}>
          {FAQ_KEYS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <BlurFade key={item.q} delay={0.08 + idx * 0.04} inView>
                <div className={`${s.faqItem} ${isOpen ? s.faqItemOpen : ''}`}>
                  <button type="button" className={s.faqTrigger} aria-expanded={isOpen} onClick={() => setOpenFaq(isOpen ? -1 : idx)}>
                    <span>{t(item.q)}</span>
                    <span className={s.faqPlus} aria-hidden>
                      +
                    </span>
                  </button>
                  {isOpen && <p className={s.faqAnswer}>{t(item.a)}</p>}
                </div>
              </BlurFade>
            );
          })}
        </div>
      </section>

      <BlurFade delay={0.1} inView>
        <section className={s.ctaBanner}>
          <h2 className={s.ctaTitle}>{t('aboutPage.ctaTitle')}</h2>
          <div className={s.ctaActions}>
            <Link href="/listings" className={s.ctaPrimary}>
              {t('aboutPage.ctaBrowse')}
            </Link>
            <FlairButton href="/auctions" className={s.ctaSecondary}>
              {t('aboutPage.ctaAuctions')}
            </FlairButton>
          </div>
        </section>
      </BlurFade>

      {selected && (
        <div className={s.modalOverlay} role="dialog" aria-modal="true" aria-label={selected.name} onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
          <div className={s.modalCard}>
            <header className={s.modalHead}>
              <div className={s.modalMember}>
                <img className={s.modalAvatar} src={selected.src} alt={selected.name} />
                <div>
                  <h3 className={s.modalTitle}>
                    {mc.titlePrefix} {selected.name}
                  </h3>
                  <p className={s.modalEmail}>{selected.email}</p>
                </div>
              </div>
              <button type="button" className={s.modalClose} onClick={() => setSelected(null)} aria-label={mc.cancel}>
                ×
              </button>
            </header>

            <form className={s.modalForm} onSubmit={handleSubmit}>
              <label className={s.modalField}>
                <span>{mc.subject}</span>
                <input type="text" className={s.modalInput} value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} minLength={2} maxLength={140} required />
              </label>

              <label className={s.modalField}>
                <span>{mc.message}</span>
                <textarea className={s.modalTextarea} value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder={mc.messagePh} minLength={2} maxLength={2000} required />
              </label>

              <div className={s.modalActions}>
                <FlairButton href={mailtoHref} className={s.ctaSecondary} onClick={() => setSelected(null)}>
                  {mc.sendMailApp}
                </FlairButton>
                <FlairButton type="submit">{mc.sendGmail}</FlairButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
