import {
  FilePlus2,
  Globe,
  Home,
  Layers,
  LayoutGrid,
  PanelLeftClose,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useRef } from "react";
import type { ComponentType } from "react";

import { MOTION_EASE, gsap, prefersReducedMotion, runMotion } from "../../lib/motion";
import { PROJECT_ARCHETYPES } from "../../types/api";
import type { ProjectArchetype, ProjectSummary } from "../../types/api";
import { DotArrowButton } from "../ui/DotArrowButton";
import type { ApiHealthStatus } from "./Header";

const ARCHETYPE_META: Record<
  ProjectArchetype,
  { label: string; icon: ComponentType<{ className?: string }>; tint: string }
> = {
  website: {
    label: "Website",
    icon: Globe,
    tint: "bg-sky-50 text-sky-700",
  },
  ecommerce: {
    label: "E-commerce",
    icon: ShoppingBag,
    tint: "bg-violet-50 text-violet-700",
  },
  app: {
    label: "Web / Mobile App",
    icon: Smartphone,
    tint: "bg-amber-50 text-amber-700",
  },
  redesign: {
    label: "Redesign / Fix",
    icon: Wrench,
    tint: "bg-emerald-50 text-emerald-700",
  },
};

interface SidebarProps {
  view: "hub" | "workspace";
  healthStatus: ApiHealthStatus;
  onRetryHealth: () => void;
  onSelectLanding?: () => void;
  onSelectHub: () => void;
  onNewProject: () => void;
  archetypeFilter: "all" | ProjectArchetype;
  onArchetypeFilterChange: (filter: "all" | ProjectArchetype) => void;
  projects: ProjectSummary[];
  activeProjectId: string | null;
  onOpenProject: (project: ProjectSummary) => void;
  desktopHidden: boolean;
  desktopWidth: number;
  isResizingDesktop?: boolean;
  onToggleDesktopHidden: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  view,
  healthStatus,
  onRetryHealth,
  onSelectLanding,
  onSelectHub,
  onNewProject,
  archetypeFilter,
  onArchetypeFilterChange,
  projects,
  activeProjectId,
  onOpenProject,
  desktopHidden,
  desktopWidth,
  isResizingDesktop = false,
  onToggleDesktopHidden,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const desktopAsideRef = useRef<HTMLElement | null>(null);
  const desktopInnerRef = useRef<HTMLDivElement | null>(null);
  const mobileBackdropRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerRef = useRef<HTMLElement | null>(null);
  const hasMountedDesktopRef = useRef<boolean>(false);
  const prevHiddenRef = useRef<boolean>(desktopHidden);
  const latestWidthRef = useRef<number>(desktopWidth);
  latestWidthRef.current = desktopWidth;

  const recentProjects = projects.slice(0, 5);

  const countByArchetype = PROJECT_ARCHETYPES.reduce<Record<ProjectArchetype, number>>(
    (acc, arch) => {
      acc[arch] = projects.filter((p) => p.archetype === arch).length;
      return acc;
    },
    { website: 0, ecommerce: 0, app: 0, redesign: 0 },
  );

  // Initial stagger inside desktop sidebar
  useEffect(() => {
    return runMotion(desktopInnerRef.current, () => {
      gsap.fromTo(
        "[data-sidebar-item]",
        { x: -8, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.28,
          stagger: 0.018,
          ease: MOTION_EASE.expo,
          clearProps: "transform,opacity",
        },
      );
    });
  }, []);

  // Buttery GSAP collapse / expand on desktop
  useEffect(() => {
    const aside = desktopAsideRef.current;
    const inner = desktopInnerRef.current;
    if (!aside || !inner) {
      return;
    }

    const targetWidth = latestWidthRef.current;

    if (!hasMountedDesktopRef.current) {
      hasMountedDesktopRef.current = true;
      prevHiddenRef.current = desktopHidden;
      aside.style.width = desktopHidden ? "0px" : `${targetWidth}px`;
      aside.style.borderRightWidth = desktopHidden ? "0px" : "2px";
      inner.style.opacity = desktopHidden ? "0" : "1";
      inner.style.transform = desktopHidden ? "translateX(-18px)" : "translateX(0px)";
      return;
    }

    if (prevHiddenRef.current === desktopHidden) {
      return;
    }
    prevHiddenRef.current = desktopHidden;

    if (prefersReducedMotion()) {
      aside.style.width = desktopHidden ? "0px" : `${targetWidth}px`;
      aside.style.borderRightWidth = desktopHidden ? "0px" : "2px";
      inner.style.opacity = desktopHidden ? "0" : "1";
      inner.style.transform = "translateX(0px)";
      return;
    }

    const tl = gsap.timeline({ defaults: { overwrite: "auto" } });
    if (desktopHidden) {
      tl.to(inner, {
        x: -14,
        opacity: 0,
        duration: 0.18,
        ease: "power3.in",
      }).to(
        aside,
        {
          width: 0,
          borderRightWidth: 0,
          duration: 0.28,
          ease: MOTION_EASE.expo,
        },
        "-=0.08",
      );
    } else {
      tl.to(aside, {
        width: targetWidth,
        borderRightWidth: 2,
        duration: 0.32,
        ease: MOTION_EASE.expo,
      }).fromTo(
        inner,
        { x: -14, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.28,
          ease: MOTION_EASE.expo,
          clearProps: "transform",
        },
        "-=0.18",
      );
    }

    return () => {
      tl.kill();
    };
  }, [desktopHidden]);

  // Direct 60fps width updates while dragging / keyboard-stepping the sidebar handle
  useEffect(() => {
    const aside = desktopAsideRef.current;
    if (!aside || desktopHidden || !hasMountedDesktopRef.current) {
      return;
    }
    if (isResizingDesktop || prefersReducedMotion()) {
      gsap.killTweensOf(aside);
      aside.style.width = `${desktopWidth}px`;
    } else {
      gsap.to(aside, {
        width: desktopWidth,
        duration: 0.18,
        ease: MOTION_EASE.expo,
        overwrite: "auto",
      });
    }
  }, [desktopWidth, desktopHidden, isResizingDesktop]);

  // Mobile drawer entrance
  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    const backdrop = mobileBackdropRef.current;
    const drawer = mobileDrawerRef.current;
    if (!backdrop || !drawer || prefersReducedMotion()) {
      return;
    }

    const tl = gsap.timeline();
    tl.fromTo(
      backdrop,
      { opacity: 0 },
      { opacity: 1, duration: 0.28, ease: "power2.out" },
    ).fromTo(
      drawer,
      { x: "-100%" },
      { x: "0%", duration: 0.42, ease: MOTION_EASE.expo, clearProps: "transform" },
      "<",
    );

    return () => {
      tl.kill();
    };
  }, [mobileOpen]);

  const handleCloseMobileAnimated = () => {
    const backdrop = mobileBackdropRef.current;
    const drawer = mobileDrawerRef.current;
    if (!backdrop || !drawer || prefersReducedMotion()) {
      onCloseMobile();
      return;
    }
    gsap
      .timeline({ onComplete: onCloseMobile })
      .to(drawer, { x: "-100%", duration: 0.26, ease: "power3.in" })
      .to(backdrop, { opacity: 0, duration: 0.2, ease: "power2.out" }, "<0.05");
  };

  const renderSidebarBody = (isMobile: boolean) => (
    <div
      className={`flex min-h-full flex-col justify-between bg-white px-3.5 py-3.5 ${
        isMobile ? "w-64" : "w-full"
      }`}
    >
      <div className="space-y-4">
        {/* Brand Header + Hide Toggle */}
        <div
          data-sidebar-item
          className="flex items-center justify-between px-1"
        >
          <button
            type="button"
            onClick={() => {
              if (onSelectLanding) {
                onSelectLanding();
              } else {
                onSelectHub();
              }
              if (isMobile) handleCloseMobileAnimated();
            }}
            title={onSelectLanding ? "Return to BriefReady landing page" : undefined}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6E56CF]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#141418] bg-[#5b43be] text-white shadow-[2px_2px_0_#141418]">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <span>
              <span className="font-dots block text-[19px] leading-none font-bold tracking-[0.02em] text-[#141418]">
                BriefReady
              </span>
              <span className="mt-0.5 block text-[11px] font-semibold text-[#434956]">
                Scope Studio
              </span>
            </span>
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={handleCloseMobileAnimated}
              aria-label="Close navigation"
              className="studio-btn-trigger"
            >
              <span className="studio-btn-surface h-8 w-8 !p-0">
                <X className="h-4 w-4" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleDesktopHidden}
              aria-label="Hide side panel"
              title="Hide side panel"
              className="studio-btn-trigger"
            >
              <span className="studio-btn-surface h-8 w-8 !p-0">
                <PanelLeftClose className="h-4 w-4" />
              </span>
            </button>
          )}
        </div>

        {/* Primary Workspace Links */}
        <nav aria-label="Primary navigation" className="space-y-1.5">
          {onSelectLanding && (
            <button
              data-sidebar-item
              type="button"
              onClick={() => {
                onSelectLanding();
                if (isMobile) handleCloseMobileAnimated();
              }}
              className="sidebar-nav-item flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-[#434956]"
            >
              <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Landing Page</span>
            </button>
          )}

          <button
            data-sidebar-item
            data-active={view === "hub"}
            type="button"
            onClick={() => {
              onSelectHub();
              if (isMobile) handleCloseMobileAnimated();
            }}
            className={`sidebar-nav-item flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] ${
              view === "hub"
                ? "font-semibold"
                : "font-semibold text-[#141418]"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <LayoutGrid className="h-4 w-4 shrink-0" />
              <span>All Briefs</span>
            </span>
            <span
              className={`tabular-nums rounded-full border-[1.5px] border-[#141418] px-2 py-0.5 text-[11px] font-bold ${
                view === "hub"
                  ? "bg-[#c8dbfe] text-[#141418]"
                  : "bg-white text-[#141418]"
              }`}
            >
              {projects.length}
            </span>
          </button>

          <button
            data-sidebar-item
            data-active={view === "workspace" && activeProjectId === null}
            type="button"
            onClick={() => {
              onNewProject();
              if (isMobile) handleCloseMobileAnimated();
            }}
            className={`sidebar-nav-item flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] ${
              view === "workspace" && activeProjectId === null
                ? "font-semibold"
                : "font-semibold text-[#141418]"
            }`}
          >
            <FilePlus2 className="h-4 w-4 shrink-0" />
            <span>New Scope Audit</span>
          </button>
        </nav>

        {/* Playbook Filters */}
        <div>
          <div
            data-sidebar-item
            className="mb-1.5 px-2 text-[11px] font-bold tracking-wide text-[#434956]"
          >
            Playbooks
          </div>
          <div className="space-y-1">
            <button
              data-sidebar-item
              data-active={view === "hub" && archetypeFilter === "all"}
              type="button"
              onClick={() => {
                onArchetypeFilterChange("all");
                if (view !== "hub") {
                  onSelectHub();
                }
                if (isMobile) handleCloseMobileAnimated();
              }}
              className="sidebar-nav-item flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold text-[#141418]"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg border-[1.5px] border-[#141418] bg-[#EFF2F8] text-[#141418]">
                  <Layers className="h-3.5 w-3.5" />
                </span>
                <span>All Playbooks</span>
              </span>
              <span
                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  view === "hub" && archetypeFilter === "all"
                    ? "bg-[#c8dbfe] text-[#141418]"
                    : "text-[#434956]"
                }`}
              >
                {projects.length}
              </span>
            </button>

            {PROJECT_ARCHETYPES.map((arch) => {
              const meta = ARCHETYPE_META[arch];
              const Icon = meta.icon;
              const isSelected = view === "hub" && archetypeFilter === arch;
              return (
                <button
                  data-sidebar-item
                  data-active={isSelected}
                  key={arch}
                  type="button"
                  onClick={() => {
                    onArchetypeFilterChange(arch);
                    if (view !== "hub") {
                      onSelectHub();
                    }
                    if (isMobile) handleCloseMobileAnimated();
                  }}
                  className="sidebar-nav-item flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold text-[#141418]"
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-lg border-[1.5px] border-[#141418] ${meta.tint}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                      isSelected
                        ? "bg-[#c8dbfe] text-[#141418]"
                        : "text-[#434956]"
                    }`}
                  >
                    {countByArchetype[arch]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Briefs Quick Switcher */}
        {recentProjects.length > 0 && (
          <div>
            <div
              data-sidebar-item
              className="mb-1.5 px-2 text-[11px] font-bold tracking-wide text-[#434956]"
            >
              Recent Briefs
            </div>
            <div className="space-y-1">
              {recentProjects.map((proj) => {
                const isActive =
                  view === "workspace" && activeProjectId === proj.id;
                const health = Math.max(0, 100 - proj.decision_debt_score);
                return (
                  <button
                    data-sidebar-item
                    data-active={isActive}
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      onOpenProject(proj);
                      if (isMobile) handleCloseMobileAnimated();
                    }}
                    className="sidebar-nav-item flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-[#141418]"
                  >
                    <span className="truncate">
                      {proj.name || "Untitled Brief"}
                    </span>
                    <span
                      className={`tabular-nums shrink-0 rounded-full border-[1.5px] border-[#141418] px-1.5 py-0.5 text-[10px] font-bold ${
                        health >= 80
                          ? "bg-emerald-100 text-emerald-900"
                          : health >= 50
                            ? "bg-amber-100 text-amber-900"
                            : "bg-rose-100 text-rose-900"
                      }`}
                    >
                      {health}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Engine Card */}
      <div
        data-sidebar-item
        className="mt-4 rounded-2xl border-2 border-[#141418] bg-[#F5F2FF] p-3.5 shadow-[4px_4px_0_#141418]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#141418]">
            <span
              className={`h-2.5 w-2.5 rounded-full border border-[#141418] ${
                healthStatus === "online"
                  ? "bg-emerald-400"
                  : healthStatus === "offline"
                    ? "bg-rose-500"
                    : "animate-pulse bg-amber-400"
              }`}
            />
            {healthStatus === "online"
              ? "Local Engine Ready"
              : healthStatus === "offline"
                ? "Backend Offline"
                : "Checking Engine…"}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#434956]">
          Deterministic spaCy verification &amp; SQLite storage run locally on
          your machine.
        </p>
        <div className="mt-3 flex items-center gap-2">
          {healthStatus === "online" ? (
            <DotArrowButton
              label="Start Audit"
              fullWidth
              onClick={() => {
                onNewProject();
                if (isMobile) handleCloseMobileAnimated();
              }}
            />
          ) : (
            <button
              type="button"
              onClick={onRetryHealth}
              className="studio-btn-trigger w-full"
            >
              <span className="studio-btn-surface w-full">
                Retry Connection
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent hideable sidebar */}
      <aside
        ref={desktopAsideRef}
        aria-hidden={desktopHidden}
        className="no-print hidden shrink-0 overflow-hidden border-r-2 border-[#141418] bg-white lg:sticky lg:top-0 lg:block lg:h-screen"
        style={{ width: desktopHidden ? 0 : desktopWidth }}
      >
        <div
          ref={desktopInnerRef}
          className="sidebar-no-scrollbar h-full overflow-y-auto"
        >
          {renderSidebarBody(false)}
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            ref={mobileBackdropRef}
            className="fixed inset-0 bg-[#141418]/30 backdrop-blur-[2px]"
            onClick={handleCloseMobileAnimated}
          />
          <aside
            ref={mobileDrawerRef}
            className="sidebar-no-scrollbar relative z-10 h-full w-64 max-w-[82vw] overflow-y-auto border-r-2 border-[#141418] bg-white shadow-2xl"
          >
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
