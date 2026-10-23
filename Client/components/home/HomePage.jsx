import Link from 'next/link';
import BikiaLogo from '@/components/brand/BikiaLogo';
import FlairButton from '@/components/ui/FlairButton';
import styles from './HomePage.module.css';

// What BIKIA is for. The wording describes the purpose of the platform; the marketplace itself is still being built,
// so nothing here promises a working feature (the page says so in the note below).
const IDEAS = [
  {
    title: 'Discover recyclable materials',
    text: 'One place that makes recyclable materials and industrial scrap easier to find.',
    icon: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>,
  },
  {
    title: 'Connect buyers and sellers',
    text: 'Bringing together the companies that have scrap and the companies that can turn it into something useful.',
    icon: <path d="M7 7h11l-3-3M17 17H6l3 3" />,
  },
  {
    title: 'Support a more circular economy',
    text: 'Keeping valuable material in use for longer, so what would have been waste becomes new value.',
    icon: <><path d="M21 12a9 9 0 0 0-15.5-6.2L3 8" /><path d="M3 3v5h5" /><path d="M3 12a9 9 0 0 0 15.5 6.2L21 16" /><path d="M16 16h5v5" /></>,
  },
];

/**
 * The landing page at "/". It is server-rendered HTML and CSS, and the two bordered CTAs (Create Account / Login)
 * use the shared FlairButton for the same hover animation as the rest of the site; everything else stays static so
 * the page is still quick to load. The other motion is a gentle image reveal and a staggered fade-in of the text,
 * both switched off for people who prefer reduced motion (see the stylesheet).
 */
export default function HomePage() {
  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        {/* A real photograph. The WebP files are the same picture, just lighter; the JPEG is the fallback. */}
        <picture>
          <source type="image/webp" srcSet="/images/scrap-yard-768.webp 768w, /images/scrap-yard.webp 1376w" sizes="100vw" />
          <img
            className={styles.photo}
            src="/images/scrap-yard.jpg"
            width="1376" height="768"
            alt="Sorted scrap metal and shipping containers in an industrial scrap yard"
            fetchPriority="high" decoding="async"
          />
        </picture>
        <div className={styles.shade} aria-hidden />

        <header className={styles.bar}>
          <Link href="/" className={styles.logo} aria-label="Bikia home"><BikiaLogo /></Link>
          <nav className={styles.nav} aria-label="Main">
            <Link href="/login" className={styles.navLink}>Login</Link>
            <FlairButton href="/register" className={styles.navCta}>Create Account</FlairButton>
          </nav>
        </header>

        <div className={styles.copy}>
          <p className={styles.eyebrow}>Circular economy marketplace</p>
          <h1 className={styles.title}>Turn Waste <span>Into Value.</span></h1>
          <p className={styles.lead}>
            A smarter way to connect recyclable materials, industrial scrap, and the people turning waste into new opportunities.
          </p>
          <div className={styles.actions}>
            <a href="#about" className={styles.primary}>Explore BIKIA</a>
            <FlairButton href="/login" className={styles.secondary}>Login</FlairButton>
          </div>
        </div>
      </section>

      <section id="about" className={styles.about} aria-labelledby="about-title">
        <p className={styles.eyebrow}>Why BIKIA</p>
        <h2 id="about-title" className={styles.aboutTitle}>Built around materials that still have a second life.</h2>
        <ul className={styles.ideas}>
          {IDEAS.map((idea) => (
            <li key={idea.title} className={styles.idea}>
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{idea.icon}</svg>
              <h3>{idea.title}</h3>
              <p>{idea.text}</p>
            </li>
          ))}
        </ul>
        <p className={styles.note}>
          BIKIA is in early development. You can create an account now to follow along as the marketplace takes shape.
          <Link href="/register">Create Account</Link>
        </p>
      </section>

      <footer className={styles.footer}>
        <span>BIKIA · Waste to Value</span>
        <Link href="/login">Login</Link>
      </footer>
    </div>
  );
}
