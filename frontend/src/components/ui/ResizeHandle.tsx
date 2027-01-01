import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

import { MOTION_EASE, gsap, prefersReducedMotion } from "../../lib/motion";

interface ResizeHandleProps {
  orientation?: "vertical" | "horizontal";
  ariaLabel: string;
  valueNow: number;
  valueMin: number;
  valueMax: number;
  onDragStart?: () => void;
  onDragDelta: (deltaPx: number) => void;
  onDragEnd?: () => void;
  onKeyStep: (stepDirection: -1 | 1, large: boolean) => void;
  onReset: () => void;
  className?: string;
}

/** Accessible, pointer-and-keyboard draggable panel splitter with GSAP thickness swell on hold. */
export function ResizeHandle({
  orientation = "vertical",
  ariaLabel,
  valueNow,
  valueMin,
  valueMax,
  onDragStart,
  onDragDelta,
  onDragEnd,
  onKeyStep,
  onReset,
  className = "",
}: ResizeHandleProps) {
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const lastPosRef = useRef<number>(0);
  const seamRef = useRef<HTMLSpanElement | null>(null);
  const gripRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const seam = seamRef.current;
    const grip = gripRef.current;
    if (!seam || !grip) {
      return;
    }

    const isVertical = orientation === "vertical";
    const seamTargetScale = isDragging ? 4 : isHovered ? 1.5 : 1;
    const gripThicknessScale = isDragging ? 2.65 : isHovered ? 1.35 : 1;
    const gripLengthScale = isDragging ? 1.45 : isHovered ? 1.12 : 1;

    const seamProps = isVertical
      ? { scaleX: seamTargetScale, scaleY: 1 }
      : { scaleY: seamTargetScale, scaleX: 1 };

    const gripProps = isVertical
      ? { scaleX: gripThicknessScale, scaleY: gripLengthScale }
      : { scaleY: gripThicknessScale, scaleX: gripLengthScale };

    if (prefersReducedMotion()) {
      gsap.set(seam, seamProps);
      gsap.set(grip, gripProps);
      return;
    }

    const duration = isDragging ? 0.24 : 0.2;
    gsap.to(seam, {
      ...seamProps,
      duration,
      ease: MOTION_EASE.expo,
      overwrite: "auto",
    });
    gsap.to(grip, {
      ...gripProps,
      duration,
      ease: MOTION_EASE.expo,
      overwrite: "auto",
    });
  }, [isDragging, isHovered, orientation]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);

    lastPosRef.current =
      orientation === "vertical" ? event.clientX : event.clientY;
    setIsDragging(true);
    onDragStart?.();
    document.body.style.userSelect = "none";
    document.body.style.cursor =
      orientation === "vertical" ? "col-resize" : "row-resize";

    const handlePointerMove = (moveEvent: globalThis.PointerEvent) => {
      const currentPos =
        orientation === "vertical" ? moveEvent.clientX : moveEvent.clientY;
      const delta = currentPos - lastPosRef.current;
      if (delta !== 0) {
        lastPosRef.current = currentPos;
        onDragDelta(delta);
      }
    };

    const cleanup = () => {
      setIsDragging(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      onDragEnd?.();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", cleanup);
    window.addEventListener("pointercancel", cleanup);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const large = event.shiftKey;
    if (orientation === "vertical") {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onKeyStep(-1, large);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onKeyStep(1, large);
      } else if (event.key === "Enter") {
        event.preventDefault();
        onReset();
      }
    } else {
      if (event.key === "ArrowUp") {
        event.preventDefault();
        onKeyStep(-1, large);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        onKeyStep(1, large);
      } else if (event.key === "Enter") {
        event.preventDefault();
        onReset();
      }
    }
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-orientation={orientation}
      aria-valuenow={Math.round(valueNow)}
      aria-valuemin={Math.round(valueMin)}
      aria-valuemax={Math.round(valueMax)}
      title={`${ariaLabel} (drag to resize, double-click to reset)`}
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onPointerDown={handlePointerDown}
      onDoubleClick={onReset}
      onKeyDown={handleKeyDown}
      className={`group relative hidden shrink-0 select-none items-center justify-center focus-visible:outline-none lg:flex ${
        orientation === "vertical"
          ? "w-3.5 cursor-col-resize"
          : "h-3.5 cursor-row-resize"
      } ${className}`}
    >
      {/* Full-length seam line that smoothly swells in thickness when held */}
      <span
        ref={seamRef}
        aria-hidden="true"
        className={`pointer-events-none origin-center rounded-full transition-colors duration-150 ${
          orientation === "vertical" ? "h-full w-px" : "h-px w-full"
        } ${
          isDragging
            ? orientation === "vertical"
              ? "bg-gradient-to-b from-[#4C8BF5] via-[#6E56CF] to-[#4C8BF5]"
              : "bg-gradient-to-r from-[#4C8BF5] via-[#6E56CF] to-[#4C8BF5]"
            : "bg-transparent group-hover:bg-black/[0.14] group-focus-visible:bg-[#6E56CF]"
        }`}
      />

      {/* Centered grip capsule that swells smoothly when held */}
      <span
        ref={gripRef}
        aria-hidden="true"
        className={`pointer-events-none absolute origin-center rounded-full transition-colors duration-150 ${
          orientation === "vertical" ? "h-10 w-[3px]" : "h-[3px] w-10"
        } ${
          isDragging
            ? orientation === "vertical"
              ? "bg-gradient-to-b from-[#4C8BF5] to-[#6E56CF] ring-1 ring-[#141418]/25"
              : "bg-gradient-to-r from-[#4C8BF5] to-[#6E56CF] ring-1 ring-[#141418]/25"
            : "bg-black/[0.16] group-hover:bg-[#6E56CF] group-focus-visible:bg-[#6E56CF]"
        }`}
      />
    </div>
  );
}
