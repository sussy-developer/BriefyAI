import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { MOTION_EASE, gsap, prefersReducedMotion } from "../../lib/motion";

type CursorVariant = "default" | "interactive" | "card" | "hidden";

/** Funky, responsive GSAP custom cursor matching the studio's cobalt-iris offset aesthetic. */
export function CustomCursor() {
  const [enabled, setEnabled] = useState<boolean>(false);
  const [variant, setVariant] = useState<CursorVariant>("default");
  const [isPressed, setIsPressed] = useState<boolean>(false);
  const [isVisible, setIsVisible] = useState<boolean>(false);

  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const badgeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const finePointer = window.matchMedia("(pointer: fine) and (hover: hover)");
    const updateEnabled = () => {
      const ok = finePointer.matches && !prefersReducedMotion();
      setEnabled(ok);
      document.documentElement.classList.toggle("custom-cursor-active", ok);
    };

    updateEnabled();
    finePointer.addEventListener("change", updateEnabled);
    return () => {
      finePointer.removeEventListener("change", updateEnabled);
      document.documentElement.classList.remove("custom-cursor-active");
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) {
      return;
    }

    gsap.set([dot, ring], { xPercent: -50, yPercent: -50 });

    const moveDotX = gsap.quickTo(dot, "x", { duration: 0.05, ease: "power2.out" });
    const moveDotY = gsap.quickTo(dot, "y", { duration: 0.05, ease: "power2.out" });
    const moveRingX = gsap.quickTo(ring, "x", { duration: 0.22, ease: "power3.out" });
    const moveRingY = gsap.quickTo(ring, "y", { duration: 0.22, ease: "power3.out" });

    let lastX = 0;
    let lastY = 0;
    let settleTimer: number | null = null;

    const classifyTarget = (target: EventTarget | null): CursorVariant => {
      if (
        document.body.style.cursor === "col-resize" ||
        document.body.style.cursor === "row-resize"
      ) {
        return "hidden";
      }
      if (!(target instanceof Element)) {
        return "default";
      }
      if (
        target.closest(
          'input, textarea, select, [contenteditable="true"], [role="separator"]',
        )
      ) {
        return "hidden";
      }
      if (target.closest(".brief-card-trigger")) {
        return "card";
      }
      if (
        target.closest(
          'button, a, [role="tab"], label:has(input[type="checkbox"]), .studio-btn-trigger, .studio-pill-trigger',
        )
      ) {
        return "interactive";
      }
      return "default";
    };

    const handlePointerMove = (event: PointerEvent) => {
      const { clientX, clientY } = event;
      setIsVisible(true);

      moveDotX(clientX);
      moveDotY(clientY);
      moveRingX(clientX);
      moveRingY(clientY);

      const dx = clientX - lastX;
      const dy = clientY - lastY;
      lastX = clientX;
      lastY = clientY;

      const speed = Math.min(Math.hypot(dx, dy), 50);
      if (speed > 2.5) {
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        const stretch = 1 + (speed / 50) * 0.28;
        const squash = 1 / Math.sqrt(stretch);
        gsap.to(ring, {
          rotation: angle,
          scaleX: stretch,
          scaleY: squash,
          duration: 0.16,
          ease: "power2.out",
          overwrite: "auto",
        });
      }

      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }
      settleTimer = window.setTimeout(() => {
        gsap.to(ring, {
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
          duration: 0.28,
          ease: MOTION_EASE.expo,
          overwrite: "auto",
        });
      }, 70);

      setVariant(classifyTarget(event.target));
    };

    const handlePointerDown = () => setIsPressed(true);
    const handlePointerUp = () => setIsPressed(false);
    const handleMouseLeave = () => setIsVisible(false);
    const handleMouseEnter = () => setIsVisible(true);

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", handlePointerUp);
    document.documentElement.addEventListener("mouseleave", handleMouseLeave);
    document.documentElement.addEventListener("mouseenter", handleMouseEnter);

    return () => {
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      document.documentElement.removeEventListener("mouseleave", handleMouseLeave);
      document.documentElement.removeEventListener("mouseenter", handleMouseEnter);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !badgeRef.current) {
      return;
    }
    const el = badgeRef.current;
    if (variant === "card") {
      gsap.to(el, {
        width: 68,
        height: 28,
        borderRadius: 9999,
        scale: isPressed ? 0.86 : 1,
        duration: 0.22,
        ease: MOTION_EASE.expo,
        overwrite: "auto",
      });
    } else if (variant === "interactive") {
      gsap.to(el, {
        width: 38,
        height: 38,
        borderRadius: 9999,
        scale: isPressed ? 0.82 : 1,
        duration: 0.22,
        ease: MOTION_EASE.expo,
        overwrite: "auto",
      });
    } else {
      gsap.to(el, {
        width: 24,
        height: 24,
        borderRadius: 9999,
        scale: isPressed ? 0.78 : 1,
        duration: 0.2,
        ease: MOTION_EASE.expo,
        overwrite: "auto",
      });
    }
  }, [enabled, variant, isPressed]);

  if (!enabled) {
    return null;
  }

  const hidden = !isVisible || variant === "hidden";

  return (
    <div
      aria-hidden="true"
      className={`no-print pointer-events-none fixed inset-0 z-[9999] transition-opacity duration-150 ${
        hidden ? "opacity-0" : "opacity-100"
      }`}
    >
      {/* Kinetic trailing studio badge/ring */}
      <div
        ref={ringRef}
        className="fixed top-0 left-0 will-change-transform"
      >
        <div
          ref={badgeRef}
          className={`flex items-center justify-center border-2 border-[#141418] transition-colors duration-150 ${
            variant === "card"
              ? "bg-[#5b43be] text-white"
              : variant === "interactive"
                ? "bg-[#4c8bf5]/18"
                : "bg-white/70"
          }`}
          style={{
            width: 24,
            height: 24,
            borderRadius: 9999,
            boxShadow: isPressed
              ? "none"
              : variant === "card"
                ? "3px 3px 0 #4c8bf5, 6px 6px 0 #6e56cf"
                : variant === "interactive"
                  ? "3px 3px 0 #4c8bf5, 5px 5px 0 #6e56cf"
                  : "2px 2px 0 #4c8bf5, 4px 4px 0 #6e56cf",
          }}
        >
          {variant === "card" && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold tracking-wide text-white">
              <span>OPEN</span>
              <ArrowUpRight className="h-3 w-3" />
            </span>
          )}
        </div>
      </div>

      {/* Crisp obsidian core dot */}
      <div
        ref={dotRef}
        className={`fixed top-0 left-0 will-change-transform transition-opacity duration-100 ${
          variant === "card" ? "opacity-0" : "opacity-100"
        }`}
      >
        <span
          className={`block rounded-full border border-white bg-[#141418] transition-transform duration-100 ${
            isPressed ? "h-1.5 w-1.5" : "h-2 w-2"
          }`}
        />
      </div>
    </div>
  );
}
