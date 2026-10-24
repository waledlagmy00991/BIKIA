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
  yaw: 0,      // container twist about its rope: 0 = door end to camera, SIDE_YAW = long side to camera
  side: 0,     // 0 login framing -> 1 long-side framing (camera moves closer while the container turns)
  focus: 0,    // 1 while typing
  reduced: false,
  skipping: false, // a skip is already in flight
  tl: null,
};
/* end state */

/* start helpers */
export function setFinalState() {
  Object.assign(sceneState, { approach: 1, lift: 1, hoist: 0, door: 1, lock: 0, trolley: 0, camX: 0, pull: 0, yaw: 0, side: 0 });
}
/** snap straight to the long-side pose (account wall facing the camera), no door/turn animation: used when a page opens directly on Create Account / Forgot Password */
export function setSideState() {
  Object.assign(sceneState, { approach: 1, lift: 1, hoist: 0, door: 0, lock: 1, trolley: 0, camX: 0, pull: 0, yaw: SIDE_YAW, side: 1, focus: 0 });
}
/** reset to the pre-intro state */
export function resetScene() {
  Object.assign(sceneState, { approach: 0, lift: 0, hoist: 0, door: 0, lock: 0, trolley: 0, camX: 0, pull: 0, yaw: 0, side: 0, focus: 0, skipping: false });
}
export function setFocus(v) {
  gsap.to(sceneState, { focus: v, duration: 0.6, ease: 'power2.out', overwrite: 'auto' });
}
export function killTimelines() { sceneState.tl?.kill(); sceneState.tl = null; }
/* end helpers */

/* start intro */
export function playIntro(onDone) {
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

/**
 * Intro for a page that opened straight on Create Account / Forgot Password: the container rises and turns on its rope to show
 * its long side, but the doors never open (there is no sign-in form to reveal). Lands exactly on the long-side pose.
 * `onShow` fires when the container reaches its viewing angle so the form fades in with the turn, not after it.
 */
export function playIntroToSide(onShow, onDone) {
  const s = sceneState;
  const tl = gsap.timeline({ onComplete: () => { s.yaw = SIDE_YAW; s.side = 1; s.lock = 1; s.door = 0; s.tl = null; onDone(); } });
  tl.to(s, { approach: 0.5, duration: 2.4, ease: 'power2.out' }, 0)
    .to(s, { lift: 1, duration: 2.2, ease: 'power2.inOut' }, 0.5)
    .to(s, { yaw: SIDE_YAW, duration: 2.4, ease: 'power2.inOut' }, 1.0)   // the container turns on its rope
    .to(s, { side: 1, duration: 2.4, ease: 'power2.inOut' }, 1.0)         // camera comes closer with the turn
    .to(s, { lock: 1, duration: 0.5, ease: 'power2.inOut' }, 1.0)         // cam-lock folds in
    .call(onShow, undefined, 2.9)                                         // form fades in as the wall faces the camera
    .to(s, { approach: 1, duration: 2.2, ease: 'power2.inOut' }, 1.4);
  s.tl = tl;
}

/** skip to the intro end pose */
export function skipIntro(onDone) {
  const s = sceneState;
  if (s.skipping) return; // repeated taps are ignored: one skip, one completion
  s.skipping = true;
  s.tl?.kill();
  gsap.killTweensOf(s); // nothing else may keep driving the pose while it settles
  // every field lands on the same pose setFinalState() uses, so crane, doors, camera and form agree
  s.tl = gsap.to(s, {
    approach: 1, lift: 1, door: 1, trolley: 0, hoist: 0, lock: 0, camX: 0, pull: 0, yaw: 0, side: 0, focus: 0,
    duration: 1.1, ease: 'power2.inOut',
    onComplete: () => { s.skipping = false; s.tl = null; onDone(); },
  });
}

/** skip the long-side intro: smoothly settle onto the long-side pose (account wall) without opening the doors */
export function skipIntroToSide(onDone) {
  const s = sceneState;
  if (s.skipping) return;
  s.skipping = true;
  s.tl?.kill();
  gsap.killTweensOf(s);
  s.tl = gsap.to(s, {
    approach: 1, lift: 1, door: 0, trolley: 0, hoist: 0, lock: 1, camX: 0, pull: 0, yaw: SIDE_YAW, side: 1, focus: 0,
    duration: 0.8, ease: 'power2.inOut',
    onComplete: () => { s.skipping = false; s.tl = null; onDone(); },
  });
}
/* end intro */

/* start exit */
export function playExit(onCover, onDone) {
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

/* start side view */
/** container turn that shows its long side: exactly 90 degrees (radians, like every rotation here). The turn tweens end on this exact value. */
export const SIDE_YAW = Math.PI / 2;

/**
 * login -> long side. Same stages as before (doors shut with a rebound and a slam, cam-lock folds in, the hung container twists on
 * its rope and settles), each tightened: the doors no longer crawl in on a slow ease, the turn starts as soon as they are shut, and
 * `onShow` fires when the container reaches its viewing angle so the form appears while it settles rather than after.
 */
export function playToSide(onShow, onDone) {
  const s = sceneState;
  s.tl?.kill();
  // land on the exact commanded values (interpolation can leave a tween an ulp short): yaw is precisely SIDE_YAW
  const tl = gsap.timeline({ onComplete: () => { s.yaw = SIDE_YAW; s.side = 1; s.tl = null; onDone(); } });
  tl    .to(s, { door: 0, duration: 0.55, ease: 'power2.in' }, 0)                     // doors swing shut
    .to(s, { lock: 1, duration: 0.3, ease: 'power2.inOut' }, 0.3)                   // cam-lock folds in as they close
    .to(s, { door: 0.1, duration: 0.07, ease: 'power2.out' }, 0.55)                 // rebound
    .to(s, { door: 0, duration: 0.1, ease: 'power4.in' }, 0.62)                     // slam shut
    .to(s, { yaw: SIDE_YAW + 0.04, duration: 1.15, ease: 'power2.inOut' }, 0.6)     // heavy load: eases in and out
    .to(s, { side: 1, duration: 1.15, ease: 'power2.inOut' }, 0.6)                  // camera comes closer with the turn
    .call(onShow, undefined, 1.5)                                                   // form fades in at the viewing angle
    .to(s, { yaw: SIDE_YAW, duration: 0.4, ease: 'sine.inOut' }, 1.75);             // small twist-back as it settles
  s.tl = tl;
}

/** long side -> login: the form fades, the container turns back, the cam-lock unfolds and the doors open */
export function playToFront(onShow, onDone, delay = 0.1) {
  const s = sceneState;
  s.tl?.kill();
  const tl = gsap.timeline({ delay, onComplete: () => { s.yaw = 0; s.side = 0; s.tl = null; onDone(); } }); // exactly the login orientation again
  tl    .to(s, { yaw: -0.03, duration: 1.1, ease: 'power2.inOut' }, 0)
    .to(s, { side: 0, duration: 1.1, ease: 'power2.inOut' }, 0)
    .to(s, { yaw: 0, duration: 0.35, ease: 'sine.inOut' }, 1.1)
    .to(s, { lock: 0, duration: 0.3, ease: 'power2.inOut' }, 1.0)
    .to(s, { door: 1, duration: 0.95, ease: 'power2.inOut' }, 1.2)
    .call(onShow, undefined, 1.85);                                                 // login form + hero return as the doors finish opening
  s.tl = tl;
}
/* end side view */
