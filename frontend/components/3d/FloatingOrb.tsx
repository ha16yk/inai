"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * A compact rotating wireframe icosahedron with:
 * - Outer wireframe shell
 * - Inner counter-rotating shell (denser)
 * - Pulsing point cloud on surface
 * - 3 orbital rings at different tilts
 * - Global mouse controls gentle tilt
 */
export function FloatingOrb({
  color  = "#00d4d0",
  size   = 260,
  speed  = 1,
}: {
  color?: string;
  size?: number;
  speed?: number;
}) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(size, size);
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene  = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
    camera.position.z = 3.2;

    const c = new THREE.Color(color);

    // ── Outer wireframe ─────────────────────────────────────────────────
    const outerGeo = new THREE.IcosahedronGeometry(1, 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: c, wireframe: true, transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    scene.add(outer);

    // ── Inner wireframe ─────────────────────────────────────────────────
    const innerGeo = new THREE.IcosahedronGeometry(0.62, 3);
    const innerMat = new THREE.MeshBasicMaterial({
      color: c, wireframe: true, transparent: true, opacity: 0.18,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    scene.add(inner);

    // ── Surface particles ────────────────────────────────────────────────
    const PCOUNT = 220;
    const pPos   = new Float32Array(PCOUNT * 3);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < PCOUNT; i++) {
      const y   = 1 - (i / (PCOUNT - 1)) * 2;
      const r   = Math.sqrt(1 - y * y);
      const phi = goldenAngle * i;
      pPos[i * 3]     = Math.cos(phi) * r;
      pPos[i * 3 + 1] = y;
      pPos[i * 3 + 2] = Math.sin(phi) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: c, size: 0.035, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const pts = new THREE.Points(pGeo, pMat);
    scene.add(pts);

    // ── Orbital rings ────────────────────────────────────────────────────
    const ringDefs = [
      { r: 1.18, tube: 0.006, rx: Math.PI / 2,   ry: 0,           op: 0.35 },
      { r: 1.26, tube: 0.004, rx: Math.PI / 4,   ry: Math.PI / 5, op: 0.20 },
      { r: 1.34, tube: 0.003, rx: Math.PI / 6.5, ry: -Math.PI / 4,op: 0.15 },
    ];
    const rings: THREE.Mesh[] = [];
    for (const def of ringDefs) {
      const rGeo = new THREE.TorusGeometry(def.r, def.tube, 6, 80);
      const rMat = new THREE.MeshBasicMaterial({
        color: c, transparent: true, opacity: def.op,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(rGeo, rMat);
      ring.rotation.x = def.rx;
      ring.rotation.y = def.ry;
      scene.add(ring);
      rings.push(ring);
    }

    // ── Mouse tracking ───────────────────────────────────────────────────
    let targetRX = 0, targetRY = 0;
    function onMouseMove(e: MouseEvent) {
      targetRX = -(e.clientY / window.innerHeight - 0.5) * 0.6;
      targetRY =  (e.clientX / window.innerWidth  - 0.5) * 0.6;
    }
    window.addEventListener("mousemove", onMouseMove);

    // ── Animation ────────────────────────────────────────────────────────
    let raf: number;
    const clock = new THREE.Clock();
    const group = new THREE.Group();
    group.add(outer, inner, pts, ...rings);
    scene.add(group);

    function animate() {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime() * speed;

      outer.rotation.y  =  t * 0.20;
      outer.rotation.x  =  t * 0.09;
      inner.rotation.y  = -t * 0.27;
      inner.rotation.z  =  t * 0.14;
      pts.rotation.copy(outer.rotation);

      rings[0].rotation.z =  t * 0.12;
      rings[1].rotation.z = -t * 0.08;
      rings[2].rotation.y =  t * 0.06;

      // Smooth mouse tilt
      group.rotation.x += (targetRX - group.rotation.x) * 0.04;
      group.rotation.y += (targetRY - group.rotation.y) * 0.04;

      // Breathing
      const pulse = 1 + Math.sin(t * 1.1) * 0.025;
      outer.scale.setScalar(pulse);
      pts.scale.setScalar(pulse);

      renderer.render(scene, camera);
    }
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMouseMove);
      [outerGeo, innerGeo, pGeo].forEach((g) => g.dispose());
      [outerMat, innerMat, pMat].forEach((m) => m.dispose());
      rings.forEach((ring) => { ring.geometry.dispose(); (ring.material as THREE.Material).dispose(); });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, [color, size, speed]);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={mountRef} aria-hidden style={{ width: size, height: size, willChange: "transform" }} />
  );
}
