'use client';
/* 3D login scene: crane + container. Animation values come from sceneState. */
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import { sceneState } from '@/lib/animation/scene-state';
import LoginForm from '@/components/auth/LoginForm';
import { RegisterFormBody } from '@/components/auth/RegisterForm';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';

const FOV = 38, TAN = Math.tan((FOV / 2) * Math.PI / 180);
const SIDE_ZOOM = 1.55, SIDE_FIT = 1.04, SIDE_WIDTH = 7.3, SIDE_PAN = 0, SIDE_LOOK_Y = 2.6;
const LOGIN_ZOOM = 1.15;
const LOGIN_SHIFT = -0.13;

/* start geometry */
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const steel = new THREE.MeshStandardMaterial({ color: '#4a5155', metalness: 0.7, roughness: 0.5 });
const darkSteel = new THREE.MeshStandardMaterial({ color: '#2c3134', metalness: 0.75, roughness: 0.45 });
const paint = new THREE.MeshStandardMaterial({ color: '#8b6d2c', metalness: 0.35, roughness: 0.7 });
const cableMat = new THREE.MeshStandardMaterial({ color: '#8d9194', metalness: 0.95, roughness: 0.28 });
/* end geometry */

/* start helpers */
function segment(a, b) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A), len = d.length();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return { pos: A.add(B).multiplyScalar(0.5).toArray(), quat, len };
}
function Seg({ a, b, t = 0.12, m = steel, round = false, cast = true }) {
  const { pos, quat, len } = segment(a, b);
  return <mesh geometry={round ? unitCyl : unitBox} material={m} position={pos} quaternion={quat} scale={[t, len, t]} castShadow={cast} receiveShadow />;
}
function Bx({ p, s, m = steel }) {
  return <mesh geometry={unitBox} material={m} position={p} scale={s} castShadow receiveShadow />;
}
/* end helpers */

/* start flicker */
function hash1(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
function neonFlicker(t) {
  let v = 0.94 + 0.06 * Math.sin(t * 71.0); // mains hum
  const burst = Math.sin(t * 0.7) * Math.sin(t * 1.9 + 1.3);
  if (burst > 0.5) v *= Math.sin(t * 47.0) > 0 ? 0.3 : 0.92; // stutter
  const b = Math.floor(t * 24), r = hash1(b);
  if (r < 0.05) v *= 0.06; // hard dropout
  else if (r < 0.11) v *= 0.4; // dim
  else if (r < 0.17) v *= 0.7; // slight dip
  return Math.max(0, v);
}
/* end flicker */

/* start metal texture */
// Paint (ribs, wear, rust, scratches) is drawn on a seeded 2D canvas, identical every time.
function rng(seed) { return () => ((seed = (seed + 0x6d2b79f5) | 0), (Math.imul(seed ^ (seed >>> 15), 1 | seed) >>> 0) / 4294967296); }
/** Draws corrugated weathered metal; with `bump` set, the matching height map in grey instead. */
function paintMetal(base, seed, bump) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), R = rng(seed);
  g.fillStyle = bump ? '#808080' : base; g.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) { // corrugation ribs
    const gr = g.createLinearGradient(x, 0, x + 32, 0);
    gr.addColorStop(0, bump ? '#d0d0d0' : 'rgba(255,255,255,.10)');
    gr.addColorStop(0.5, bump ? '#303030' : 'rgba(0,0,0,.30)');
    gr.addColorStop(1, bump ? '#d0d0d0' : 'rgba(255,255,255,.10)');
    g.fillStyle = gr; g.fillRect(x, 0, 32, 512);
  }
  if (!bump) {
    for (let i = 0; i < 70; i++) { // mottled paint wear
      g.fillStyle = R() > 0.5 ? 'rgba(20,24,12,.10)' : 'rgba(150,150,110,.07)';
      g.beginPath(); g.arc(R() * 512, R() * 512, 20 + R() * 70, 0, 7); g.fill();
    }
    for (let i = 0; i < 26; i++) { // rust streaks
      const x = R() * 512, y = 180 + R() * 330, h = 40 + R() * 160;
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, 'rgba(120,58,22,.0)'); gr.addColorStop(0.3, 'rgba(120,58,22,.38)'); gr.addColorStop(1, 'rgba(70,35,15,0)');
      g.fillStyle = gr; g.fillRect(x, y, 2 + R() * 7, h);
    }
    for (let i = 0; i < 4500; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '0,0,0' : '210,200,170'},${R() * 0.18})`; g.fillRect(R() * 512, R() * 512, 1 + R() * 2, 1 + R() * 2); }
    g.strokeStyle = 'rgba(210,205,180,.22)'; g.lineWidth = 1; // scratches
    for (let i = 0; i < 40; i++) { const x = R() * 512, y = R() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 90, y + (R() - 0.5) * 30); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (!bump) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* end metal texture */

/* start crane */
// World-unit constants: jib height, load pivot, rope payout, lift/hoist raises, spreader drop.
const JIB_Y = 8.2, PIVOT_Y = 7.35, ROPE_MAX = 2.7, ROPE_LIFT = 0.9, HOIST_RAISE = 1.5, BOX_DROP = 3.3;

function CraneStructure() {
  const x0 = -12, x1 = 21, seg = 1.2, h = 0.9, n = Math.round((x1 - x0) / seg);
  return (
    <group>
      {/* jib truss */}
      <Seg a={[x0, JIB_Y + h / 2, 0]} b={[x1, JIB_Y + h / 2, 0]} t={0.18} />
      <Seg a={[x0, JIB_Y - h / 2, 0]} b={[x1, JIB_Y - h / 2, 0]} t={0.18} />
      {Array.from({ length: n + 1 }, (_, i) => {
        const x = x0 + i * seg;
        return (
          <group key={i}>
            <Seg a={[x, JIB_Y - h / 2, 0]} b={[x, JIB_Y + h / 2, 0]} t={0.08} />
            {i < n && <Seg a={i % 2 ? [x, JIB_Y + h / 2, 0] : [x, JIB_Y - h / 2, 0]} b={i % 2 ? [x + seg, JIB_Y - h / 2, 0] : [x + seg, JIB_Y + h / 2, 0]} t={0.08} />}
          </group>
        );
      })}
      {/* tower */}
      <Seg a={[-7.7, -6, 0]} b={[-7.7, 8.9, 0]} t={0.28} m={darkSteel} />
      <Seg a={[-6.3, -6, 0]} b={[-6.3, 8.9, 0]} t={0.28} m={darkSteel} />
      {Array.from({ length: 10 }, (_, i) => {
        const y = -6 + i * 1.5;
        return (
          <group key={i}>
            <Seg a={[-7.7, y, 0]} b={[-6.3, y, 0]} t={0.1} />
            <Seg a={i % 2 ? [-7.7, y, 0] : [-6.3, y, 0]} b={i % 2 ? [-6.3, y + 1.5, 0] : [-7.7, y + 1.5, 0]} t={0.08} />
          </group>
        );
      })}
      <Bx p={[-7, 7.1, 1.1]} s={[1.7, 1.5, 1.5]} m={paint} />
      <Bx p={[-11, 7.4, 0]} s={[2.2, 1.2, 1.4]} m={darkSteel} />
      <Bx p={[-7, 9.1, 0]} s={[1.2, 0.4, 1.2]} m={darkSteel} />
      <Seg a={[-7, 9.1, 0]} b={[x1 - 2, JIB_Y + h / 2, 0]} t={0.05} m={cableMat} round /> {/* pendant */}
      <Seg a={[-7, 9.1, 0]} b={[x0 + 1, JIB_Y + h / 2, 0]} t={0.05} m={cableMat} round />
    </group>
  );
}
/* end crane */

/* start load */
/** `hang` swings like a pendulum; `load` twists about the rope so all turn together. */
function HangingLoad({ formVisible, interactive, onAuthenticated, portal, ...side }) {
  const trolley = useRef(null), hang = useRef(null), load = useRef(null);
  const r1 = useRef(null), r2 = useRef(null);
  const ph = useRef({ phi: 0, w: 0, x: 0, v: 0, a: 0, t: 0 });
  const slings = useMemo(() => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => segment([0, -0.2, 0], [sx * 1.15, -2.0, sz * 2.85])), []);

  useFrame((_, delta) => {
    const s = sceneState, p = ph.current, dt = Math.min(delta, 1 / 30);
    if (dt <= 0) return;
    p.t += dt;
    // Trolley acceleration drives the swing: when it speeds up the load lags behind, like a weight.
    const x = s.trolley, v = (x - p.x) / dt;
    p.a += (((v - p.v) / dt) - p.a) * Math.min(1, dt * 8); p.x = x; p.v = v;
    // The hoist shortens the rope when lifting and on exit; L = rope plus the drop to the container.
    const ropeLen = Math.max(ROPE_MAX - ROPE_LIFT * s.lift - HOIST_RAISE * s.hoist, 0.25), L = ropeLen + BOX_DROP;
    // The long-side view steadies the load: sway and wobble fade as `side` goes 0 -> 1 (and return),
    // keeping the wall form level and the container's yaw exactly as commanded.
    const calm = 1 - s.side;
    let idle = 0;
    if (!s.reduced) {
      // A damped pendulum stepped twice per frame for stability; the clamp keeps swings tame.
      for (let i = 0; i < 2; i++) {
        const h = dt / 2, acc = -(9.81 / L) * p.phi - 0.35 * p.w - p.a / L;
        p.w += acc * h; p.phi += p.w * h;
      }
      p.phi = THREE.MathUtils.clamp(p.phi, -0.3, 0.3);
      // Slow constant sway so the load is never perfectly still while the person reads the form.
      idle = 0.05 * Math.sin(p.t * 0.7);
      hang.current.rotation.x = 0.004 * Math.sin(p.t * 0.41 + 1) * calm;
      hang.current.rotation.y = 0.006 * Math.sin(p.t * 0.33) * calm;
    }
    hang.current.position.set(x, PIVOT_Y, 0);
    hang.current.rotation.z = (p.phi + idle) * calm;
    trolley.current.position.x = x;
    load.current.position.y = -ropeLen;
    load.current.rotation.y = sceneState.yaw; // the spreader, slings and container twist together about the rope axis
    for (const r of [r1.current, r2.current]) { r.scale.y = ropeLen; r.position.y = -ropeLen / 2; }
  });

  return (
    <>
      <group ref={trolley} position={[0, JIB_Y - 0.45 - 0.2, 0]}>
        <Bx p={[0, -0.05, 0]} s={[1.5, 0.3, 1]} m={darkSteel} />
        {[-0.55, 0.55].map((px) => [-0.4, 0.4].map((pz) => <mesh key={`${px}${pz}`} geometry={unitCyl} material={steel} position={[px, 0.2, pz]} rotation-x={Math.PI / 2} scale={[0.17, 0.08, 0.17]} />))}
        <mesh geometry={unitCyl} material={steel} position={[0, -0.2, 0]} rotation-x={Math.PI / 2} scale={[0.22, 0.5, 0.22]} />
      </group>
      <group ref={hang}>
        <mesh ref={r1} geometry={unitCyl} material={cableMat} position-x={-0.18} scale={[0.035, 1, 0.035]} castShadow />
        <mesh ref={r2} geometry={unitCyl} material={cableMat} position-x={0.18} scale={[0.035, 1, 0.035]} castShadow />
        <group ref={load}>
          <Bx p={[0, -0.12, 0]} s={[0.55, 0.36, 0.55]} m={paint} />
          {slings.map((sg, i) => <mesh key={i} geometry={unitCyl} material={cableMat} position={sg.pos} quaternion={sg.quat} scale={[0.03, sg.len, 0.03]} castShadow />)}
          <group position={[0, -BOX_DROP, 0]}><ShippingContainer formVisible={formVisible} interactive={interactive} onAuthenticated={onAuthenticated} portal={portal} {...side} /></group>
        </group>
      </group>
    </>
  );
}
/* end load */

/* start cam-lock */
/** Handle of a door locking bar; folds in 90 degrees as sceneState.lock goes from 0 to 1. */
function HandleLock({ side }) {
  const g = useRef(null);
  useFrame(() => { if (g.current) g.current.rotation.y = (1 - sceneState.lock) * side * (Math.PI / 2); });
  const dir = -side; // keep the levers from colliding
  return (
    <group ref={g} position={[side * 0.9, 0.1, 0.125]}>
      <mesh geometry={unitCyl} material={steel} position={[dir * 0.12, 0, 0]} rotation-z={Math.PI / 2} scale={[0.03, 0.26, 0.03]} castShadow />
      <mesh geometry={unitCyl} material={darkSteel} position={[dir * 0.25, 0, 0]} scale={[0.032, 0.1, 0.032]} castShadow />
      <mesh geometry={unitCyl} material={darkSteel} position={[dir * 0.06, 1.0, 0.02]} rotation-z={Math.PI / 2} scale={[0.03, 0.12, 0.03]} castShadow />
      <mesh geometry={unitCyl} material={darkSteel} position={[dir * 0.06, -1.2, 0.02]} rotation-z={Math.PI / 2} scale={[0.03, 0.12, 0.03]} castShadow />
    </group>
  );
}
/* end cam-lock */

/* start container */
/** Hollow container: 6 long (z), 2.44 wide, 2.6 high; door end +z; <Html> forms are children. */
function ShippingContainer({ formVisible, interactive, onAuthenticated, portal, lang, onNavigate, sideForm, sideVisible, onSideBack, onAccountDone }) {
  const left = useRef(null), right = useRef(null), glow = useRef(null);
  const flick = useRef(0);
  // Built once; `mk(rx, ry)` repeats the painted-metal texture rx x ry across the surface.
  const T = useMemo(() => {
    const mk = (rx, ry) => {
      const map = paintMetal('#4a6338', 3, false), bump = paintMetal('#fff', 3, true);
      map.repeat.set(rx, ry); bump.repeat.set(rx, ry);
      return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, metalness: 0.45, roughness: 0.62 });
    };
    const innerMap = paintMetal('#4a6338', 3, false), innerBump = paintMetal('#fff', 3, true);
    innerMap.repeat.set(0.8, 0.8); innerBump.repeat.set(0.8, 0.8);
    return {
      wall: mk(1.5, 1), door: mk(0.5, 1),
      inner: new THREE.MeshStandardMaterial({ map: innerMap, bumpMap: innerBump, bumpScale: 1.6, metalness: 0.2, roughness: 0.9, side: THREE.BackSide }),
      neon: new THREE.MeshStandardMaterial({ color: '#0d1608', emissive: new THREE.Color('#6FCF3F'), emissiveIntensity: 2.6, roughness: 0.4, metalness: 0 }),
    };
  }, []);
  // Textures live in GPU memory and are not freed automatically; release them on unmount.
  useEffect(() => () => { for (const m of [T.wall, T.door, T.inner, T.neon]) { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); } }, [T]);

  useFrame((_, delta) => {
    const s = sceneState, d = s.door;
    // sceneState.door runs 0 (shut) to 1 (open); each door swings 1.9 rad on its hinge.
    left.current.rotation.y = -d * 1.9; right.current.rotation.y = d * 1.9;
    // Neon flickers and the light glows only while the doors are open; reduced motion stays steady.
    let f = 1;
    if (!s.reduced && d > 0.01) { flick.current += delta; f = neonFlicker(flick.current); }
    T.neon.emissiveIntensity = 2.6 * f;
    glow.current.intensity = 2.0 * d * f;
  });

  // The eight corner castings of a real container.
  const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * 1.2, y * 1.28, z * 2.96])));
  // One door leaf with locking bars and handles; side = +1 hinges left, -1 right.
  const Door = ({ side }) => (
    <group ref={side === 1 ? left : right} position={[-side * 1.2, 0, 3.07]}>
      <mesh geometry={unitBox} material={T.door} position={[side * 0.6, 0, 0]} scale={[1.2, 2.5, 0.07]} castShadow receiveShadow />
      {[0.3, 0.9].map((o) => (
        <group key={o}>
          <Seg a={[side * o, -1.2, 0.09]} b={[side * o, 1.2, 0.09]} t={0.035} m={steel} round />
          <Bx p={[side * o, 0.1, 0.12]} s={[0.12, 0.05, 0.07]} m={darkSteel} />
        </group>
      ))}
      {[-0.9, 0, 0.9].map((y) => <mesh key={y} geometry={unitCyl} material={darkSteel} position={[0, y, 0.01]} scale={[0.055, 0.2, 0.055]} castShadow />)}
      <HandleLock side={side} />
    </group>
  );

  return (
    <group>
      <mesh geometry={unitBox} material={T.wall} position={[-1.22, 0, 0]} scale={[0.08, 2.6, 6]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={T.wall} position={[1.22, 0, 0]} scale={[0.08, 2.6, 6]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={T.wall} position={[0, 1.3, 0]} scale={[2.52, 0.08, 6]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={T.wall} position={[0, -1.3, 0]} scale={[2.52, 0.08, 6]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={T.wall} position={[0, 0, -3]} scale={[2.44, 2.6, 0.08]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={T.inner} position={[0, 0, -0.05]} scale={[2.3, 2.4, 5.85]} />
      {/* walls, roof, floor and back, then the hollow interior lining (rendered from the inside) */}
      {/* neon tube above the form */}
      <group position={[0, 1.24, 2.9]}>
        <mesh geometry={unitCyl} material={T.neon} rotation-z={Math.PI / 2} scale={[0.06, 1.3, 0.06]} />
      </group>
      <pointLight ref={glow} position={[0, 0.85, 2.6]} color="#6FCF3F" intensity={1.8} distance={7} decay={2} />
      {corners.map((c, i) => <Bx key={i} p={c} s={[0.24, 0.24, 0.24]} m={darkSteel} />)}
      {[-1, 1].flatMap((x) => [-1, 1].map((y) => <Bx key={`${x}${y}`} p={[x * 1.22, y * 1.3, 0]} s={[0.1, 0.12, 5.9]} m={darkSteel} />))}
      {[-1, 1].map((x) => <Bx key={x} p={[x * 1.2, 0, 3]} s={[0.14, 2.6, 0.14]} m={darkSteel} />)}
      {[-1, 1].map((y) => <Bx key={y} p={[0, y * 1.3, 3]} s={[2.44, 0.14, 0.14]} m={darkSteel} />)}
      <Door side={1} /><Door side={-1} />
      {/* login form: drei's <Html transform> on the open door; `occlude` hides it behind the leaves */}
      <group position={[0, 0, 2.9]}>
        <Html transform occlude={[left, right]} portal={portal} distanceFactor={2.4} zIndexRange={[10, 0]} position={[0, 0, 0.08]}>
          {/* zero-height anchor: the panel hangs from a fixed top edge, so errors can't push the heading */}
          <div className="lf-anchor">
            <div className="lf-panel" inert={!interactive}
              style={{ opacity: formVisible ? 1 : 0, visibility: formVisible ? 'visible' : 'hidden', pointerEvents: interactive ? 'auto' : 'none',
                // hidden panels stop being painted (visibility flips after fade-out, instantly on the way in)
                transition: `opacity .35s ease, visibility 0s linear ${formVisible ? '0s' : '.35s'}` }}>
              <LoginForm lang={lang} onAuthenticated={onAuthenticated} onNavigate={onNavigate} />
            </div>
          </div>
        </Html>
      </group>
      {/* account forms on the long outer wall, turning with the container; x = -1.26 faces camera */}
      <group position={[-1.275, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <Html transform portal={portal} distanceFactor={2.0} zIndexRange={[10, 0]}>
          <div className="lf-side-anchor">
            <div className={`lf-side ${sideVisible ? 'is-on' : ''}`} inert={!sideVisible}>
              {sideForm === 'register' && <RegisterFormBody onBack={onSideBack} onDone={() => onAccountDone?.()} />}
              {sideForm === 'forgot' && <ForgotPasswordForm onBack={onSideBack} />}
              {sideForm === 'reset' && <ResetPasswordForm onBack={onSideBack} />}
            </div>
          </div>
        </Html>
      </group>
    </group>
  );
}
/* end container */

/* start camera */
/** Camera looks at one point (lookX, lookY): approach 0 far->1 normal, pull, side, wide. */
function CameraRig() {
  const { camera, size } = useThree();
  useFrame(() => {
    const s = sceneState, aspect = size.width / size.height;
    const wide = aspect > 1.3;
    // Normal viewing distance: 10.4 wide; on tall screens, far enough for the door end to fit.
    const ready = wide ? 10.4 : Math.max(10.4, 2.9 / (aspect * 2 * TAN));
    const base = THREE.MathUtils.lerp(wide ? 22 : 26, ready, s.approach) + s.pull * (wide ? 5 : 8);
    // Long-side view: move closer so the container fills the screen, but never so close that its
    // turned length (SIDE_WIDTH units) would not fit the visible width. Login framing is unchanged.
    const k = Math.min(SIDE_ZOOM, (SIDE_FIT * 2 * base * TAN * aspect) / SIDE_WIDTH), z = (k - 1) * s.side;
    // Extra closeness on the sign-in view only, fading out as the container turns; long-side stays.
    const loginIn = 1 + (LOGIN_ZOOM - 1) * (1 - s.side);
    const dist = base / (1 + z) / loginIn;
    // Visible width at the container's distance; offsets are fractions of it, so they scale.
    const visW = 2 * dist * TAN * aspect;
    // Slide the container across on the sign-in view, fading as it turns so long-side stays centred.
    const shiftX = wide ? LOGIN_SHIFT * visW * (1 - s.side) : 0;
    const lookX = shiftX + s.camX + (wide ? s.side * SIDE_PAN * visW : 0);
    // sign-in looks up at the open door; the long-side view lowers the gaze to the container's centre
    const lookY = THREE.MathUtils.lerp(4.4, 2.3, s.approach) * (1 - s.side) + s.side * SIDE_LOOK_Y;
    // the slight downward look fades out on the long side, so the wall's vertical edges stay vertical
    camera.position.set(lookX - s.camX * 0.25, lookY + 0.5 * (1 - s.side), dist);
    camera.lookAt(lookX, lookY, 0);
  });
  return null;
}
/* end camera */

/* start lighting */
/** Overcast daylight: sky/ground fill, a sun-like light with soft shadows, env for reflections. */
function Lighting() {
  return (
    <>
      <fogExp2 attach="fog" args={['#7f8a90', 0.013]} />
      <hemisphereLight args={['#b4c2cf', '#4a463d', 1.2]} />
      <directionalLight position={[9, 10, 8]} intensity={3.0} color="#f0e9d8" castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={16} shadow-camera-bottom={-16} shadow-camera-near={1} shadow-camera-far={45}
        shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={5} />
      <Environment resolution={256} frames={1} environmentIntensity={0.85}>
        <Lightformer form="rect" intensity={1.6} color="#d9dde0" position={[0, 9, 6]} scale={[22, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#9fb1c4" position={[-9, 4, 5]} scale={[10, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.7} color="#d8b890" position={[10, 2, 4]} scale={[6, 4, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  );
}
/* end lighting */

/* start root */
/** The canvas; `onReady` signals the scene exists so the intro can start; rest goes to forms. */
export default function IndustrialScene({ onReady, ...form }) {
  // Render at up to 1.75x pixel density (1.25x on small screens) for sharp edges on weak GPUs.
  const dpr = useMemo(() => [1, window.innerWidth < 768 ? 1.25 : 1.75], []);
  return (
    <Canvas shadows="soft" dpr={dpr} camera={{ fov: FOV, near: 0.1, far: 500, position: [0, 4, 16] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => { gl.toneMappingExposure = 1.05; onReady(); }}>
      <Lighting />
      <CraneStructure />
      <HangingLoad {...form} />
      <CameraRig />
    </Canvas>
  );
}
/* end root */
