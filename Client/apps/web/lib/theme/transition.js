export function runThemeTransition(applyTheme, event) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (typeof document.startViewTransition !== 'function' || reduceMotion) {
    applyTheme();
    return;
  }

  const bounds = event?.currentTarget?.getBoundingClientRect();
  const fallbackX = bounds ? bounds.left + bounds.width / 2 : window.innerWidth - 48;
  const fallbackY = bounds ? bounds.top + bounds.height / 2 : 48;
  const originX = event?.clientX || fallbackX;
  const originY = event?.clientY || fallbackY;
  const reach = Math.max(
    Math.hypot(originX, originY),
    Math.hypot(window.innerWidth - originX, originY),
    Math.hypot(originX, window.innerHeight - originY),
    Math.hypot(window.innerWidth - originX, window.innerHeight - originY),
  );

  document
    .startViewTransition(applyTheme)
    .ready.then(() =>
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${originX}px ${originY}px)`, `circle(${reach}px at ${originX}px ${originY}px)`],
        },
        {
          duration: 700,
          easing: 'cubic-bezier(.22, .61, .36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    )
    .catch(() => {});
}
