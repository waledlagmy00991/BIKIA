import gsap from 'gsap';

export const sceneState = {
  approach: 0,
  lift: 0,
  hoist: 0,
  door: 0,
  lock: 0,
  trolley: 0,
  camX: 0,
  pull: 0,
  yaw: 0,
  side: 0,
  focus: 0,
  reduced: false,
  skipping: false,
  timeline: null,
};

export function setFinalState() {
  Object.assign(sceneState, {
    approach: 1,
    lift: 1,
    hoist: 0,
    door: 1,
    lock: 0,
    trolley: 0,
    camX: 0,
    pull: 0,
    yaw: 0,
    side: 0,
  });
}

export function setSideState() {
  Object.assign(sceneState, {
    approach: 1,
    lift: 1,
    hoist: 0,
    door: 0,
    lock: 1,
    trolley: 0,
    camX: 0,
    pull: 0,
    yaw: SIDE_YAW,
    side: 1,
    focus: 0,
  });
}

export function resetScene() {
  Object.assign(sceneState, {
    approach: 0,
    lift: 0,
    hoist: 0,
    door: 0,
    lock: 0,
    trolley: 0,
    camX: 0,
    pull: 0,
    yaw: 0,
    side: 0,
    focus: 0,
    skipping: false,
  });
}

export function setFocus(value) {
  gsap.to(sceneState, { focus: value, duration: 0.6, ease: 'power2.out', overwrite: 'auto' });
}

export function killTimelines() {
  sceneState.timeline?.kill();
  sceneState.timeline = null;
}

export function playIntro(onDone) {
  const state = sceneState;
  const timeline = gsap.timeline({ onComplete: onDone });
  timeline
    .to(state, { approach: 0.4, duration: 3, ease: 'power2.out' })
    .to(state, { trolley: 0.6, duration: 1.6, ease: 'sine.inOut' }, 1.2)
    .to(state, { lift: 1, duration: 2.4, ease: 'power2.inOut' }, 1.6)
    .to(state, { trolley: 0, duration: 1.8, ease: 'sine.inOut' }, 2.8)
    .to(state, { door: 1, duration: 2.6, ease: 'power2.inOut' }, 3.4)
    .to(state, { approach: 1, duration: 2.6, ease: 'power2.inOut' }, 3.8);
  state.timeline = timeline;
}

export function playIntroToSide(onShow, onDone) {
  const state = sceneState;
  const timeline = gsap.timeline({
    onComplete: () => {
      state.yaw = SIDE_YAW;
      state.side = 1;
      state.lock = 1;
      state.door = 0;
      state.timeline = null;
      onDone();
    },
  });
  timeline
    .to(state, { approach: 0.5, duration: 2.4, ease: 'power2.out' }, 0)
    .to(state, { lift: 1, duration: 2.2, ease: 'power2.inOut' }, 0.5)
    .to(state, { yaw: SIDE_YAW, duration: 2.4, ease: 'power2.inOut' }, 1.0)
    .to(state, { side: 1, duration: 2.4, ease: 'power2.inOut' }, 1.0)
    .to(state, { lock: 1, duration: 0.5, ease: 'power2.inOut' }, 1.0)
    .call(onShow, undefined, 2.9)
    .to(state, { approach: 1, duration: 2.2, ease: 'power2.inOut' }, 1.4);
  state.timeline = timeline;
}

export function skipIntro(onDone) {
  const state = sceneState;
  if (state.skipping) return;
  state.skipping = true;
  state.timeline?.kill();
  gsap.killTweensOf(state);

  state.timeline = gsap.to(state, {
    approach: 1,
    lift: 1,
    door: 1,
    trolley: 0,
    hoist: 0,
    lock: 0,
    camX: 0,
    pull: 0,
    yaw: 0,
    side: 0,
    focus: 0,
    duration: 1.1,
    ease: 'power2.inOut',
    onComplete: () => {
      state.skipping = false;
      state.timeline = null;
      onDone();
    },
  });
}

export function skipIntroToSide(onDone) {
  const state = sceneState;
  if (state.skipping) return;
  state.skipping = true;
  state.timeline?.kill();
  gsap.killTweensOf(state);
  state.timeline = gsap.to(state, {
    approach: 1,
    lift: 1,
    door: 0,
    trolley: 0,
    hoist: 0,
    lock: 1,
    camX: 0,
    pull: 0,
    yaw: SIDE_YAW,
    side: 1,
    focus: 0,
    duration: 0.8,
    ease: 'power2.inOut',
    onComplete: () => {
      state.skipping = false;
      state.timeline = null;
      onDone();
    },
  });
}

export function playExit(onCover, onDone) {
  const state = sceneState;
  const timeline = gsap.timeline({ onComplete: onDone });
  timeline
    .to(state, { door: 0, duration: 1.0, ease: 'power3.in' }, 0)
    .to(state, { door: 0.14, duration: 0.18, ease: 'power2.out' }, 1.0)
    .to(state, { door: 0, duration: 0.26, ease: 'power4.in' }, 1.18)
    .to(state, { lock: 1, duration: 0.45, ease: 'power2.inOut' }, 1.5)
    .to(state, { hoist: 1, duration: 1.9, ease: 'power2.inOut' }, 2.2)
    .to(state, { pull: 1, duration: 3.2, ease: 'power2.inOut' }, 0)
    .to(state, { trolley: 15, duration: 6, ease: 'power2.inOut' }, 0.5)
    .to(state, { camX: 3, duration: 2.2, ease: 'power2.inOut' }, 0.5)
    .to(state, { camX: -10, duration: 3.4, ease: 'power3.inOut' }, 3.0)
    .call(onCover, [], 5.0)
    .to({}, { duration: 1.2 }, 5.0);
  state.timeline = timeline;
}

export const SIDE_YAW = Math.PI / 2;

export function playToSide(onShow, onDone) {
  const state = sceneState;
  state.timeline?.kill();

  const timeline = gsap.timeline({
    onComplete: () => {
      state.yaw = SIDE_YAW;
      state.side = 1;
      state.timeline = null;
      onDone();
    },
  });
  timeline
    .to(state, { door: 0, duration: 0.55, ease: 'power2.in' }, 0)
    .to(state, { lock: 1, duration: 0.3, ease: 'power2.inOut' }, 0.3)
    .to(state, { door: 0.1, duration: 0.07, ease: 'power2.out' }, 0.55)
    .to(state, { door: 0, duration: 0.1, ease: 'power4.in' }, 0.62)
    .to(state, { yaw: SIDE_YAW + 0.04, duration: 1.15, ease: 'power2.inOut' }, 0.6)
    .to(state, { side: 1, duration: 1.15, ease: 'power2.inOut' }, 0.6)
    .call(onShow, undefined, 1.5)
    .to(state, { yaw: SIDE_YAW, duration: 0.4, ease: 'sine.inOut' }, 1.75);
  state.timeline = timeline;
}

export function playToFront(onShow, onDone, delay = 0.1) {
  const state = sceneState;
  state.timeline?.kill();

  const timeline = gsap.timeline({
    delay,
    onComplete: () => {
      state.yaw = 0;
      state.side = 0;
      state.timeline = null;
      onDone();
    },
  });
  timeline
    .to(state, { yaw: -0.03, duration: 1.1, ease: 'power2.inOut' }, 0)
    .to(state, { side: 0, duration: 1.1, ease: 'power2.inOut' }, 0)
    .to(state, { yaw: 0, duration: 0.35, ease: 'sine.inOut' }, 1.1)
    .to(state, { lock: 0, duration: 0.3, ease: 'power2.inOut' }, 1.0)
    .to(state, { door: 1, duration: 0.95, ease: 'power2.inOut' }, 1.2)
    .call(onShow, undefined, 1.85);
  state.timeline = timeline;
}
