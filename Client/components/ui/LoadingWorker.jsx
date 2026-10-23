'use client';
import { jsx as _jsx } from 'react/jsx-runtime';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import gsap from 'gsap';

/* start scrap pieces */
// world x of every piece on the ground
const PIECES = [470, 700, 930, 1160, 1390, 1620];

// scrap drawn around its own origin (0 0) so it can rest on the ground or ride in the hand
const SCRAP = [
    '<path class="lw-metal" d="M-26 0 L-8 -30 L2 -8 L18 -34 L30 0 Z" /><path class="lw-metal-line" d="M-16 -16 L4 -20" />',
    '<path class="lw-metal" d="M-30 -24 h48 a12 12 0 0 1 0 24 h-48 a12 12 0 0 1 0 -24 z" /><ellipse class="lw-metal-line" cx="18" cy="-12" rx="4" ry="10" />',
    '<circle class="lw-metal" cx="0" cy="-22" r="22" /><circle class="lw-metal-line" cx="0" cy="-22" r="9" />',
    '<path class="lw-metal" d="M-24 0 v-42 h12 v30 h26 v12 z" /><circle class="lw-metal-line" cx="-6" cy="-28" r="4" />',
    '<circle class="lw-metal" cx="0" cy="-22" r="24" /><circle class="lw-metal-line" cx="0" cy="-22" r="8" /><circle class="lw-metal-line" cx="0" cy="-40" r="3" />',
    '<path class="lw-metal" d="M-26 0 L-20 -38 L0 -48 L22 -36 L28 0 Z" /><path class="lw-metal-line" d="M-20 -38 L8 0 M22 -36 L-6 0 M0 -48 L0 0" />',
];

// one group per piece, resting on the ground line (y = 758)
const WORLD = PIECES.map((x, i) => `<g class="lw-p${i}" transform="translate(${x} 758)">${SCRAP[i]}</g>`).join('');
/* end scrap pieces */

/* start scene markup */
/*
   The worker is drawn in fixed screen coordinates and never moves or changes size; only the
   ".lw-world" group (ground + pieces) is translated, so the scenery scrolls past him. Every limb is
   posed by writing its transform attribute from the shared "st" state (same idea as
   lib/animation/scene-state.js). His inner coordinates stay around x = 480 and a static wrapper
   shifts the whole body to WORKER_X.
*/
const SCENE = `
<g class="lw-world" transform="translate(420 0)">
    <line class="lw-ground" x1="-400" y1="760" x2="3600" y2="760" />
    <line class="lw-ground" x1="-400" y1="760" x2="3600" y2="760" stroke-dasharray="4 132" opacity=".4" />
    ${WORLD}
</g>
<g transform="translate(240 0)">
    <g class="lw-legB">
        <path class="lw-leg" d="M480 626 L480 700" />
        <g class="lw-shinB">
            <path class="lw-leg lw-shin" d="M480 700 L480 756" />
            <rect class="lw-boot" x="462" y="742" width="34" height="16" rx="6" />
        </g>
    </g>
    <g class="lw-legF">
        <path class="lw-leg" d="M480 626 L480 700" />
        <g class="lw-shinF">
            <path class="lw-leg lw-shin" d="M480 700 L480 756" />
            <rect class="lw-boot" x="464" y="742" width="34" height="16" rx="6" />
        </g>
    </g>
    <g class="lw-torso">
        <g class="lw-armB">
            <path class="lw-arm" d="M462 552 L462 612" />
            <g class="lw-foreB">
                <path class="lw-arm" d="M462 612 L462 662" />
                <circle class="lw-glove" cx="462" cy="668" r="10" />
            </g>
        </g>
        <path class="lw-cloth-fill" d="M452 560 q28 -22 56 0 l8 84 q-36 16 -72 0 z" />
        <path class="lw-stripe" d="M456 596 h48" />
        <rect class="lw-skin-fill" x="470" y="538" width="20" height="20" />
        <g class="lw-head">
            <path class="lw-helmet" d="M444 502 a36 28 0 0 1 72 0 z" />
            <rect class="lw-helmet" x="436" y="500" width="88" height="10" rx="5" />
            <path class="lw-skin-fill" d="M454 506 h52 v14 q0 24 -26 24 q-26 0 -26 -24 z" />
            <path class="lw-ear" d="M454 522 q-6 4 0 8" />
            <path class="lw-ear" d="M506 522 q6 4 0 8" />
            <g class="lw-eyes">
                <circle class="lw-eye" cx="468" cy="522" r="3.4" />
                <circle class="lw-eye" cx="492" cy="522" r="3.4" />
            </g>
            <path class="lw-brow" d="M460 514 q8 -5 16 0" />
            <path class="lw-brow" d="M484 514 q8 -5 16 0" />
            <path class="lw-nose" d="M480 514 v14 q0 4 5 4" />
            <path class="lw-brow" d="M470 540 q10 5 20 0" />
        </g>
        <g class="lw-armF">
            <path class="lw-arm" d="M504 552 L504 612" />
            <g class="lw-foreF">
                <path class="lw-arm" d="M504 612 L504 660" />
                <g class="lw-handF"><circle class="lw-glove" cx="504" cy="662" r="11" /></g>
            </g>
        </g>
    </g>
    <g class="lw-exclaim" opacity="0" transform="translate(548 466)">
        <rect x="-5" y="0" width="10" height="22" rx="5" />
        <circle cx="0" cy="32" r="5" />
    </g>
    <rect class="lw-hit" x="416" y="446" width="176" height="332" />
</g>
`;
/* end scene markup */

/* start tuning */
const WORKER_X = 720; // screen x the worker stands on
const START_WX = 300; // his world x before the first piece
const SPEED = 0.0055; // seconds of walking per world unit
const LAST = PIECES.length - 1; // the last piece is reserved so the load can always finish
const STOP = 68; // how far before a piece he stops to pick it up
const COLLECT_X = 548; // pose-space point the glove reaches for (screen x = WORKER_X + STOP)
const COLLECT_Y = 738;
const HAND_X = 504; // pose-space glove centre, where a grabbed piece is parked
const HAND_Y = 662;
const GROUND = 760;
const HIP = { x: 480, y: 626 };
const KNEE = 700;
const SH = { x: 24, y: -74 }; // shoulder, relative to the hip
const ARM1 = 60;
const ARM2 = 48;
const LEG1 = 74;
const LEG2 = 60;
const CROUCH = 40; // how far the hip drops when he stoops
const BEND = 42; // torso lean while reaching
/* end tuning */

/* start math */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const deg = (r) => (r * 180) / Math.PI;
const cos = (d) => Math.cos((d * Math.PI) / 180);
const sin = (d) => Math.sin((d * Math.PI) / 180);

// two-bone IK: absolute angle (radians) of the upper and lower bone; "sign" picks the bend side
const solveIK = (bx, by, tx, ty, l1, l2, sign) => {
    let d = Math.hypot(tx - bx, ty - by) || 0.001;
    d = clamp(d, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.5);
    const a = Math.atan2(ty - by, tx - bx);
    const off = Math.acos(clamp((d * d + l1 * l1 - l2 * l2) / (2 * d * l1), -1, 1));
    return { up: a + sign * off, fore: a - sign * off };
};
/* end math */

/* start component */
const LoadingWorker = forwardRef(({ onDone }, ref) => {
    const host = useRef(null);
    const ctl = useRef({});
    const done = useRef(onDone);
    done.current = onDone;
    useEffect(() => {
        const svg = host.current;
        const q = (s) => svg.querySelector(s);
        const world = q('.lw-world');
        const torso = q('.lw-torso');
        const head = q('.lw-head');
        const eyes = q('.lw-eyes');
        const armB = q('.lw-armB');
        const armF = q('.lw-armF');
        const foreB = q('.lw-foreB');
        const foreF = q('.lw-foreF');
        const legB = q('.lw-legB');
        const legF = q('.lw-legF');
        const shinB = q('.lw-shinB');
        const shinF = q('.lw-shinF');
        const hand = q('.lw-handF');
        const exclaim = q('.lw-exclaim');
        const hit = q('.lw-hit');
        const pieces = PIECES.map((_, i) => q(`.lw-p${i}`));
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // one state object drives every transform, so GSAP only ever tweens numbers
        const st = { wx: START_WX, torso: 0, crouch: 0, ik: 0, reachX: HAND_X, reachY: HAND_Y, head: 0, eyeX: 0, eyeY: 0, walk: 0 };
        const spin = { wx: START_WX }; // last x, used to gauge how fast he is walking

        const paint = (dt) => {
            const ms = dt || 16;
            const speed = (Math.abs(st.wx - spin.wx) / ms) * 1000; // world units per second
            spin.wx = st.wx;
            st.walk += (clamp(speed / 180, 0, 1) - st.walk) * clamp(ms / 90, 0, 0.6);

            const w = st.walk;
            const step = st.wx * 0.14;
            const dy = st.crouch * CROUCH - Math.abs(Math.sin(step)) * 4 * w; // stoop + walk bob
            const hipY = HIP.y + dy;
            const shx = HIP.x + SH.x * cos(st.torso) - SH.y * sin(st.torso);
            const shy = hipY + SH.x * sin(st.torso) + SH.y * cos(st.torso);

            // legs: feet rest on the ground, knees bend forward
            const sf = Math.sin(step);
            const sb = Math.sin(step + Math.PI);
            const solB = solveIK(HIP.x, hipY, 480 - 16 + sb * 30 * w, GROUND - Math.max(0, sb) * 30 * w, LEG1, LEG2, -1);
            const solF = solveIK(HIP.x, hipY, 480 + 16 + sf * 30 * w, GROUND - Math.max(0, sf) * 30 * w, LEG1, LEG2, -1);

            // front arm: swings while walking, reaches and grabs with IK
            const solA = solveIK(shx, shy, st.reachX, st.reachY, ARM1, ARM2, 1);
            const armFdeg = st.ik * (deg(solA.up) - 90 - st.torso) + (1 - st.ik) * (-sf * 18 * w - 4);
            const foreFdeg = st.ik * (deg(solA.fore) - deg(solA.up)) + (1 - st.ik) * 12;
            const armBdeg = -sb * 16 * w - st.ik * 26 - 3;
            const foreBdeg = 10 + st.ik * 18;

            const d2 = dy.toFixed(2);
            world.setAttribute('transform', `translate(${(WORKER_X - st.wx).toFixed(2)} 0)`);
            legB.setAttribute('transform', `translate(0 ${d2}) rotate(${(deg(solB.up) - 90).toFixed(2)} ${HIP.x} ${HIP.y})`);
            shinB.setAttribute('transform', `rotate(${(deg(solB.fore) - deg(solB.up)).toFixed(2)} 480 ${KNEE})`);
            legF.setAttribute('transform', `translate(0 ${d2}) rotate(${(deg(solF.up) - 90).toFixed(2)} ${HIP.x} ${HIP.y})`);
            shinF.setAttribute('transform', `rotate(${(deg(solF.fore) - deg(solF.up)).toFixed(2)} 480 ${KNEE})`);
            torso.setAttribute('transform', `translate(0 ${d2}) rotate(${st.torso.toFixed(2)} ${HIP.x} ${HIP.y})`);
            head.setAttribute('transform', `rotate(${(st.head - st.torso * 0.55).toFixed(2)} 480 548)`);
            eyes.setAttribute('transform', `translate(${st.eyeX.toFixed(2)} ${st.eyeY.toFixed(2)})`);
            armF.setAttribute('transform', `rotate(${armFdeg.toFixed(2)} 504 552)`);
            foreF.setAttribute('transform', `rotate(${foreFdeg.toFixed(2)} 504 612)`);
            armB.setAttribute('transform', `rotate(${armBdeg.toFixed(2)} 462 552)`);
            foreB.setAttribute('transform', `rotate(${foreBdeg.toFixed(2)} 462 612)`);
        };

        paint(16);
        if (reduced) { // hold the still pose, and finish the moment the load is done
            ctl.current.finish = () => done.current && done.current();
            return undefined;
        }

        let master = null;
        let idle = null;
        let loadDone = false;
        let finished = false;
        let reacting = false;

        // park a piece in the hand so it follows the arm from then on
        const attach = (i) => {
            const el = pieces[i];
            if (!el)
                return;
            el.setAttribute('transform', `translate(${HAND_X} ${HAND_Y})`);
            hand.appendChild(el);
        };

        const buildPick = (tl, i, from, k) => {
            const stop = PIECES[i] - STOP;
            tl.to(st, { wx: stop, duration: (stop - from) * SPEED * k, ease: 'none' });
            tl.to(st, { torso: BEND, crouch: 1, ik: 1, reachX: COLLECT_X, reachY: COLLECT_Y, duration: 0.3 * k, ease: 'power2.inOut' });
            tl.call(() => attach(i));
            tl.to({}, { duration: 0.12 * k });
            tl.to(st, { torso: 0, crouch: 0, reachX: HAND_X, reachY: HAND_Y, duration: 0.34 * k, ease: 'power2.inOut' });
            tl.to(pieces[i], { opacity: 0, duration: 0.16 * k }, '>-0.08');
            tl.call(() => { const el = pieces[i]; if (el) el.remove(); });
            tl.to(st, { ik: 0, duration: 0.22 * k, ease: 'power2.inOut' }, '<');
        };

        const finishUp = () => {
            if (finished)
                return;
            finished = true;
            if (idle) {
                idle.kill();
                idle = null;
                st.head = 0;
                st.eyeX = 0;
                st.eyeY = 0;
            }
            buildPick(gsap.timeline({ onComplete: () => done.current && done.current() }), LAST, PIECES[LAST - 1] - STOP, 0.55);
        };

        const startIdle = () => {
            idle = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut' } });
            idle.to(st, { head: 5, duration: 1.1 });
            idle.to(st, { eyeX: 4, duration: 1.1 }, '<');
        };

        const react = (dir, up) => {
            if (finished || reacting)
                return;
            reacting = true;
            const surprised = st.crouch > 0.3;
            const wasIdle = !!(idle && idle.isActive());
            const wasMaster = !!(master && master.isActive());
            if (wasIdle)
                idle.pause();
            if (wasMaster)
                master.pause();
            const t = gsap.timeline({ onComplete: () => {
                reacting = false;
                if (loadDone && !wasMaster) {
                    finishUp();
                    return;
                }
                if (wasIdle)
                    idle.resume();
                if (wasMaster) {
                    master.resume();
                    if (loadDone)
                        gsap.to(master, { timeScale: 3, duration: 0.3, overwrite: true });
                }
            } });
            t.to(st, { head: surprised || up ? -7 : dir * 14, duration: 0.22, ease: 'power2.out' }, 0);
            t.to(st, { eyeX: dir * 5, eyeY: surprised || up ? -3 : 0, duration: 0.22, ease: 'power2.out' }, 0);
            if (surprised)
                t.to(exclaim, { opacity: 1, duration: 0.18 }, 0.12);
            t.to({}, { duration: 0.5 });
            t.to(st, { head: 0, duration: 0.25, ease: 'power2.out' }, '>-.08');
            t.to(st, { eyeX: 0, eyeY: 0, duration: 0.25, ease: 'power2.out' }, '<');
            if (surprised)
                t.to(exclaim, { opacity: 0, duration: 0.2 }, '<');
        };

        const finish = () => {
            if (loadDone)
                return;
            loadDone = true;
            if (finished || reacting)
                return; // a reaction in flight will wrap things up when it ends
            if (master && master.isActive())
                gsap.to(master, { timeScale: 3, duration: 0.3, overwrite: true });
            else
                finishUp();
        };

        const onClick = (e) => {
            const m = svg.getScreenCTM();
            if (!m)
                return;
            const p = svg.createSVGPoint();
            p.x = e.clientX;
            p.y = e.clientY;
            const loc = p.matrixTransform(m.inverse());
            react(loc.x >= WORKER_X ? 1 : -1, loc.y < 610);
        };

        ctl.current.finish = finish;
        hit.addEventListener('click', onClick);
        const tick = (time, dt) => paint(dt);
        gsap.ticker.add(tick);
        master = gsap.timeline({ onComplete: () => (loadDone ? finishUp() : startIdle()) });
        let from = START_WX;
        for (let i = 0; i < LAST; i += 1) {
            buildPick(master, i, from, 1); // pieces 0..LAST-1 on the way, the last is reserved
            from = PIECES[i] - STOP;
        }
        return () => {
            gsap.ticker.remove(tick);
            gsap.killTweensOf(st);
            if (master)
                master.kill();
            if (idle)
                idle.kill();
            hit.removeEventListener('click', onClick);
        };
    }, []);
    /* end engine */
    useImperativeHandle(ref, () => ({ finish: () => ctl.current.finish && ctl.current.finish() }), []);
    return _jsx('svg', { ref: host, className: 'lw-svg', viewBox: '0 0 1920 1080', preserveAspectRatio: 'xMidYMid meet', dangerouslySetInnerHTML: { __html: SCENE } });
});
/* end component */
export default LoadingWorker;

