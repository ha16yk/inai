"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Three.js neural sphere — InAi hero centrepiece.
 *
 * Features:
 * - 3500 Fibonacci-lattice particles (cyan/violet/white gradient)
 * - Neural connection lines between nearby particles (sparse, additive)
 * - 3 tilted orbit rings (TorusGeometry)
 * - Breathing pulse — sphere radius oscillates with sine wave
 * - Mouse warp distortion on cursor proximity
 * - Idle Y-rotation + gentle X rock
 *
 * Applies: antigravity-design-expert, 3d-web-experience, scroll-experience
 */
export function NeuralSphere() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isMobile = window.innerWidth < 768;
    const PARTICLE_COUNT = isMobile ? 1400 : 3500;
    const BASE_RADIUS = isMobile ? 1.8 : 2.5;
    const WARP_RADIUS = 0.65;
    const WARP_STRENGTH = 0.42;

    // ─── Renderer ─────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    // ─── Scene / Camera ───────────────────────────────────────────────────
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, mount.clientWidth / mount.clientHeight, 0.1, 100);
    camera.position.z = 5.5;

    // ─── Colours ──────────────────────────────────────────────────────────
    const colorCyan   = new THREE.Color("#00d4d0");
    const colorViolet = new THREE.Color("#a855f7");
    const colorWhite  = new THREE.Color("#e2e8f0");

    // ─── Particles ────────────────────────────────────────────────────────
    const positions    = new Float32Array(PARTICLE_COUNT * 3);
    const basePositions = new Float32Array(PARTICLE_COUNT * 3);
    const colors       = new Float32Array(PARTICLE_COUNT * 3);

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const y   = 1 - (i / (PARTICLE_COUNT - 1)) * 2;
      const r   = Math.sqrt(1 - y * y);
      const phi = goldenAngle * i;
      const x = Math.cos(phi) * r * BASE_RADIUS;
      const z = Math.sin(phi) * r * BASE_RADIUS;
      const ys = y * BASE_RADIUS;

      positions[i * 3]     = x;
      positions[i * 3 + 1] = ys;
      positions[i * 3 + 2] = z;
      basePositions[i * 3]     = x;
      basePositions[i * 3 + 1] = ys;
      basePositions[i * 3 + 2] = z;

      const t = (y + 1) / 2;
      let c: THREE.Color;
      if (t > 0.65) c = colorCyan.clone().lerp(colorWhite, (t - 0.65) / 0.35);
      else if (t < 0.35) c = colorViolet.clone().lerp(colorWhite, t / 0.35);
      else c = colorWhite.clone();
      colors[i * 3]     = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    ptGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const ptMat = new THREE.PointsMaterial({
      size: isMobile ? 0.024 : 0.019,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const particles = new THREE.Points(ptGeo, ptMat);
    scene.add(particles);

    // ─── Neural connection lines ──────────────────────────────────────────
    // Pre-compute sparse connections between nearby particles (≤ MAX_DIST)
    const MAX_DIST = 0.7;
    const MAX_CONNECTIONS = isMobile ? 300 : 800;
    const linePositions: number[] = [];

    outer: for (let i = 0; i < PARTICLE_COUNT; i += 3) {
      for (let j = i + 1; j < PARTICLE_COUNT; j += 3) {
        const dx = basePositions[i * 3]     - basePositions[j * 3];
        const dy = basePositions[i * 3 + 1] - basePositions[j * 3 + 1];
        const dz = basePositions[i * 3 + 2] - basePositions[j * 3 + 2];
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) < MAX_DIST) {
          linePositions.push(
            basePositions[i * 3], basePositions[i * 3 + 1], basePositions[i * 3 + 2],
            basePositions[j * 3], basePositions[j * 3 + 1], basePositions[j * 3 + 2],
          );
          if (linePositions.length / 6 >= MAX_CONNECTIONS) break outer;
        }
      }
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(linePositions), 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color("#00d4d0"),
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    scene.add(lines);

    // ─── Orbit rings ──────────────────────────────────────────────────────
    const ringDefs = [
      { radius: BASE_RADIUS * 1.08, tube: 0.008, rx: Math.PI / 2,      ry: 0,               color: "#00d4d0", opacity: 0.25 },
      { radius: BASE_RADIUS * 1.14, tube: 0.005, rx: Math.PI / 3.5,    ry: Math.PI / 6,     color: "#a855f7", opacity: 0.15 },
      { radius: BASE_RADIUS * 1.20, tube: 0.004, rx: Math.PI / 5,      ry: -Math.PI / 5,    color: "#00d4d0", opacity: 0.10 },
    ];

    const ringMeshes: THREE.Mesh[] = [];
    for (const def of ringDefs) {
      const geo = new THREE.TorusGeometry(def.radius, def.tube, 6, 120);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(def.color),
        transparent: true,
        opacity: def.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = def.rx;
      ring.rotation.y = def.ry;
      scene.add(ring);
      ringMeshes.push(ring);
    }

    // ─── Mouse tracking ───────────────────────────────────────────────────
    const mouse    = new THREE.Vector2(9999, 9999);
    const raycaster = new THREE.Raycaster();
    const plane    = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const mouseWorld = new THREE.Vector3();

    function onMouseMove(e: MouseEvent) {
      const rect = mount!.getBoundingClientRect();
      mouse.x =  ((e.clientX - rect.left)  / rect.width)  * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    }
    function onMouseLeave() { mouse.set(9999, 9999); }
    mount.addEventListener("mousemove", onMouseMove);
    mount.addEventListener("mouseleave", onMouseLeave);

    // ─── Resize ───────────────────────────────────────────────────────────
    function onResize() {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    }
    window.addEventListener("resize", onResize);

    // ─── Animation loop ───────────────────────────────────────────────────
    let frameId: number;
    const clock = new THREE.Clock();

    function animate() {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Idle rotation
      particles.rotation.y = t * 0.075;
      particles.rotation.x = Math.sin(t * 0.035) * 0.14;
      lines.rotation.copy(particles.rotation);

      // Breathing pulse — scale sphere radius by ±4%
      const pulse = 1 + Math.sin(t * 0.9) * 0.04;

      // Ring rotation
      ringMeshes[0].rotation.z = t * 0.06;
      ringMeshes[1].rotation.z = -t * 0.04;
      ringMeshes[2].rotation.y = t * 0.03;

      // Mouse warp
      raycaster.setFromCamera(mouse, camera);
      raycaster.ray.intersectPlane(plane, mouseWorld);

      const pos = ptGeo.attributes.position as THREE.BufferAttribute;
      const cosY = Math.cos(particles.rotation.y);
      const sinY = Math.sin(particles.rotation.y);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const bx = basePositions[i * 3]     * pulse;
        const by = basePositions[i * 3 + 1] * pulse;
        const bz = basePositions[i * 3 + 2] * pulse;

        // Rotate base position to world space for warp calc
        const rx = bx * cosY + bz * sinY;
        const rz = -bx * sinY + bz * cosY;

        const dx = rx - mouseWorld.x;
        const dy = by - mouseWorld.y;
        const dz = rz - mouseWorld.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        if (dist < WARP_RADIUS) {
          const force = (1 - dist / WARP_RADIUS) * WARP_STRENGTH;
          const inv = 1 / (dist + 0.001);
          pos.setXYZ(i, bx + (dx * inv) * force, by + (dy * inv) * force, bz + (dz * inv) * force);
        } else {
          pos.setXYZ(i, bx, by, bz);
        }
      }
      pos.needsUpdate = true;

      renderer.render(scene, camera);
    }
    animate();

    // ─── Cleanup ──────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(frameId);
      mount.removeEventListener("mousemove", onMouseMove);
      mount.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("resize", onResize);
      ptGeo.dispose();
      ptMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      ringMeshes.forEach((r) => { (r.geometry as THREE.BufferGeometry).dispose(); (r.material as THREE.Material).dispose(); });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div ref={mountRef} className="w-full h-full" aria-hidden style={{ willChange: "transform" }} />
  );
}
