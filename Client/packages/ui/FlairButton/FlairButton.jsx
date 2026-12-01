'use client';

import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import styles from './FlairButton.module.css';

gsap.registerPlugin(useGSAP);

export default function FlairButton(props) {
  const { children, className, href, ...rest } = props;
  const cls = [styles.button, className].filter(Boolean).join(' ');

  const buttonRef = useRef(null);
  const flairRef = useRef(null);

  useGSAP(
    () => {
      const button = buttonRef.current;
      const flair = flairRef.current;
      if (!button || !flair) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      const xSet = gsap.quickSetter(flair, 'xPercent');
      const ySet = gsap.quickSetter(flair, 'yPercent');

      const getXY = (event) => {
        const { left, top, width, height } = button.getBoundingClientRect();
        const xt = gsap.utils.pipe(gsap.utils.mapRange(0, width, 0, 100), gsap.utils.clamp(0, 100));
        const yt = gsap.utils.pipe(gsap.utils.mapRange(0, height, 0, 100), gsap.utils.clamp(0, 100));
        return { x: xt(event.clientX - left), y: yt(event.clientY - top) };
      };

      const onEnter = (event) => {
        const { x, y } = getXY(event);
        xSet(x);
        ySet(y);
        gsap.to(flair, { scale: 1, duration: 0.4, ease: 'power2.out' });
      };

      const onLeave = (event) => {
        const { x, y } = getXY(event);
        gsap.killTweensOf(flair);
        gsap.to(flair, {
          xPercent: x > 90 ? x + 20 : x < 10 ? x - 20 : x,
          yPercent: y > 90 ? y + 20 : y < 10 ? y - 20 : y,
          scale: 0,
          duration: 0.3,
          ease: 'power2.out',
        });
      };

      const onMove = (event) => {
        const { x, y } = getXY(event);
        gsap.to(flair, { xPercent: x, yPercent: y, duration: 0.4, ease: 'power2' });
      };

      button.addEventListener('mouseenter', onEnter);
      button.addEventListener('mouseleave', onLeave);
      button.addEventListener('mousemove', onMove);

      return () => {
        button.removeEventListener('mouseenter', onEnter);
        button.removeEventListener('mouseleave', onLeave);
        button.removeEventListener('mousemove', onMove);
      };
    },
    { scope: buttonRef },
  );

  const content = (
    <>
      <span ref={flairRef} className={styles.flair} aria-hidden />
      <span className={styles.label}>{children}</span>
    </>
  );

  if (typeof href === 'string') {
    return (
      <a ref={buttonRef} href={href} className={cls} {...rest}>
        {content}
      </a>
    );
  }

  return (
    <button ref={buttonRef} className={cls} {...rest}>
      {content}
    </button>
  );
}
