"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MODES, poses, type Aging, type Mode } from "../lib/aging";

const V = THREE.Vector3;
const UP = new V(0, 1, 0);

/** Shoulder, elbow, wrist and a hand whose fingers follow the three grasp signals. */
function makeArm(color: string, ghost: boolean) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, transparent: ghost, opacity: ghost ? 0.3 : 1, depthWrite: !ghost });
  const root = new THREE.Group();
  const limb = (r1: number, r2: number) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, 1, 28), mat); root.add(m); return m; };
  const ball = (r: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), mat); root.add(m); return m; };
  const upper = limb(0.3, 0.23), fore = limb(0.22, 0.15), shoulder = ball(0.36), elbow = ball(0.25), wrist = ball(0.18);
  const hand = new THREE.Group();
  root.add(hand);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.17, 0.62), mat);
  palm.position.z = 0.42;
  hand.add(palm);
  const finger = (x: number, len: number) => {
    const base = new THREE.Group(), tip = new THREE.Group();
    const seg = (l: number, r: number) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l - r, 6, 14), mat); m.rotation.x = Math.PI / 2; m.position.z = l / 2; return m; };
    base.add(seg(len, 0.068)); tip.add(seg(len * 0.85, 0.06));
    tip.position.z = len; base.add(tip); base.position.set(x, 0, 0.72); hand.add(base);
    return { base, tip };
  };
  const fingers = [-0.24, -0.08, 0.08, 0.24].map((x, i) => finger(x, [0.34, 0.38, 0.36, 0.28][i]));
  const thumb = finger(-0.34, 0.3);
  thumb.base.position.z = 0.3;

  const along = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    const d = b.clone().sub(a);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.scale.y = d.length();
    m.quaternion.setFromUnitVectors(UP, d.normalize());
  };
  const S = new V(0, 0.9, -2.2), L1 = 1.9, L2 = 1.9;
  return {
    root, mat,
    set(p: number[]) {
      const [tx, ty, tz, rx, pinch, scoop, spread] = p;
      const W = new V((ty + 0.067) * 6.5, 0.35 + tz * 5, 0.55 + (tx - 0.44) * 6);
      const line = W.clone().sub(S), far = Math.min(line.length(), L1 + L2 - 0.02);
      line.normalize();
      W.copy(S).addScaledVector(line, far);
      const down = new V(0.35, -1, 0);
      down.addScaledVector(line, -down.dot(line)).normalize();
      const E = S.clone().addScaledVector(line, far / 2).addScaledVector(down, Math.sqrt(Math.max(0, L1 * L1 - (far * far) / 4)));
      shoulder.position.copy(S); elbow.position.copy(E); wrist.position.copy(W);
      along(upper, S, E); along(fore, E, W);
      hand.position.copy(W);
      hand.rotation.set(0.1, 0, rx * 1.2);
      const curl = [pinch, pinch, scoop, scoop];
      fingers.forEach((f, i) => { f.base.rotation.x = curl[i] * 1.25; f.tip.rotation.x = curl[i] * 1.35; });
      thumb.base.rotation.set(0.2 + spread * 0.9, -0.95 + spread * 0.5 + pinch * 0.35, 0);
      thumb.tip.rotation.x = pinch * 0.6;
    },
  };
}

export default function Arm({ a, bin, day, mode }: { a: Aging; bin: Int16Array; day: number; mode: Mode }) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(true);
  const [broken, setBroken] = useState(false);
  const seq = useMemo(() => poses(a, bin, day, mode), [a, bin, day, mode]);
  const live = useRef({ seq, on, color: MODES[mode].color });
  live.current = { seq, on, color: MODES[mode].color };

  useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) setOn(false); }, []);

  useEffect(() => {
    const el = box.current!;
    let gl: THREE.WebGLRenderer;
    try { gl = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setBroken(true); return; }
    gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    el.appendChild(gl.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    cam.position.set(5.6, 3.4, 6.4);
    const orbit = new OrbitControls(cam, gl.domElement);
    orbit.target.set(0, 0.1, -0.1);
    orbit.enableZoom = false; orbit.enablePan = false;
    orbit.minPolarAngle = 0.5; orbit.maxPolarAngle = 1.6;
    gl.domElement.style.touchAction = "pan-y";
    scene.add(new THREE.HemisphereLight("#ffffff", "#b9c4bd", 2.2));
    const sun = new THREE.DirectionalLight("#ffffff", 2.4);
    sun.position.set(3, 6, 4);
    scene.add(sun);
    const floor = new THREE.GridHelper(9, 18, "#b7c2ba", "#dbe2dc");
    floor.position.y = -1.9;
    scene.add(floor);
    const real = makeArm("#17211d", true), dec = makeArm(live.current.color, false);
    scene.add(real.root, dec.root);
    const size = () => {
      const w = el.clientWidth, h = el.clientHeight;
      gl.setSize(w, h);
      cam.aspect = w / h;
      cam.fov = w / h < 1.1 ? 44 : 34;
      cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    size();
    let raf = 0, last = performance.now(), t = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const { seq, on, color } = live.current, n = seq.real.length;
      if (on) t += Math.min(0.1, (now - last) / 1000) * a.hz;
      last = now;
      const i = Math.floor(t) % n, j = Math.min(i + 1, n - 1), f = t % 1;
      // Don't glide across a restart; it would look like decoding.
      const mix = (s: number[][]) => (j % (3 * a.hz) === 0 ? s[i] : s[i].map((x, k) => x + (s[j][k] - x) * f));
      real.set(mix(seq.real)); dec.set(mix(seq.dec));
      dec.mat.color.set(color);
      orbit.update();
      gl.render(scene, cam);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); orbit.dispose();
      scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      real.mat.dispose(); dec.mat.dispose(); gl.dispose(); gl.domElement.remove();
    };
  }, [a]);

  return (
    <figure>
      <div ref={box} className="arm" role="img" aria-label="Two overlaid arms. The pale one is the movement the person was following. The solid one is decoded from their spikes.">
        {broken && <p>This browser can&apos;t draw the 3D arm. The chart below has the same results.</p>}
      </div>
      <figcaption className="bar">
        <button onClick={() => setOn(!on)}>{on ? "Pause" : "Play"}</button>
        <span className="key"><span><i style={{ opacity: 0.35 }} />movement they followed</span><span><i style={{ background: MODES[mode].color }} />decoded from spikes</span></span>
        <span className="quiet">Drag to look around. The decoded arm restarts from the true pose every 3 seconds.</span>
      </figcaption>
    </figure>
  );
}
