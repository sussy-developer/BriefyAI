import { useId, useLayoutEffect, useRef } from "react";

import { gsap, prefersReducedMotion, runMotion } from "../../lib/motion";

const OUTER_PETALS = [
  {
    id: "outer-left",
    restRotate: -50,
    budRotate: -10,
    d: "M 0 8 C -46 -32, -74 -116, -34 -184 C -16 -212, -2 -224, 0 -226 C 22 -198, 42 -118, 22 -36 C 14 -8, 6 2, 0 8 Z",
    veinD: "M 0 0 C -14 -58, -16 -126, -6 -192",
    tone: "sage",
  },
  {
    id: "outer-right",
    restRotate: 50,
    budRotate: 10,
    d: "M 0 8 C -22 -36, -42 -118, 0 -226 C 2 -224, 16 -212, 34 -184 C 74 -116, 46 -32, 0 8 Z",
    veinD: "M 0 0 C 14 -58, 16 -126, 6 -192",
    tone: "sage",
  },
] as const;

const MID_PETALS = [
  {
    id: "mid-left",
    restRotate: -29,
    budRotate: -6,
    d: "M 0 6 C -48 -38, -68 -134, -22 -206 C -8 -228, 0 -238, 2 -238 C 28 -196, 44 -114, 18 -30 C 10 -6, 4 2, 0 6 Z",
    veinD: "M 0 0 C -12 -64, -10 -142, -1 -204",
    tone: "peach",
  },
  {
    id: "mid-right",
    restRotate: 29,
    budRotate: 6,
    d: "M 0 6 C -18 -30, -44 -114, -2 -238 C 0 -238, 8 -228, 22 -206 C 68 -134, 48 -38, 0 6 Z",
    veinD: "M 0 0 C 12 -64, 10 -142, 1 -204",
    tone: "sky",
  },
] as const;

const INNER_PETALS = [
  {
    id: "inner-left",
    restRotate: -13,
    budRotate: -3,
    d: "M 0 4 C -40 -42, -52 -136, -10 -208 C -2 -220, 4 -226, 6 -226 C 26 -178, 34 -102, 12 -22 Z",
    veinD: "M 0 0 C -6 -60, -4 -128, 3 -194",
    tone: "iris",
  },
  {
    id: "inner-right",
    restRotate: 13,
    budRotate: 3,
    d: "M 0 4 C -12 -22, -26 -102, -6 -226 C -4 -226, 2 -220, 10 -208 C 52 -136, 40 -42, 0 4 Z",
    veinD: "M 0 0 C 6 -60, 4 -128, -3 -194",
    tone: "peach",
  },
] as const;

const STAMENS = [
  { angle: -34, len: 54, r: 4.2, fill: "#f29d79" },
  { angle: -18, len: 70, r: 4.8, fill: "#c8dbfe" },
  { angle: 0, len: 80, r: 5.4, fill: "#f29d79" },
  { angle: 18, len: 70, r: 4.8, fill: "#c8dbfe" },
  { angle: 34, len: 54, r: 4.2, fill: "#5b43be" },
] as const;

const SPARKLES = [
  { x: 118, y: 122, size: 9, color: "#5b43be" },
  { x: 404, y: 144, size: 10, color: "#4c8bf5" },
  { x: 148, y: 274, size: 7, color: "#f29d79" },
  { x: 376, y: 256, size: 8, color: "#5b43be" },
] as const;

function renderSparklePath(cx: number, cy: number, r: number): string {
  const inner = r * 0.28;
  return `M ${cx} ${cy - r} Q ${cx} ${cy - inner} ${cx + r} ${cy} Q ${cx} ${cy + inner} ${cx} ${cy + r} Q ${cx} ${cy + inner} ${cx - r} ${cy} Q ${cx} ${cy - inner} ${cx} ${cy - r} Z`;
}

/** Multi-layered halftone botanical flower that unfolds smoothly on initial load or replay. */
export function BloomingArtwork({ replayKey = 0 }: { replayKey?: number }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const uid = useId().replace(/:/g, "");

  const ids = {
    haloGrad: `${uid}-halo`,
    sageGrad: `${uid}-sage-grad`,
    peachGrad: `${uid}-peach-grad`,
    skyGrad: `${uid}-sky-grad`,
    irisGrad: `${uid}-iris-grad`,
    sageDots: `${uid}-sage-dots`,
    peachDots: `${uid}-peach-dots`,
    skyDots: `${uid}-sky-dots`,
    irisDots: `${uid}-iris-dots`,
    mistDots: `${uid}-mist-dots`,
  };

  useLayoutEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || prefersReducedMotion()) {
      return;
    }

    return runMotion(svgEl as unknown as HTMLElement, () => {
      const stemPaths = svgEl.querySelectorAll<SVGGeometryElement>("[data-bloom-stem]");
      stemPaths.forEach((path) => {
        const len = path.getTotalLength();
        gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
      });

      const veinPaths = svgEl.querySelectorAll<SVGGeometryElement>("[data-bloom-vein]");
      veinPaths.forEach((path) => {
        const len = path.getTotalLength();
        gsap.set(path, { strokeDasharray: len, strokeDashoffset: len, opacity: 0.7 });
      });

      const halo = svgEl.querySelector("[data-bloom-halo]");
      const leaves = svgEl.querySelectorAll<SVGGElement>("[data-bloom-leaf]");
      const outerPetals = svgEl.querySelectorAll<SVGGElement>("[data-bloom-outer]");
      const midPetals = svgEl.querySelectorAll<SVGGElement>("[data-bloom-mid]");
      const innerPetals = svgEl.querySelectorAll<SVGGElement>("[data-bloom-inner]");
      const crownPetal = svgEl.querySelector<SVGGElement>("[data-bloom-crown]");
      const stamens = svgEl.querySelectorAll<SVGGElement>("[data-bloom-stamen]");
      const calyx = svgEl.querySelector<SVGGElement>("[data-bloom-calyx]");
      const sparkles = svgEl.querySelectorAll<SVGPathElement>("[data-bloom-sparkle]");

      const tl = gsap.timeline({ defaults: { overwrite: "auto" } });

      // 1. Soft atmospheric backdrop halo fades in gently
      if (halo) {
        tl.fromTo(
          halo,
          { scale: 0.55, opacity: 0, transformOrigin: "260px 270px" },
          { scale: 1, opacity: 1, duration: 1.8, ease: "power2.out" },
          0,
        );
      }

      // 2. Botanical stem grows upward gracefully
      if (stemPaths.length > 0) {
        tl.to(
          stemPaths,
          { strokeDashoffset: 0, duration: 1.05, ease: "power2.inOut" },
          0.05,
        );
      }

      // 3. Basal sage leaves unfurl outward from base node
      leaves.forEach((leaf, idx) => {
        const targetRot = Number(leaf.dataset.restRotate ?? 0);
        const startRot = idx === 0 ? -12 : 12;
        tl.fromTo(
          leaf,
          {
            rotation: startRot,
            scaleX: 0.25,
            scaleY: 0.15,
            opacity: 0,
            svgOrigin: "260 326",
          },
          {
            rotation: targetRot,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            duration: 1.25,
            ease: "power3.out",
          },
          0.35 + idx * 0.12,
        );
      });

      // 4. Outer sculpted sepals slowly open from a closed bud
      outerPetals.forEach((petal, idx) => {
        const rest = Number(petal.dataset.restRotate ?? 0);
        const bud = Number(petal.dataset.budRotate ?? 0);
        tl.fromTo(
          petal,
          {
            rotation: bud,
            scaleX: 0.42,
            scaleY: 0.32,
            opacity: 0,
            svgOrigin: "260 322",
          },
          {
            rotation: rest,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            duration: 1.65,
            ease: "power3.out",
          },
          0.45 + idx * 0.12,
        );
      });

      // 5. Middle lotus petals bloom smoothly outward
      midPetals.forEach((petal, idx) => {
        const rest = Number(petal.dataset.restRotate ?? 0);
        const bud = Number(petal.dataset.budRotate ?? 0);
        tl.fromTo(
          petal,
          {
            rotation: bud,
            scaleX: 0.52,
            scaleY: 0.36,
            opacity: 0,
            svgOrigin: "260 322",
          },
          {
            rotation: rest,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            duration: 1.75,
            ease: "power3.out",
          },
          0.68 + idx * 0.12,
        );
      });

      // 6. Inner cupped petals open cleanly
      innerPetals.forEach((petal, idx) => {
        const rest = Number(petal.dataset.restRotate ?? 0);
        const bud = Number(petal.dataset.budRotate ?? 0);
        tl.fromTo(
          petal,
          {
            rotation: bud,
            scaleX: 0.58,
            scaleY: 0.42,
            opacity: 0,
            svgOrigin: "260 322",
          },
          {
            rotation: rest,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            duration: 1.65,
            ease: "expo.out",
          },
          0.9 + idx * 0.1,
        );
      });

      // 7. Central studio iris crown opens like a crest
      if (crownPetal) {
        tl.fromTo(
          crownPetal,
          { scaleX: 0.55, scaleY: 0.38, opacity: 0, svgOrigin: "260 322" },
          { scaleX: 1, scaleY: 1, opacity: 1, duration: 1.6, ease: "expo.out" },
          1.05,
        );
      }

      // 8. Fine ink midrib veins trace upward inside the opened petals
      if (veinPaths.length > 0) {
        tl.to(
          veinPaths,
          {
            strokeDashoffset: 0,
            duration: 1.2,
            stagger: 0.06,
            ease: "power2.out",
          },
          1.25,
        );
      }

      // 9. Calyx crest & fanned golden/iris stamens emerge gently
      if (calyx) {
        tl.fromTo(
          calyx,
          { scale: 0.2, opacity: 0, svgOrigin: "260 322" },
          { scale: 1, opacity: 1, duration: 0.9, ease: "back.out(1.5)" },
          1.3,
        );
      }

      if (stamens.length > 0) {
        tl.fromTo(
          stamens,
          { scaleY: 0.1, opacity: 0, svgOrigin: "260 318" },
          {
            scaleY: 1,
            opacity: 1,
            duration: 1.0,
            stagger: 0.07,
            ease: "back.out(1.4)",
          },
          1.45,
        );
      }

      // 10. Crisp geometric sparkles appear at full bloom (one-shot)
      if (sparkles.length > 0) {
        tl.fromTo(
          sparkles,
          { scale: 0, opacity: 0, transformOrigin: "center center" },
          {
            scale: 1,
            opacity: 0.9,
            duration: 0.7,
            stagger: 0.1,
            ease: "back.out(1.8)",
          },
          1.85,
        );
      }
    });
  }, [replayKey]);

  const fillByTone = (tone: "sage" | "peach" | "sky" | "iris") => {
    switch (tone) {
      case "sage":
        return { wash: `url(#${ids.sageGrad})`, dots: `url(#${ids.sageDots})` };
      case "peach":
        return { wash: `url(#${ids.peachGrad})`, dots: `url(#${ids.peachDots})` };
      case "sky":
        return { wash: `url(#${ids.skyGrad})`, dots: `url(#${ids.skyDots})` };
      case "iris":
        return { wash: `url(#${ids.irisGrad})`, dots: `url(#${ids.irisDots})` };
    }
  };

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      viewBox="0 0 520 500"
      className="pointer-events-none absolute -top-2 right-0 h-[400px] w-[420px] select-none sm:-top-4 sm:h-[465px] sm:w-[490px] lg:-right-4"
    >
      <defs>
        <radialGradient id={ids.haloGrad} cx="50%" cy="48%" r="50%">
          <stop offset="0%" stopColor="#c8dbfe" stopOpacity="0.48" />
          <stop offset="48%" stopColor="#f29d79" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#f5f7fb" stopOpacity="0" />
        </radialGradient>

        {/* Soft luminous petal washes underneath screenprint halftone dots */}
        <linearGradient id={ids.sageGrad} x1="0%" y1="100%" x2="80%" y2="0%">
          <stop offset="0%" stopColor="#cce8d9" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#eefaf3" stopOpacity="0.65" />
        </linearGradient>

        <linearGradient id={ids.peachGrad} x1="20%" y1="100%" x2="70%" y2="0%">
          <stop offset="0%" stopColor="#ff9bb3" stopOpacity="0.72" />
          <stop offset="55%" stopColor="#ffcdb8" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#fff4ee" stopOpacity="0.55" />
        </linearGradient>

        <linearGradient id={ids.skyGrad} x1="10%" y1="100%" x2="90%" y2="0%">
          <stop offset="0%" stopColor="#c8dbfe" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#eef4ff" stopOpacity="0.6" />
        </linearGradient>

        <linearGradient id={ids.irisGrad} x1="50%" y1="100%" x2="50%" y2="0%">
          <stop offset="0%" stopColor="#5b43be" stopOpacity="0.48" />
          <stop offset="55%" stopColor="#dcd3ff" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#f6f3ff" stopOpacity="0.75" />
        </linearGradient>

        {/* Halftone dot screenprint patterns */}
        <pattern
          id={ids.sageDots}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(15)"
        >
          <circle cx="3" cy="3" r="1.55" fill="#2d7a5e" fillOpacity="0.42" />
        </pattern>

        <pattern
          id={ids.peachDots}
          width="7.5"
          height="7.5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-18)"
        >
          <circle cx="3" cy="3" r="1.65" fill="#d94e6f" fillOpacity="0.48" />
        </pattern>

        <pattern
          id={ids.skyDots}
          width="7.5"
          height="7.5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(20)"
        >
          <circle cx="3" cy="3" r="1.6" fill="#3a74de" fillOpacity="0.46" />
        </pattern>

        <pattern
          id={ids.irisDots}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-12)"
        >
          <circle cx="3" cy="3" r="1.55" fill="#5b43be" fillOpacity="0.54" />
        </pattern>

        <pattern
          id={ids.mistDots}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1.05" fill="#ffffff" fillOpacity="0.58" />
        </pattern>
      </defs>

      {/* Soft Aura Halo */}
      <circle
        data-bloom-halo
        cx="260"
        cy="245"
        r="210"
        fill={`url(#${ids.haloGrad})`}
      />

      {/* Flower Root Anchor */}
      <g transform="translate(260 322)">
        {/* Botanical Stem */}
        <path
          data-bloom-stem
          d="M 0 132 C -6 88, 6 46, 0 0"
          fill="none"
          stroke="#141418"
          strokeWidth="2.6"
          strokeLinecap="round"
        />

        {/* Basal Sculpted Sage Leaves */}
        <g data-bloom-leaf data-rest-rotate="-56" transform="rotate(-56)">
          <path
            d="M 0 4 C -28 -26, -34 -94, -4 -146 C 24 -94, 24 -30, 0 4 Z"
            fill={`url(#${ids.sageGrad})`}
            stroke="#141418"
            strokeOpacity="0.24"
            strokeWidth="1.4"
          />
          <path
            d="M 0 4 C -28 -26, -34 -94, -4 -146 C 24 -94, 24 -30, 0 4 Z"
            fill={`url(#${ids.sageDots})`}
          />
          <path
            data-bloom-vein
            d="M 0 0 C -4 -44, -6 -88, -3 -128"
            fill="none"
            stroke="#141418"
            strokeOpacity="0.35"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>

        <g data-bloom-leaf data-rest-rotate="56" transform="rotate(56)">
          <path
            d="M 0 4 C -24 -30, -24 -94, 4 -146 C 34 -94, 28 -26, 0 4 Z"
            fill={`url(#${ids.sageGrad})`}
            stroke="#141418"
            strokeOpacity="0.24"
            strokeWidth="1.4"
          />
          <path
            d="M 0 4 C -24 -30, -24 -94, 4 -146 C 34 -94, 28 -26, 0 4 Z"
            fill={`url(#${ids.sageDots})`}
          />
          <path
            data-bloom-vein
            d="M 0 0 C 4 -44, 6 -88, 3 -128"
            fill="none"
            stroke="#141418"
            strokeOpacity="0.35"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>

        {/* Layer 1: Outer Fanning Sepals */}
        {OUTER_PETALS.map((petal) => {
          const fills = fillByTone(petal.tone);
          return (
            <g
              key={petal.id}
              data-bloom-outer
              data-rest-rotate={petal.restRotate}
              data-bud-rotate={petal.budRotate}
              transform={`rotate(${petal.restRotate})`}
            >
              <path
                d={petal.d}
                fill={fills.wash}
                stroke="#141418"
                strokeOpacity="0.2"
                strokeWidth="1.5"
              />
              <path d={petal.d} fill={fills.dots} />
              <path d={petal.d} fill={`url(#${ids.mistDots})`} />
              <path
                data-bloom-vein
                d={petal.veinD}
                fill="none"
                stroke="#141418"
                strokeOpacity="0.25"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {/* Layer 2: Mid Lotus Petals */}
        {MID_PETALS.map((petal) => {
          const fills = fillByTone(petal.tone);
          return (
            <g
              key={petal.id}
              data-bloom-mid
              data-rest-rotate={petal.restRotate}
              data-bud-rotate={petal.budRotate}
              transform={`rotate(${petal.restRotate})`}
            >
              <path
                d={petal.d}
                fill={fills.wash}
                stroke="#141418"
                strokeOpacity="0.22"
                strokeWidth="1.5"
              />
              <path d={petal.d} fill={fills.dots} />
              <path d={petal.d} fill={`url(#${ids.mistDots})`} />
              <path
                data-bloom-vein
                d={petal.veinD}
                fill="none"
                stroke="#141418"
                strokeOpacity="0.28"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {/* Layer 3: Inner Cupped Petals */}
        {INNER_PETALS.map((petal) => {
          const fills = fillByTone(petal.tone);
          return (
            <g
              key={petal.id}
              data-bloom-inner
              data-rest-rotate={petal.restRotate}
              data-bud-rotate={petal.budRotate}
              transform={`rotate(${petal.restRotate})`}
            >
              <path
                d={petal.d}
                fill={fills.wash}
                stroke="#141418"
                strokeOpacity="0.24"
                strokeWidth="1.5"
              />
              <path d={petal.d} fill={fills.dots} />
              <path
                data-bloom-vein
                d={petal.veinD}
                fill="none"
                stroke="#141418"
                strokeOpacity="0.26"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {/* Layer 4: Central Crown Petal */}
        <g data-bloom-crown>
          <path
            d="M 0 2 C -46 -44, -56 -146, -12 -228 C -4 -244, 0 -252, 0 -252 C 0 -252, 4 -244, 12 -228 C 56 -146, 46 -44, 0 2 Z"
            fill={`url(#${ids.irisGrad})`}
            stroke="#141418"
            strokeOpacity="0.28"
            strokeWidth="1.6"
          />
          <path
            d="M 0 2 C -46 -44, -56 -146, -12 -228 C -4 -244, 0 -252, 0 -252 C 0 -252, 4 -244, 12 -228 C 56 -146, 46 -44, 0 2 Z"
            fill={`url(#${ids.irisDots})`}
          />
          <path
            d="M 0 2 C -46 -44, -56 -146, -12 -228 C -4 -244, 0 -252, 0 -252 C 0 -252, 4 -244, 12 -228 C 56 -146, 46 -44, 0 2 Z"
            fill={`url(#${ids.mistDots})`}
          />
          <path
            data-bloom-vein
            d="M 0 0 L 0 -216"
            fill="none"
            stroke="#141418"
            strokeOpacity="0.32"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>

        {/* Stamen Filaments & Anther Jewel Tips */}
        {STAMENS.map((stamen, idx) => (
          <g
            key={idx}
            data-bloom-stamen
            transform={`rotate(${stamen.angle})`}
          >
            <line
              x1="0"
              y1="-6"
              x2="0"
              y2={-stamen.len}
              stroke="#141418"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <circle
              cx="0"
              cy={-stamen.len}
              r={stamen.r}
              fill={stamen.fill}
              stroke="#141418"
              strokeWidth="1.5"
            />
          </g>
        ))}

        {/* Calyx Receptacle Cup */}
        <g data-bloom-calyx>
          <path
            d="M -22 4 C -14 14, 14 14, 22 4 C 12 -4, -12 -4, -22 4 Z"
            fill="#c8dbfe"
            stroke="#141418"
            strokeWidth="1.8"
          />
          <circle cx="0" cy="3" r="4.5" fill="#5b43be" stroke="#141418" strokeWidth="1.5" />
        </g>
      </g>

      {/* Crisp Risograph Sparkle Accents */}
      {SPARKLES.map((spark, idx) => (
        <path
          key={idx}
          data-bloom-sparkle
          d={renderSparklePath(spark.x, spark.y, spark.size)}
          fill={spark.color}
          stroke="#141418"
          strokeWidth="1"
        />
      ))}
    </svg>
  );
}
