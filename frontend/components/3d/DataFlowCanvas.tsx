"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Ambient data-flow canvas: nodes connected by lines with animated
 * particles travelling along edges. Camera slowly orbits.
 *
 * Used inside DataFlowSection as a full-bleed background.
 * Applies: 3d-web-experience, antigravity-design-expert
 */
export function DataFlowCanvas() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isMobile = window.innerWidth < 768;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, mount.clientWidth / mount.clientHeight, 0.1, 100);
    camera.position.set(0, 0, 7);

    // ─── Nodes ────────────────────────────────────────────────────────────
    const NODE_COUNT = isMobile ? 8 : 14;
    const nodePositions: THREE.Vector3[] = [];
    const nodeMeshes: THREE.Mesh[] = [];

    const nodeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#00d4d0"),
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const spread = isMobile ? 3.5 : 5;
    for (let i = 0; i < NODE_COUNT; i++) {
      const pos = new THREE.Vector3(
        (Math.random() - 0.5) * spread * 2,
        (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * 2,
      );
      nodePositions.push(pos);

      const geo = new THREE.SphereGeometry(0.06, 8, 8);
      const mesh = new THREE.Mesh(geo, nodeMat.clone());
      mesh.position.copy(pos);
      scene.add(mesh);
      nodeMeshes.push(mesh);
    }

    // ─── Edges ────────────────────────────────────────────────────────────
    // Connect each node to its 2-3 nearest neighbours
    interface Edge { from: number; to: number; }
    const edges: Edge[] = [];
    const MAX_EDGE_DIST = isMobile ? 4 : 4.5;

    for (let i = 0; i < NODE_COUNT; i++) {
      const dists = nodePositions
        .map((p, j) => ({ j, d: j !== i ? nodePositions[i].distanceTo(p) : Infinity }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 3);

      for (const { j, d } of dists) {
        if (d < MAX_EDGE_DIST && !edges.find((e) => (e.from === j && e.to === i))) {
          edges.push({ from: i, to: j });
        }
      }
    }

    const edgePoints: number[] = [];
    for (const { from, to } of edges) {
      const a = nodePositions[from];
      const b = nodePositions[to];
      edgePoints.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(edgePoints), 3));
    const edgeMat = new THREE.LineBasicMaterial({
      color: new THREE.Color("#00d4d0"),
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    scene.add(new THREE.LineSegments(edgeGeo, edgeMat));

    // ─── Travelling particles ──────────────────────────────────────────────
    const TRAVELLERS = isMobile ? 20 : 40;
    interface Traveller { edgeIdx: number; t: number; speed: number; mesh: THREE.Mesh }
    const travellers: Traveller[] = [];
    const travelGeo = new THREE.SphereGeometry(0.045, 6, 6);
    const travelMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#ffffff"),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (let i = 0; i < TRAVELLERS; i++) {
      const mesh = new THREE.Mesh(travelGeo, travelMat.clone());
      scene.add(mesh);
      travellers.push({
        edgeIdx: Math.floor(Math.random() * edges.length),
        t: Math.random(),
        speed: 0.18 + Math.random() * 0.28,
        mesh,
      });
    }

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
    const _a = new THREE.Vector3();
    const _b = new THREE.Vector3();

    function animate() {
      frameId = requestAnimationFrame(animate);
      const dt = clock.getDelta();
      const elapsed = clock.getElapsedTime();

      // Slow camera orbit
      camera.position.x = Math.sin(elapsed * 0.07) * 0.6;
      camera.position.y = Math.cos(elapsed * 0.05) * 0.3;
      camera.lookAt(0, 0, 0);

      // Node pulse
      nodeMeshes.forEach((n, i) => {
        const s = 1 + Math.sin(elapsed * 1.2 + i * 0.9) * 0.35;
        n.scale.setScalar(s);
      });

      // Move travellers
      for (const tr of travellers) {
        tr.t += tr.speed * dt;
        if (tr.t >= 1) {
          tr.t = 0;
          // Pick a new edge that starts from current destination
          const curEdge = edges[tr.edgeIdx];
          const candidates = edges
            .map((e, idx) => ({ e, idx }))
            .filter(({ e }) => e.from === curEdge.to || e.to === curEdge.to);
          if (candidates.length > 0) {
            tr.edgeIdx = candidates[Math.floor(Math.random() * candidates.length)].idx;
          } else {
            tr.edgeIdx = Math.floor(Math.random() * edges.length);
          }
        }
        const edge = edges[tr.edgeIdx];
        _a.copy(nodePositions[edge.from]);
        _b.copy(nodePositions[edge.to]);
        tr.mesh.position.lerpVectors(_a, _b, tr.t);
        (tr.mesh.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(tr.t * Math.PI) * 0.5;
      }

      renderer.render(scene, camera);
    }
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full" aria-hidden style={{ willChange: "transform" }} />;
}
