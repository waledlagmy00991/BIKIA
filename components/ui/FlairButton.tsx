'use client';

import {
  useRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import styles from './FlairButton.module.css';

gsap.registerPlugin(useGSAP);

type FlairButtonBase = {
  children: ReactNode;
  className?: string;
};

type FlairButtonAsButton = FlairButtonBase &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & {
    href?: undefined;
  };

type FlairButtonAsLink = FlairButtonBase &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children' | 'className'> & {
    href: string;
  };

export type FlairButtonProps = FlairButtonAsButton | FlairButtonAsLink;

export default function FlairButton(props: FlairButtonProps) {
  const buttonRef = useRef<HTMLElement>(null);
  const flairRef = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const button = buttonRef.current;
      const flair = flairRef.current;
      if (!button || !flair) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      const xSet = gsap.quickSetter(flair, 'xPercent');
      const ySet = gsap.quickSetter(flair, 'yPercent');

      const getXY = (e: MouseEvent) => {
        const { left, top, width, height } = button.getBoundingClientRect();
        const xt = gsap.utils.pipe(
          gsap.utils.mapRange(0, width, 0, 100),
          gsap.utils.clamp(0, 100),
        );
        const yt = gsap.utils.pipe(
          gsap.utils.mapRange(0, height, 0, 100),
          gsap.utils.clamp(0, 100),
        );
        return { x: xt(e.clientX - left), y: yt(e.clientY - top) };
      };

      const onEnter = (e: MouseEvent) => {
        const { x, y } = getXY(e);
        xSet(x);
        ySet(y);
        gsap.to(flair, { scale: 1, duration: 0.4, ease: 'power2.out' });
      };

      const onLeave = (e: MouseEvent) => {
        const { x, y } = getXY(e);
        gsap.killTweensOf(flair);
        gsap.to(flair, {
          xPercent: x > 90 ? x + 20 : x < 10 ? x - 20 : x,
          yPercent: y > 90 ? y + 20 : y < 10 ? y - 20 : y,
          scale: 0,
          duration: 0.3,
          ease: 'power2.out',
        });
      };

      const onMove = (e: MouseEvent) => {
        const { x, y } = getXY(e);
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

  const { children, className, href } = props;
  const cls = [styles.button, className].filter(Boolean).join(' ');

  const content = (
    <>
      <span ref={flairRef} className={styles.flair} aria-hidden />
      <span className={styles.label}>{children}</span>
    </>
  );

  if (typeof href === 'string') {
    const { children: _children, className: _className, href: _href, ...rest } =
      props as FlairButtonAsLink;
    return (
      <a
        ref={buttonRef as Ref<HTMLAnchorElement>}
        href={href}
        className={cls}
        {...rest}
      >
        {content}
      </a>
    );
  }

  const { children: _children, className: _className, href: _href, ...rest } =
    props as FlairButtonAsButton;
  return (
    <button ref={buttonRef as Ref<HTMLButtonElement>} className={cls} {...rest}>
      {content}
    </button>
  );
}
