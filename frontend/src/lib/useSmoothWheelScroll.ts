import { useCallback, useEffect, useRef } from "react";

import { MOTION_EASE, gsap, prefersReducedMotion } from "./motion";

function findScrollableAncestor(
  startNode: EventTarget | null,
  deltaY: number,
): HTMLElement | null {
  let node = startNode instanceof HTMLElement ? startNode : null;
  while (node && node !== document.documentElement && node !== document.body) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const canScrollY = overflowY === "auto" || overflowY === "scroll";
    if (canScrollY && node.scrollHeight > node.clientHeight + 1) {
      const atTop = node.scrollTop <= 0;
      const atBottom =
        node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
      if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
        return node;
      }
    }
    node = node.parentElement;
  }
  return null;
}

const WHEEL_SENSITIVITY = 0.62;

function normalizeWheelDelta(event: WheelEvent): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
    return event.deltaY * 12;
  }
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
    return event.deltaY * window.innerHeight * 0.65;
  }
  return event.deltaY * WHEEL_SENSITIVITY;
}

function maxScrollY(): number {
  return Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
}

/**
 * Adds damped GSAP-synchronized wheel inertia plus cancellation-safe programmatic
 * smooth scrolling while preserving nested scrollables, pinch-zoom, and reduced motion.
 */
export function useSmoothWheelScroll(enabled = true) {
  const stateRef = useRef({
    currentY: 0,
    targetY: 0,
    isWheelGliding: false,
    programmaticTween: null as gsap.core.Tween | null,
    lastWrittenY: -1,
    scrollToken: 0,
  });

  useEffect(() => {
    if (!enabled || prefersReducedMotion() || typeof window === "undefined") {
      return;
    }

    const state = stateRef.current;
    state.currentY = window.scrollY;
    state.targetY = window.scrollY;

    const tick = (_time: number, deltaTime: number) => {
      if (!state.isWheelGliding) {
        return;
      }

      const maxY = maxScrollY();
      state.targetY = Math.min(maxY, Math.max(0, state.targetY));

      const dtFactor = Math.min(2.5, Math.max(0.25, deltaTime / 16.667));
      const alpha = 1 - Math.pow(1 - 0.105, dtFactor);
      const nextY = state.currentY + (state.targetY - state.currentY) * alpha;

      if (Math.abs(state.targetY - nextY) < 0.45) {
        state.currentY = state.targetY;
        state.isWheelGliding = false;
      } else {
        state.currentY = nextY;
      }

      state.lastWrittenY = state.currentY;
      window.scrollTo({ top: state.currentY, behavior: "instant" });
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.defaultPrevented) {
        return;
      }
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        return;
      }
      if (findScrollableAncestor(event.target, event.deltaY)) {
        return;
      }

      event.preventDefault();

      if (state.programmaticTween) {
        state.programmaticTween.kill();
        state.programmaticTween = null;
        state.scrollToken += 1;
      }

      if (!state.isWheelGliding) {
        state.currentY = window.scrollY;
        state.targetY = window.scrollY;
        state.isWheelGliding = true;
      }

      const deltaPx = normalizeWheelDelta(event);
      state.targetY = Math.min(
        maxScrollY(),
        Math.max(0, state.targetY + deltaPx),
      );
    };

    const syncFromExternalScroll = () => {
      const actualY = window.scrollY;
      if (
        state.lastWrittenY >= 0 &&
        Math.abs(actualY - state.lastWrittenY) < 2
      ) {
        return;
      }
      state.currentY = actualY;
      state.targetY = actualY;
      state.isWheelGliding = false;
    };

    const handlePointerOrKeyInterrupt = () => {
      if (state.programmaticTween) {
        state.programmaticTween.kill();
        state.programmaticTween = null;
        state.scrollToken += 1;
      }
      state.isWheelGliding = false;
      state.currentY = window.scrollY;
      state.targetY = window.scrollY;
    };

    gsap.ticker.add(tick);
    window.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("scroll", syncFromExternalScroll, { passive: true });
    window.addEventListener("touchstart", handlePointerOrKeyInterrupt, {
      passive: true,
    });
    window.addEventListener("mousedown", syncFromExternalScroll, {
      passive: true,
    });

    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("scroll", syncFromExternalScroll);
      window.removeEventListener("touchstart", handlePointerOrKeyInterrupt);
      window.removeEventListener("mousedown", syncFromExternalScroll);
      if (state.programmaticTween) {
        state.programmaticTween.kill();
        state.programmaticTween = null;
      }
      state.isWheelGliding = false;
    };
  }, [enabled]);

  /** Smoothly glides to a vertical pixel offset, resolving `true` if un-interrupted. */
  const scrollToY = useCallback((rawTargetY: number): Promise<boolean> => {
    const clampedTarget = Math.min(maxScrollY(), Math.max(0, rawTargetY));
    const state = stateRef.current;

    if (state.programmaticTween) {
      state.programmaticTween.kill();
      state.programmaticTween = null;
    }

    state.isWheelGliding = false;
    const token = ++state.scrollToken;

    if (prefersReducedMotion()) {
      window.scrollTo({ top: clampedTarget, behavior: "auto" });
      return Promise.resolve(true);
    }

    const proxy = { y: window.scrollY };
    const distance = Math.abs(clampedTarget - proxy.y);
    if (distance < 2) {
      return Promise.resolve(true);
    }

    const duration = Math.min(0.95, Math.max(0.45, distance / 1800));

    return new Promise((resolve) => {
      state.programmaticTween = gsap.to(proxy, {
        y: clampedTarget,
        duration,
        ease: MOTION_EASE.expo,
        onUpdate: () => {
          state.currentY = proxy.y;
          state.targetY = proxy.y;
          state.lastWrittenY = proxy.y;
          window.scrollTo({ top: proxy.y, behavior: "instant" });
        },
        onComplete: () => {
          state.programmaticTween = null;
          resolve(state.scrollToken === token);
        },
        onInterrupt: () => {
          state.programmaticTween = null;
          resolve(false);
        },
      });
    });
  }, []);

  return { scrollToY };
}
