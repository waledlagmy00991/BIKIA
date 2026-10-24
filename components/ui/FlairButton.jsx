'use client';

import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import styles from './FlairButton.module.css';

gsap.registerPlugin(useGSAP);

/**
 * The project's standard button. It renders a <button>, or an <a> when an `href` is given, and adds the "flair" hover effect:
 * a green circle that grows out of the point where the mouse enters and follows the pointer, then shrinks back out through
 * the side it leaves from. Any other props (onClick, disabled, type...) are passed straight to the element.
 */
export default function FlairButton(props) {
  const buttonRef = useRef(null);
  const flairRef = useRef(null);

  useGSAP(
    () => {
      const button = buttonRef.current;
      const flair = flairRef.current;
      if (!button || !flair) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; // no hover animation for people who asked for less motion

      // quickSetters are gsap's fastest way to update a value many times a second (here: on every mouse move)
      const xSet = gsap.quickSetter(flair, 'xPercent');
      const ySet = gsap.quickSetter(flair, 'yPercent');

      // Where is the pointer inside the button, as a 0-100 percentage on each axis? The flair circle is positioned with it.
      const getXY = (e) => {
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

      const onEnter = (e) => {
        const { x, y } = getXY(e);
        xSet(x);
        ySet(y);
        gsap.to(flair, { scale: 1, duration: 0.4, ease: 'power2.out' }); // grow from the entry point
      };

      const onLeave = (e) => {
        const { x, y } = getXY(e);
        gsap.killTweensOf(flair); // stop any growing animation still in flight before shrinking
        // slide the circle a little past the edge the pointer left through, so it seems to exit that way
        gsap.to(flair, {
          xPercent: x > 90 ? x + 20 : x < 10 ? x - 20 : x,
          yPercent: y > 90 ? y + 20 : y < 10 ? y - 20 : y,
          scale: 0,
          duration: 0.3,
          ease: 'power2.out',
        });
      };

      const onMove = (e) => {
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

  // `...rest` below forwards everything except what this component handles itself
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
      props;
    return (
      <a
        ref={buttonRef}
        href={href}
        className={cls}
        {...rest}
      >
        {content}
      </a>
    );
  }

  const { children: _children, className: _className, href: _href, ...rest } =
    props;
  return (
    <button ref={buttonRef} className={cls} {...rest}>
      {content}
    </button>
  );
}
