import { useEffect, useRef } from "react";

import { MOTION_EASE, gsap, prefersReducedMotion } from "../../lib/motion";

interface HealthRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

/** Radial SVG ring showing scope health (100 - Decision Debt) with GSAP interpolation. */
export function HealthRing({
  score,
  size = 56,
  strokeWidth = 5.5,
  label,
}: HealthRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (clamped / 100) * circumference;

  const progressCircleRef = useRef<SVGCircleElement | null>(null);
  const numberRef = useRef<HTMLSpanElement | null>(null);
  const prevScoreRef = useRef<number>(0);

  const strokeColor =
    clamped >= 80
      ? "#059669"
      : clamped >= 50
        ? "#D97706"
        : "#E11D48";

  const trackColor =
    clamped >= 80
      ? "rgba(5, 150, 105, 0.14)"
      : clamped >= 50
        ? "rgba(217, 119, 6, 0.15)"
        : "rgba(225, 29, 72, 0.14)";

  useEffect(() => {
    const circleEl = progressCircleRef.current;
    const textEl = numberRef.current;
    if (!circleEl || !textEl) {
      return;
    }

    if (prefersReducedMotion()) {
      circleEl.style.strokeDashoffset = String(targetOffset);
      textEl.textContent = `${clamped}%`;
      prevScoreRef.current = clamped;
      return;
    }

    const startScore = prevScoreRef.current;
    const startOffset = circumference - (startScore / 100) * circumference;
    const counter = { value: startScore };

    const tween = gsap.fromTo(
      circleEl,
      { strokeDashoffset: startOffset },
      {
        strokeDashoffset: targetOffset,
        duration: 0.75,
        ease: MOTION_EASE.butter,
        overwrite: "auto",
      },
    );

    const numTween = gsap.to(counter, {
      value: clamped,
      duration: 0.7,
      ease: MOTION_EASE.butter,
      overwrite: "auto",
      onUpdate: () => {
        textEl.textContent = `${Math.round(counter.value)}%`;
      },
      onComplete: () => {
        prevScoreRef.current = clamped;
      },
    });

    return () => {
      tween.kill();
      numTween.kill();
      prevScoreRef.current = clamped;
    };
  }, [clamped, circumference, targetOffset]);

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `Scope health ${clamped} out of 100`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          ref={progressCircleRef}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={targetOffset}
          style={{ transition: "stroke 240ms ease" }}
        />
      </svg>
      <span
        ref={numberRef}
        className={`tabular-nums absolute font-semibold text-[#141418] ${
          size >= 64 ? "text-base" : size >= 48 ? "text-xs" : "text-[11px]"
        }`}
      >
        {clamped}%
      </span>
    </div>
  );
}
