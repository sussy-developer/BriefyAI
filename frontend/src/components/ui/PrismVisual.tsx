import { useEffect, useRef } from "react";

import { MOTION_EASE, gsap, runMotion } from "../../lib/motion";

/** Translucent layered lens motif with crisp single-pass entrance (zero idle float). */
export function PrismVisual() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return runMotion(containerRef.current, () => {
      const tl = gsap.timeline();
      tl.fromTo(
        "[data-prism-lens]",
        { scale: 0.9, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.62,
          stagger: 0.08,
          ease: MOTION_EASE.expo,
          transformOrigin: "center center",
          clearProps: "transform,opacity",
        },
      ).fromTo(
        "[data-prism-pill]",
        { clipPath: "inset(0 100% 0 0)", opacity: 0 },
        {
          clipPath: "inset(0 0% 0 0)",
          opacity: 1,
          duration: 0.45,
          ease: MOTION_EASE.expo,
          clearProps: "clipPath,opacity",
        },
        "-=0.35",
      );
    });
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none relative hidden h-full w-64 shrink-0 select-none overflow-hidden lg:block"
    >
      <svg
        viewBox="0 0 260 190"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
      >
        <defs>
          <linearGradient
            id="lensPeach"
            x1="20"
            y1="20"
            x2="180"
            y2="140"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FBBF9A" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#F472B6" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient
            id="lensIris"
            x1="70"
            y1="30"
            x2="210"
            y2="170"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient
            id="lensSky"
            x1="120"
            y1="15"
            x2="245"
            y2="165"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.48" />
          </linearGradient>
        </defs>

        <g data-prism-lens="1">
          <ellipse
            cx="116"
            cy="68"
            rx="74"
            ry="40"
            transform="rotate(-18 116 68)"
            fill="url(#lensPeach)"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.5"
          />
        </g>

        <g data-prism-lens="2">
          <ellipse
            cx="146"
            cy="112"
            rx="58"
            ry="52"
            transform="rotate(14 146 112)"
            fill="url(#lensIris)"
            stroke="rgba(255,255,255,0.88)"
            strokeWidth="1.5"
          />
        </g>

        <g data-prism-lens="3">
          <ellipse
            cx="198"
            cy="94"
            rx="44"
            ry="68"
            transform="rotate(10 198 94)"
            fill="url(#lensSky)"
            stroke="rgba(255,255,255,0.95)"
            strokeWidth="2"
          />
          <ellipse
            cx="198"
            cy="94"
            rx="36"
            ry="58"
            transform="rotate(10 198 94)"
            stroke="rgba(20, 20, 24, 0.06)"
            strokeWidth="1"
          />
        </g>
      </svg>

      <div
        data-prism-pill
        className="studio-chip absolute right-6 bottom-5 bg-white px-3 py-1 text-[#141418]"
      >
        Quote-or-Block verified
      </div>
    </div>
  );
}
