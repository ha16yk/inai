"use client";

import { useEffect, useRef, useCallback } from "react";
import * as THREE from "three";

/** Category slug → display name */
const CATEGORIES = [
  { slug: "crm",              label: "CRM",        color: "#00d4d0" },
  { slug: "ai_agents",        label: "AI",         color: "#a855f7" },
  { slug: "automations",      label: "AUTO",       color: "#34d399" },
  { slug: "computer_vision",  label: "CV",         color: "#60a5fa" },
  { slug: "erp",              label: "ERP",        color: "#fb923c" },
  { slug: "analytics",        label: "DATA",       color: "#f472b6" },
] as const;

interface FloatingIconsProps {
  /** Currently active category slug; null = none highlighted */
  activeCategory?: string | null;
  onCategoryClick?: (slug: string) => void;
}

/**
 * Six floating 3D icons in Three.js — one per solution category.
 * Each is a BoxGeometry wireframe + canvas-texture label.
 * Idle: gentle bob + slow orbit rotation.
 * Hover: icon scales up 1.3× and glows brighter.
 * Click → onCategoryClick callback.
 *
 * Applies: antigravity-design-expert (weightless floating elements),
 *          3d-web-experience (Three.js vanilla for fine-grained control)
 */
export function FloatingIcons({
  activeCategory = null,
  onCategoryClick,
}: FloatingIconsProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const activeCategoryRef = useRef(activeCategory);
  activeCategoryRef.current = activeCategory;

  const onClickRef = useRef(onCategoryClick);
  onClickRef.current = onCategoryClick;

  const cleanupRef = useRef<() => void>();

  const init = useCallback(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // ─── Renderer ─────────────────────────────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    // ─── Scene / Camera ───────────────────────────────────────────────────────
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      50,
      mount.clientWidth / mount.clientHeight,
      0.1,
      100,
    );
    camera.position.z = 8;

    // ─── Build icon meshes ────────────────────────────────────────────────────
    /** Canvas texture with label text */
    function makeTexture(label: string, hex: string): THREE.Texture {
      const size = 128;
      const cv = document.createElement("canvas");
      cv.width = size;
      cv.height = size;
      const c = cv.getContext("2d")!;
      c.clearRect(0, 0, size, size);
      c.strokeStyle = hex;
      c.lineWidth = 3;
      c.strokeRect(10, 10, size - 20, size - 20);
      c.fillStyle = hex;
      c.font = "bold 28px 'JetBrains Mono', monospace";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(label, size / 2, size / 2);
      const tex = new THREE.CanvasTexture(cv);
      return tex;
    }

    const RADIUS = 3.0; // orbit radius
    const meshes: THREE.Mesh[] = [];

    CATEGORIES.forEach(({ label, color }, i) => {
      const angle = (i / CATEGORIES.length) * Math.PI * 2;
      const x = Math.cos(angle) * RADIUS;
      const y = Math.sin(angle) * RADIUS * 0.55; // slight vertical compression
      const z = (Math.random() - 0.5) * 0.8;

      const geo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
      const tex = makeTexture(label, color);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.85,
        color: new THREE.Color(color),
        wireframe: false,
      });
      // Overlay wireframe
      const wireMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color),
        wireframe: true,
        transparent: true,
        opacity: 0.25,
      });

      const mesh = new THREE.Mesh(geo, mat);
      const wire = new THREE.Mesh(geo, wireMat);
      mesh.add(wire);
      mesh.position.set(x, y, z);
      mesh.userData = { slug: CATEGORIES[i].slug, baseX: x, baseY: y, color };
      scene.add(mesh);
      meshes.push(mesh);
    });

    // ─── Raycasting for hover / click ─────────────────────────────────────────
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let hoveredMesh: THREE.Mesh | null = null;

    function updateMouse(e: MouseEvent) {
      const rect = mount!.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    }

    function onClick() {
      if (hoveredMesh && onClickRef.current) {
        onClickRef.current(hoveredMesh.userData.slug as string);
      }
    }

    mount.addEventListener("mousemove", updateMouse);
    mount.addEventListener("click", onClick);

    // ─── Resize ───────────────────────────────────────────────────────────────
    function onResize() {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    }
    window.addEventListener("resize", onResize);

    // ─── Animation loop ────────────────────────────────────────────────────────
    let frameId: number;
    const clock = new THREE.Clock();

    function animate() {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Raycast hover detection
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(meshes, false);
      const newHovered = hits.length > 0 ? (hits[0].object as THREE.Mesh) : null;

      if (newHovered !== hoveredMesh) {
        if (mount) mount.style.cursor = newHovered ? "pointer" : "";
        hoveredMesh = newHovered;
      }

      meshes.forEach((mesh, i) => {
        const bx = mesh.userData.baseX as number;
        const by = mesh.userData.baseY as number;
        const slug = mesh.userData.slug as string;

        const isActive = activeCategoryRef.current === slug;
        const isHovered = mesh === hoveredMesh;

        // Bob up/down
        mesh.position.x = bx + Math.sin(t * 0.6 + i * 1.1) * 0.1;
        mesh.position.y = by + Math.cos(t * 0.5 + i * 0.9) * 0.15;

        // Idle spin
        mesh.rotation.x = t * 0.25 + i * 0.5;
        mesh.rotation.y = t * 0.35 + i * 0.3;

        // Scale
        const targetScale = isActive || isHovered ? 1.35 : 1.0;
        mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.12);

        // Opacity via material
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = isActive || isHovered ? 1.0 : 0.75;
      });

      renderer.render(scene, camera);
    }
    animate();

    cleanupRef.current = () => {
      cancelAnimationFrame(frameId);
      mount.removeEventListener("mousemove", updateMouse);
      mount.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      meshes.forEach((m) => {
        (m.material as THREE.MeshBasicMaterial).dispose();
        m.geometry.dispose();
      });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    init();
    return () => cleanupRef.current?.();
  }, [init]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full"
      aria-hidden
      style={{ willChange: "transform" }}
    />
  );
}
