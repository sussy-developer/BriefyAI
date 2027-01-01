import gsap from "gsap";
import { Flip } from "gsap/Flip";

gsap.registerPlugin(Flip);

export const MOTION_EASE = {
  butter: "power4.out",
  expo: "expo.out",
  smooth: "power3.out",
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Runs a GSAP animation callback only when reduced-motion is not requested. */
export function runMotion(
  scope: HTMLElement | null,
  setup: (context: gsap.Context) => void,
): () => void {
  if (!scope || prefersReducedMotion()) {
    return () => {};
  }
  const ctx = gsap.context((self) => {
    setup(self);
  }, scope);
  return () => ctx.revert();
}

export { Flip, gsap };
