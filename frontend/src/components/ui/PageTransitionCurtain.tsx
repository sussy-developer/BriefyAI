import { ShieldCheck } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";

import { gsap, prefersReducedMotion } from "../../lib/motion";

export interface PageTransitionPayload {
  id: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  accent?: "iris" | "sky";
  onMidpoint: () => void;
}

interface PageTransitionCurtainProps {
  request: PageTransitionPayload | null;
  onComplete: () => void;
}

const LOADER_DOT_COUNT = 12;

/** Stacked hard-bordered curtain wipe with halftone dots and dot-matrix dispatch stamp. */
export function PageTransitionCurtain({
  request,
  onComplete,
}: PageTransitionCurtainProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const dotPatternId = useId().replace(/:/g, "");

  useLayoutEffect(() => {
    if (!request) {
      return;
    }

    if (prefersReducedMotion()) {
      request.onMidpoint();
      window.scrollTo({ top: 0, behavior: "auto" });
      onCompleteRef.current();
      return;
    }

    const scope = containerRef.current;
    if (!scope) {
      request.onMidpoint();
      window.scrollTo({ top: 0, behavior: "auto" });
      onCompleteRef.current();
      return;
    }

    let midpointFired = false;
    const fireMidpoint = () => {
      if (midpointFired) {
        return;
      }
      midpointFired = true;
      window.scrollTo({ top: 0, behavior: "instant" });
      request.onMidpoint();
    };

    const ctx = gsap.context(() => {
      const layers = scope.querySelectorAll<HTMLElement>("[data-pt-layer]");
      const stamp = scope.querySelector<HTMLElement>("[data-pt-stamp]");
      const dots = scope.querySelectorAll<HTMLElement>("[data-pt-dot]");
      const cornerTicks = scope.querySelectorAll<HTMLElement>("[data-pt-tick]");

      gsap.set(layers, { yPercent: 102 });
      if (stamp) {
        gsap.set(stamp, { y: 34, scale: 0.9, opacity: 0 });
      }
      if (dots.length > 0) {
        gsap.set(dots, { scale: 0.25, opacity: 0.2 });
      }
      if (cornerTicks.length > 0) {
        gsap.set(cornerTicks, { opacity: 0, scale: 0.8 });
      }

      const tl = gsap.timeline({
        onComplete: () => {
          fireMidpoint();
          onCompleteRef.current();
        },
      });

      // 1. Triple offset planes sweep up in tight stagger (mirrors card shadow DNA)
      tl.to(
        layers,
        {
          yPercent: 0,
          duration: 0.42,
          stagger: 0.055,
          ease: "power4.inOut",
        },
        0,
      );

      // 2. Crisp drafting corner ticks snap in once curtain settles
      if (cornerTicks.length > 0) {
        tl.to(
          cornerTicks,
          {
            opacity: 1,
            scale: 1,
            duration: 0.22,
            stagger: 0.03,
            ease: "power3.out",
          },
          0.32,
        );
      }

      // 3. Hard-bordered studio dispatch stamp pops into center
      if (stamp) {
        tl.to(
          stamp,
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.32,
            ease: "back.out(1.4)",
          },
          0.26,
        );
      }

      // 4. Dot-matrix telemetry strip sweeps across smoothly
      if (dots.length > 0) {
        tl.to(
          dots,
          {
            scale: 1,
            opacity: 1,
            duration: 0.22,
            stagger: 0.02,
            ease: "back.out(1.9)",
          },
          0.34,
        );
      }

      // 5. Swap route cleanly while viewport is completely covered
      tl.add(fireMidpoint, 0.52);

      // 6. Stamp retracts upward cleanly
      if (stamp) {
        tl.to(
          stamp,
          {
            y: -26,
            scale: 0.94,
            opacity: 0,
            duration: 0.22,
            ease: "power3.in",
          },
          0.74,
        );
      }

      if (cornerTicks.length > 0) {
        tl.to(
          cornerTicks,
          {
            opacity: 0,
            duration: 0.14,
            ease: "power2.in",
          },
          0.74,
        );
      }

      // 7. Curtain planes peel away upward in reverse order revealing the new page
      const reverseLayers = Array.from(layers).reverse();
      tl.to(
        reverseLayers,
        {
          yPercent: -102,
          duration: 0.44,
          stagger: 0.055,
          ease: "power4.inOut",
        },
        0.78,
      );
    }, scope);

    return () => {
      ctx.revert();
    };
  }, [request]);

  if (!request) {
    return null;
  }

  const isSky = request.accent === "sky";
  const topPlaneClass = isSky ? "bg-[#c8dbfe]" : "bg-[#5b43be]";
  const dotColor = isSky ? "#141418" : "#ffffff";
  const dotOpacity = isSky ? "0.14" : "0.16";
  const cornerTextClass = isSky ? "text-[#141418]/70" : "text-white/75";
  const cornerBorderClass = isSky ? "border-[#141418]/50" : "border-white/50";

  return (
    <div
      ref={containerRef}
      role="status"
      aria-live="polite"
      aria-label={`${request.title} loading`}
      className="fixed inset-0 z-[120] overflow-hidden"
    >
      {/* Layer 1: Ink Base Sheet */}
      <div
        data-pt-layer
        className="absolute inset-0 border-t-[3px] border-[#141418] bg-[#141418]"
      />

      {/* Layer 2: Cobalt Offset Sheet */}
      <div
        data-pt-layer
        className="absolute inset-0 border-t-[3px] border-[#141418] bg-[#4c8bf5]"
      />

      {/* Layer 3: Primary Studio Curtain Sheet with Halftone Pattern */}
      <div
        data-pt-layer
        className={`absolute inset-0 flex items-center justify-center border-t-[3px] border-[#141418] ${topPlaneClass}`}
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            <pattern
              id={dotPatternId}
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="4" cy="4" r="1.8" fill={dotColor} fillOpacity={dotOpacity} />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${dotPatternId})`} />
        </svg>

        {/* Architectural Drafting Corner Brackets */}
        <span
          data-pt-tick
          aria-hidden="true"
          className={`pointer-events-none absolute top-6 left-6 h-6 w-6 border-t-2 border-l-2 ${cornerBorderClass}`}
        />
        <span
          data-pt-tick
          aria-hidden="true"
          className={`pointer-events-none absolute top-6 right-6 h-6 w-6 border-t-2 border-r-2 ${cornerBorderClass}`}
        />
        <span
          data-pt-tick
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-6 left-6 font-mono text-[11px] font-bold tracking-[0.16em] uppercase ${cornerTextClass}`}
        >
          BRIEFREADY // LOCAL ENGINE
        </span>
        <span
          data-pt-tick
          aria-hidden="true"
          className={`pointer-events-none absolute right-6 bottom-6 h-6 w-6 border-r-2 border-b-2 ${cornerBorderClass}`}
        />

        {/* Hard-Bordered Studio Dispatch Stamp */}
        <div
          data-pt-stamp
          className="relative z-10 mx-4 w-full max-w-md rounded-2xl border-[3px] border-[#141418] bg-white p-6 text-center shadow-[8px_8px_0_#141418] sm:p-7"
        >
          <div className="mb-3 flex items-center justify-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#141418] bg-[#c8dbfe] text-[#141418] shadow-[2px_2px_0_#141418]">
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="font-mono text-[11.5px] font-bold tracking-[0.16em] text-[#5b43be] uppercase">
              {request.eyebrow}
            </span>
          </div>

          <div className="font-dots text-3xl leading-none font-bold tracking-[0.02em] text-[#141418] sm:text-4xl">
            {request.title}
          </div>

          <p className="mt-2.5 font-mono text-[12px] font-medium text-[#434956]">
            {request.subtitle}
          </p>

          <div
            aria-hidden="true"
            className="mx-auto mt-5 flex w-fit items-center justify-center gap-2 rounded-full border-2 border-[#141418] bg-[#c8dbfe] px-3.5 py-2 shadow-[3px_3px_0_#5b43be]"
          >
            {Array.from({ length: LOADER_DOT_COUNT }, (_, idx) => (
              <span
                key={idx}
                data-pt-dot
                className="h-2.5 w-2.5 rounded-full bg-[#141418]"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
