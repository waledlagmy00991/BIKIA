import gsap from 'gsap';

/* start state */
/** shared animation state */
export const sceneState = {
  approach: 0, // 0 wide, 1 on form
  lift: 0,     // hoist raise
  hoist: 0,    // extra rise on exit
  door: 0,     // doors closed -> open
  lock: 0,     // 0 unlocked, 1 locked
  trolley: 0,  // along the jib
  camX: 0,     // pan offset
  pull: 0,     // pull-back on exit
  focus: 0,    // 1 while typing
  reduced: false,
  tl: null as gsap.core.Animation | null,
};
/* end state */

/* start helpers */
export function setFinalState() {
  Object.assign(sceneState, { approach: 1, lift: 1, hoist: 0, door: 1, lock: 0, trolley: 0, camX: 0, pull: 0 });
}
/** reset to the pre-intro state */
export function resetScene() {
  Object.assign(sceneState, { approach: 0, lift: 0, hoist: 0, door: 0, lock: 0, trolley: 0, camX: 0, pull: 0, focus: 0 });
}
export function setFocus(v: 0 | 1) {
  gsap.to(sceneState, { focus: v, duration: 0.6, ease: 'power2.out', overwrite: 'auto' });
}
export function killTimelines() { sceneState.tl?.kill(); sceneState.tl = null; }
/* end helpers */

/* start intro */
export function playIntro(onDone: () => void) {
  const s = sceneState;
  const tl = gsap.timeline({ onComplete: onDone });
  tl.to(s, { approach: 0.4, duration: 3, ease: 'power2.out' })
    .to(s, { trolley: 0.6, duration: 1.6, ease: 'sine.inOut' }, 1.2)
    .to(s, { lift: 1, duration: 2.4, ease: 'power2.inOut' }, 1.6)
    .to(s, { trolley: 0, duration: 1.8, ease: 'sine.inOut' }, 2.8)
    .to(s, { door: 1, duration: 2.6, ease: 'power2.inOut' }, 3.4)
    .to(s, { approach: 1, duration: 2.6, ease: 'power2.inOut' }, 3.8);
  s.tl = tl;
}

/** skip to the intro end pose */
export function skipIntro(onDone: () => void) {
  const s = sceneState;
  s.tl?.kill();
  s.tl = gsap.to(s, { approach: 1, lift: 1, door: 1, trolley: 0, duration: 1.1, ease: 'power2.inOut', onComplete: onDone });
}
/* end intro */

/* start exit */
export function playExit(onCover: () => void, onDone: () => void) {
  const s = sceneState;
  const tl = gsap.timeline({ onComplete: onDone });
  tl    .to(s, { door: 0, duration: 1.0, ease: 'power3.in' }, 0)      // doors swing shut, accelerating into the frame
    .to(s, { door: 0.14, duration: 0.18, ease: 'power2.out' }, 1.0) // doors rebound
    .to(s, { door: 0, duration: 0.26, ease: 'power4.in' }, 2.2)  // slam shut
    .to(s, { lock: 1, duration: 0.45, ease: 'power2.inOut' }, 1.5)  // cam-lock folds in
    .to(s, { hoist: 1, duration: 1.9, ease: 'power2.inOut' }, 2.2)  // locked box rises
    .to(s, { pull: 1, duration: 3.2, ease: 'power2.inOut' }, 0)
    .to(s, { trolley: 15, duration: 6, ease: 'power2.inOut' }, 0.5)
    .to(s, { camX: 3, duration: 2.2, ease: 'power2.inOut' }, 0.5)
    .to(s, { camX: -10, duration: 3.4, ease: 'power3.inOut' }, 3.0)
    .call(onCover, [], 5.0)
    .to({}, { duration: 1.2 }, 5.0);
  s.tl = tl;
}
/* end exit */
