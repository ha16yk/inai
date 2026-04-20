"use client";

import dynamic from "next/dynamic";

/**
 * Client-only wrapper for AmbientParticles.
 * Disabling SSR because it uses browser-only APIs like window and canvas.
 */
export const ClientAmbientParticles = dynamic(
  () => import("./AmbientParticles").then((m) => m.AmbientParticles),
  { ssr: false }
);

/**
 * Client-only wrapper for FloatingOrb.
 * Disabling SSR because it uses Three.js and browser-only APIs.
 */
export const ClientFloatingOrb = dynamic(
  () => import("./FloatingOrb").then((m) => m.FloatingOrb),
  { ssr: false }
);
