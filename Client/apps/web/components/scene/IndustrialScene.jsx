'use client';

import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import { sceneState } from '@/lib/animation/scene-state';
import LoginForm from '@/components/auth/LoginForm';
import { RegisterFormBody } from '@/components/auth/RegisterForm';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';

const FOV = 38;
const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);
const SIDE_ZOOM = 1.55;
const SIDE_FIT = 1.04;
const SIDE_WIDTH = 7.3;
const SIDE_PAN = 0;
const SIDE_LOOK_Y = 2.6;
const LOGIN_ZOOM = 1.15;
const LOGIN_SHIFT = -0.13;

const JIB_Y = 8.2;
const PIVOT_Y = 7.35;
const ROPE_MAX = 2.7;
const ROPE_LIFT = 0.9;
const HOIST_RAISE = 1.5;
const BOX_DROP = 3.3;

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const steel = new THREE.MeshStandardMaterial({ color: '#4a5155', metalness: 0.7, roughness: 0.5 });
const darkSteel = new THREE.MeshStandardMaterial({ color: '#2c3134', metalness: 0.75, roughness: 0.45 });
const paint = new THREE.MeshStandardMaterial({ color: '#8b6d2c', metalness: 0.35, roughness: 0.7 });
const cableMat = new THREE.MeshStandardMaterial({ color: '#8d9194', metalness: 0.95, roughness: 0.28 });

function segment(a, b) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const d = B.clone().sub(A);
  const len = d.length();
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

function hash1(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function neonFlicker(t) {
  let v = 0.94 + 0.06 * Math.sin(t * 71.0);
  const burst = Math.sin(t * 0.7) * Math.sin(t * 1.9 + 1.3);
  if (burst > 0.5) v *= Math.sin(t * 47.0) > 0 ? 0.3 : 0.92;
  const b = Math.floor(t * 24);
  const r = hash1(b);
  if (r < 0.05) v *= 0.06;
  else if (r < 0.11) v *= 0.4;
  else if (r < 0.17) v *= 0.7;
  return Math.max(0, v);
}

function rng(seed) {
  return () => ((seed = (seed + 0x6d2b79f5) | 0), (Math.imul(seed ^ (seed >>> 15), 1 | seed) >>> 0) / 4294967296);
}

function paintMetal(base, seed, bump) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const R = rng(seed);
  g.fillStyle = bump ? '#808080' : base;
  g.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    const gr = g.createLinearGradient(x, 0, x + 32, 0);
    gr.addColorStop(0, bump ? '#d0d0d0' : 'rgba(255,255,255,.10)');
    gr.addColorStop(0.5, bump ? '#303030' : 'rgba(0,0,0,.30)');
    gr.addColorStop(1, bump ? '#d0d0d0' : 'rgba(255,255,255,.10)');
    g.fillStyle = gr;
    g.fillRect(x, 0, 32, 512);
  }
  if (!bump) {
    for (let i = 0; i < 70; i++) {
      g.fillStyle = R() > 0.5 ? 'rgba(20,24,12,.10)' : 'rgba(150,150,110,.07)';
      g.beginPath();
      g.arc(R() * 512, R() * 512, 20 + R() * 70, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = R() * 512;
      const y = 180 + R() * 330;
      const h = 40 + R() * 160;
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, 'rgba(120,58,22,.0)');
      gr.addColorStop(0.3, 'rgba(120,58,22,.38)');
      gr.addColorStop(1, 'rgba(70,35,15,0)');
      g.fillStyle = gr;
      g.fillRect(x, y, 2 + R() * 7, h);
    }
    for (let i = 0; i < 4500; i++) {
      g.fillStyle = `rgba(${R() > 0.5 ? '0,0,0' : '210,200,170'},${R() * 0.18})`;
      g.fillRect(R() * 512, R() * 512, 1 + R() * 2, 1 + R() * 2);
    }
    g.strokeStyle = 'rgba(210,205,180,.22)';
    g.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const x = R() * 512;
      const y = R() * 512;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (R() - 0.5) * 90, y + (R() - 0.5) * 30);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (!bump) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function CraneStructure() {
  const x0 = -12;
  const x1 = 21;
  const seg = 1.2;
  const h = 0.9;
  const n = Math.round((x1 - x0) / seg);
  return (
    <group>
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
      <Seg a={[-7, 9.1, 0]} b={[x1 - 2, JIB_Y + h / 2, 0]} t={0.05} m={cableMat} round />
      <Seg a={[-7, 9.1, 0]} b={[x0 + 1, JIB_Y + h / 2, 0]} t={0.05} m={cableMat} round />
    </group>
  );
}

function HangingLoad({ formVisible, interactive, onAuthenticated, portal, ...side }) {
  const trolley = useRef(null);
  const hang = useRef(null);
  const load = useRef(null);
  const r1 = useRef(null);
  const r2 = useRef(null);
  const ph = useRef({ phi: 0, w: 0, x: 0, v: 0, a: 0, t: 0 });
  const slings = useMemo(
    () =>
      [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz]) => segment([0, -0.2, 0], [sx * 1.15, -2.0, sz * 2.85])),
    [],
  );

  useFrame((_, delta) => {
    const s = sceneState;
    const p = ph.current;
    const dt = Math.min(delta, 1 / 30);
    if (dt <= 0) return;
    p.t += dt;

    const x = s.trolley;
    const v = (x - p.x) / dt;
    p.a += ((v - p.v) / dt - p.a) * Math.min(1, dt * 8);
    p.x = x;
    p.v = v;

    const ropeLen = Math.max(ROPE_MAX - ROPE_LIFT * s.lift - HOIST_RAISE * s.hoist, 0.25);
    const L = ropeLen + BOX_DROP;

    const calm = 1 - s.side;
    let idle = 0;
    if (!s.reduced) {
      for (let i = 0; i < 2; i++) {
        const h = dt / 2;
        const acc = -(9.81 / L) * p.phi - 0.35 * p.w - p.a / L;
        p.w += acc * h;
        p.phi += p.w * h;
      }
      p.phi = THREE.MathUtils.clamp(p.phi, -0.3, 0.3);

      idle = 0.05 * Math.sin(p.t * 0.7);
      hang.current.rotation.x = 0.004 * Math.sin(p.t * 0.41 + 1) * calm;
      hang.current.rotation.y = 0.006 * Math.sin(p.t * 0.33) * calm;
    }
    hang.current.position.set(x, PIVOT_Y, 0);
    hang.current.rotation.z = (p.phi + idle) * calm;
    trolley.current.position.x = x;
    load.current.position.y = -ropeLen;
    load.current.rotation.y = sceneState.yaw;
    for (const r of [r1.current, r2.current]) {
      r.scale.y = ropeLen;
      r.position.y = -ropeLen / 2;
    }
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
          {slings.map((sg, i) => (
            <mesh key={i} geometry={unitCyl} material={cableMat} position={sg.pos} quaternion={sg.quat} scale={[0.03, sg.len, 0.03]} castShadow />
          ))}
          <group position={[0, -BOX_DROP, 0]}>
            <ShippingContainer formVisible={formVisible} interactive={interactive} onAuthenticated={onAuthenticated} portal={portal} {...side} />
          </group>
        </group>
      </group>
    </>
  );
}

function HandleLock({ side }) {
  const dir = -side;
  const g = useRef(null);
  useFrame(() => {
    if (g.current) g.current.rotation.y = (1 - sceneState.lock) * side * (Math.PI / 2);
  });
  return (
    <group ref={g} position={[side * 0.9, 0.1, 0.125]}>
      <mesh geometry={unitCyl} material={steel} position={[dir * 0.12, 0, 0]} rotation-z={Math.PI / 2} scale={[0.03, 0.26, 0.03]} castShadow />
      <mesh geometry={unitCyl} material={darkSteel} position={[dir * 0.25, 0, 0]} scale={[0.032, 0.1, 0.032]} castShadow />
      <mesh geometry={unitCyl} material={darkSteel} position={[dir * 0.06, 1.0, 0.02]} rotation-z={Math.PI / 2} scale={[0.03, 0.12, 0.03]} castShadow />
      <mesh geometry={unitCyl} material={darkSteel} position={[dir * 0.06, -1.2, 0.02]} rotation-z={Math.PI / 2} scale={[0.03, 0.12, 0.03]} castShadow />
    </group>
  );
}

function ShippingContainer({
  formVisible,
  interactive,
  onAuthenticated,
  portal,
  lang,
  onNavigate,
  sideForm,
  sideVisible,
  onSideBack,
  onAccountDone,
}) {
  const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * 1.2, y * 1.28, z * 2.96])));
  const left = useRef(null);
  const right = useRef(null);
  const glow = useRef(null);
  const flick = useRef(0);

  const T = useMemo(() => {
    const mk = (rx, ry) => {
      const map = paintMetal('#4a6338', 3, false);
      const bump = paintMetal('#fff', 3, true);
      map.repeat.set(rx, ry);
      bump.repeat.set(rx, ry);
      return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, metalness: 0.45, roughness: 0.62 });
    };
    const innerMap = paintMetal('#4a6338', 3, false);
    const innerBump = paintMetal('#fff', 3, true);
    innerMap.repeat.set(0.8, 0.8);
    innerBump.repeat.set(0.8, 0.8);
    return {
      wall: mk(1.5, 1),
      door: mk(0.5, 1),
      inner: new THREE.MeshStandardMaterial({
        map: innerMap,
        bumpMap: innerBump,
        bumpScale: 1.6,
        metalness: 0.2,
        roughness: 0.9,
        side: THREE.BackSide,
      }),
      neon: new THREE.MeshStandardMaterial({
        color: '#0d1608',
        emissive: new THREE.Color('#6FCF3F'),
        emissiveIntensity: 2.6,
        roughness: 0.4,
        metalness: 0,
      }),
    };
  }, []);

  useEffect(
    () => () => {
      for (const m of [T.wall, T.door, T.inner, T.neon]) {
        m.map?.dispose();
        m.bumpMap?.dispose();
        m.dispose();
      }
    },
    [T],
  );

  useFrame((_, delta) => {
    const s = sceneState;
    const d = s.door;

    left.current.rotation.y = -d * 1.9;
    right.current.rotation.y = d * 1.9;

    let f = 1;
    if (!s.reduced && d > 0.01) {
      flick.current += delta;
      f = neonFlicker(flick.current);
    }
    T.neon.emissiveIntensity = 2.6 * f;
    glow.current.intensity = 2.0 * d * f;
  });

  const Door = ({ side }) => (
    <group ref={side === 1 ? left : right} position={[-side * 1.2, 0, 3.07]}>
      <mesh geometry={unitBox} material={T.door} position={[side * 0.6, 0, 0]} scale={[1.2, 2.5, 0.07]} castShadow receiveShadow />
      {[0.3, 0.9].map((o) => (
        <group key={o}>
          <Seg a={[side * o, -1.2, 0.09]} b={[side * o, 1.2, 0.09]} t={0.035} m={steel} round />
          <Bx p={[side * o, 0.1, 0.12]} s={[0.12, 0.05, 0.07]} m={darkSteel} />
        </group>
      ))}
      {[-0.9, 0, 0.9].map((y) => (
        <mesh key={y} geometry={unitCyl} material={darkSteel} position={[0, y, 0.01]} scale={[0.055, 0.2, 0.055]} castShadow />
      ))}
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
      <group position={[0, 1.24, 2.9]}>
        <mesh geometry={unitCyl} material={T.neon} rotation-z={Math.PI / 2} scale={[0.06, 1.3, 0.06]} />
      </group>
      <pointLight ref={glow} position={[0, 0.85, 2.6]} color="#6FCF3F" intensity={1.8} distance={7} decay={2} />
      {corners.map((c, i) => (
        <Bx key={i} p={c} s={[0.24, 0.24, 0.24]} m={darkSteel} />
      ))}
      {[-1, 1].flatMap((x) => [-1, 1].map((y) => <Bx key={`${x}${y}`} p={[x * 1.22, y * 1.3, 0]} s={[0.1, 0.12, 5.9]} m={darkSteel} />))}
      {[-1, 1].map((x) => (
        <Bx key={x} p={[x * 1.2, 0, 3]} s={[0.14, 2.6, 0.14]} m={darkSteel} />
      ))}
      {[-1, 1].map((y) => (
        <Bx key={y} p={[0, y * 1.3, 3]} s={[2.44, 0.14, 0.14]} m={darkSteel} />
      ))}
      <Door side={1} />
      <Door side={-1} />

      <group position={[0, 0, 2.9]}>
        <Html transform occlude={[left, right]} portal={portal} distanceFactor={2.4} zIndexRange={[10, 0]} position={[0, 0, 0.08]}>
          <div className="lf-anchor">
            <div className="lf-panel" inert={!interactive} style={{ opacity: formVisible ? 1 : 0, visibility: formVisible ? 'visible' : 'hidden', pointerEvents: interactive ? 'auto' : 'none', transition: `opacity .35s ease, visibility 0s linear ${formVisible ? '0s' : '.35s'}` }}>
              <LoginForm lang={lang} onAuthenticated={onAuthenticated} onNavigate={onNavigate} />
            </div>
          </div>
        </Html>
      </group>
      <group position={[-1.275, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <Html transform portal={portal} distanceFactor={2.0} zIndexRange={[10, 0]}>
          <div className="lf-side-anchor">
            <div className={`lf-side ${sideVisible ? 'is-on' : ''}`} inert={!sideVisible}>
              {sideForm === 'register' && <RegisterFormBody lang={lang} onBack={onSideBack} onDone={() => onAccountDone?.()} />}
              {sideForm === 'forgot' && <ForgotPasswordForm lang={lang} onBack={onSideBack} />}
              {sideForm === 'reset' && <ResetPasswordForm lang={lang} onBack={onSideBack} />}
            </div>
          </div>
        </Html>
      </group>
    </group>
  );
}

function CameraRig() {
  const { camera, size } = useThree();
  useFrame(() => {
    const s = sceneState;
    const aspect = size.width / size.height;
    const wide = aspect > 1.3;

    const ready = wide ? 10.4 : Math.max(10.4, 2.9 / (aspect * 2 * TAN));
    const base = THREE.MathUtils.lerp(wide ? 22 : 26, ready, s.approach) + s.pull * (wide ? 5 : 8);

    const k = Math.min(SIDE_ZOOM, (SIDE_FIT * 2 * base * TAN * aspect) / SIDE_WIDTH);
    const z = (k - 1) * s.side;

    const loginIn = 1 + (LOGIN_ZOOM - 1) * (1 - s.side);
    const dist = base / (1 + z) / loginIn;

    const visW = 2 * dist * TAN * aspect;

    const shiftX = wide ? LOGIN_SHIFT * visW * (1 - s.side) : 0;
    const lookX = shiftX + s.camX + (wide ? s.side * SIDE_PAN * visW : 0);

    const lookY = THREE.MathUtils.lerp(4.4, 2.3, s.approach) * (1 - s.side) + s.side * SIDE_LOOK_Y;

    camera.position.set(lookX - s.camX * 0.25, lookY + 0.5 * (1 - s.side), dist);
    camera.lookAt(lookX, lookY, 0);
  });
  return null;
}

function Lighting() {
  return (
    <>
      <fogExp2 attach="fog" args={['#7f8a90', 0.013]} />
      <hemisphereLight args={['#b4c2cf', '#4a463d', 1.2]} />
      <directionalLight position={[9, 10, 8]} intensity={3.0} color="#f0e9d8" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={16} shadow-camera-bottom={-16} shadow-camera-near={1} shadow-camera-far={45} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={5} />
      <Environment resolution={256} frames={1} environmentIntensity={0.85}>
        <Lightformer form="rect" intensity={1.6} color="#d9dde0" position={[0, 9, 6]} scale={[22, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.9} color="#9fb1c4" position={[-9, 4, 5]} scale={[10, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.7} color="#d8b890" position={[10, 2, 4]} scale={[6, 4, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  );
}

export default function IndustrialScene({ onReady, ...form }) {
  const dpr = useMemo(() => [1, window.innerWidth < 768 ? 1.25 : 1.75], []);
  return (
    <Canvas shadows="soft" dpr={dpr} camera={{ fov: FOV, near: 0.1, far: 500, position: [0, 4, 16] }} gl={{ antialias: true, powerPreference: 'high-performance' }} onCreated={({ gl }) => { gl.toneMappingExposure = 1.05; onReady(); }}>
      <Lighting />
      <CraneStructure />
      <HangingLoad {...form} />
      <CameraRig />
    </Canvas>
  );
}
