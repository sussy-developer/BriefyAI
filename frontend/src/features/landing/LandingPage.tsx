import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  FileAudio,
  GitFork,
  Layers,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";

import { DotArrowButton } from "../../components/ui/DotArrowButton";
import { MOTION_EASE, gsap, prefersReducedMotion, runMotion } from "../../lib/motion";
import { BloomingArtwork } from "./BloomingArtwork";

interface LandingPageProps {
  projectCount: number;
  avgHealth: number;
  onScrollToY?: (targetY: number) => Promise<boolean>;
  onOpenStudio: () => void;
  onStartBlankAudit: () => void;
}

const NAV_ITEMS = [
  { href: "#overview", label: "Overview" },
  { href: "#pipeline", label: "Engine" },
  { href: "#firewall", label: "Firewall" },
  { href: "#open-source", label: "Open Source" },
] as const;

const PIPELINE_CARDS = [
  {
    step: "01",
    title: "FFmpeg + Whisper Audio Ingest",
    tag: "Offline STT",
    tintClass: "bg-gradient-to-br from-[#F2F7FF] to-[#E6EFFD]",
    tagClass: "bg-[#dce8ff] text-[#141418]",
    copy: "Drop .ogg, .opus, .mp3, .wav or record voice notes right in the browser. Transcribes Hinglish & English locally without cloud APIs.",
    icon: FileAudio,
  },
  {
    step: "02",
    title: "spaCy Verbatim Span Provenance",
    tag: "Zero Hallucination",
    tintClass: "bg-gradient-to-br from-[#F5F2FF] to-[#EAE5FE]",
    tagClass: "bg-[#EAE4FF] text-[#3F2B96]",
    copy: "Every requirement carries [start:end] character offsets back to the client thread. Click any finding to jump directly to the exact line.",
    icon: Layers,
  },
  {
    step: "03",
    title: "Deterministic Decision Debt Score",
    tag: "Quote-or-Block",
    tintClass: "bg-gradient-to-br from-[#FFF9EE] to-[#FCEFDC]",
    tagClass: "bg-amber-100 text-amber-950",
    copy: "Quantifies scope risk (0–100) from conflicting timelines, hidden pages, and unverified constraints before you commit engineering hours.",
    icon: Sparkles,
  },
] as const;

const STACK_CHIPS = [
  "MIT Open Source",
  "React 19 + TypeScript",
  "GSAP 3 + Flip",
  "FastAPI + SQLite",
  "Local Whisper + FFmpeg",
  "spaCy Span Verification",
] as const;

const CLONE_SNIPPET = `git clone https://github.com/briefready/briefready.git
cd briefready && ./start-dev.sh   # Frontend :5173 + FastAPI :8000`;

/** Open-source landing page matching the studio's bold dot-matrix visual language. */
export function LandingPage({
  projectCount,
  avgHealth,
  onScrollToY,
  onOpenStudio,
  onStartBlankAudit,
}: LandingPageProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const scrollLockUntilRef = useRef<number>(0);
  const tabScrollIdRef = useRef<number>(0);
  const visibleSectionsRef = useRef<Set<string>>(new Set(["overview"]));
  const [activeSection, setActiveSection] = useState<string>("overview");
  const [bloomReplayKey, setBloomReplayKey] = useState<number>(0);
  const [copiedCli, setCopiedCli] = useState<boolean>(false);

  const playOverviewAnimation = useCallback((withBloomReplay: boolean) => {
    const scope = rootRef.current;
    if (!scope || prefersReducedMotion()) {
      return;
    }

    if (withBloomReplay) {
      setBloomReplayKey((prev) => prev + 1);
    }

    const heroEls = scope.querySelectorAll("[data-landing-hero]");
    if (heroEls.length > 0) {
      gsap.fromTo(
        heroEls,
        { y: 22, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.62,
          stagger: 0.08,
          ease: MOTION_EASE.butter,
          overwrite: "auto",
        },
      );
    }

    const callouts = scope.querySelectorAll("[data-landing-callout]");
    if (callouts.length > 0) {
      gsap.fromTo(
        callouts,
        { y: 24, opacity: 0, scale: 0.96 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.58,
          stagger: 0.09,
          delay: 0.12,
          ease: MOTION_EASE.butter,
          overwrite: "auto",
        },
      );
    }

    const heroDots = scope.querySelectorAll('[data-landing-dot="active"]');
    if (heroDots.length > 0) {
      gsap.fromTo(
        heroDots,
        { scale: 0.2, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.3,
          stagger: 0.035,
          delay: 0.26,
          ease: "back.out(1.6)",
          overwrite: "auto",
        },
      );
    }
  }, []);

  const playSectionAnimation = useCallback(
    (sectionId: string, replayOverviewBloom = false) => {
      if (sectionId === "overview") {
        playOverviewAnimation(replayOverviewBloom);
        return;
      }

      const scope = rootRef.current;
      if (!scope || prefersReducedMotion()) {
        return;
      }

      const sectionEl = scope.querySelector<HTMLElement>(`#${sectionId}`);
      if (!sectionEl) {
        return;
      }

      const targets = sectionEl.querySelectorAll<HTMLElement>("[data-tab-reveal]");
      if (targets.length === 0) {
        gsap.fromTo(
          sectionEl,
          { y: 24, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.58,
            ease: MOTION_EASE.butter,
            overwrite: "auto",
          },
        );
        return;
      }

      gsap.fromTo(
        targets,
        { y: 26, opacity: 0, scale: 0.965 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.6,
          stagger: 0.075,
          ease: MOTION_EASE.butter,
          overwrite: "auto",
        },
      );
    },
    [playOverviewAnimation],
  );

  // Initial entrance choreography without idle/floating loops
  useLayoutEffect(() => {
    const scope = rootRef.current;
    if (!scope || prefersReducedMotion()) {
      return;
    }

    return runMotion(scope, () => {
      playOverviewAnimation(false);
    });
  }, [playOverviewAnimation]);

  // Scrollspy active-tab sync + re-triggering entrance reveal every time a section scrolls into view
  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }

    const sections = root.querySelectorAll<HTMLElement>("section[data-section]");

    const scrollspyObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !entry.target.id) {
            continue;
          }
          if (performance.now() >= scrollLockUntilRef.current) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: "-36% 0px -46% 0px", threshold: 0 },
    );

    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const sectionId = entry.target.id;
          if (!sectionId) {
            continue;
          }

          if (!entry.isIntersecting) {
            visibleSectionsRef.current.delete(sectionId);
            continue;
          }

          if (!visibleSectionsRef.current.has(sectionId)) {
            visibleSectionsRef.current.add(sectionId);
            if (performance.now() >= scrollLockUntilRef.current) {
              playSectionAnimation(sectionId, sectionId === "overview");
            }
          }
        }
      },
      { rootMargin: "-6% 0px -10% 0px", threshold: 0.08 },
    );

    sections.forEach((sec) => {
      scrollspyObserver.observe(sec);
      revealObserver.observe(sec);
    });

    return () => {
      scrollspyObserver.disconnect();
      revealObserver.disconnect();
    };
  }, [playSectionAnimation]);

  const handleSelectTab = async (
    event: MouseEvent<HTMLAnchorElement>,
    sectionId: string,
  ) => {
    event.preventDefault();
    const scrollId = ++tabScrollIdRef.current;
    setActiveSection(sectionId);
    visibleSectionsRef.current.add(sectionId);
    scrollLockUntilRef.current = performance.now() + 950;

    if (!prefersReducedMotion()) {
      gsap.fromTo(
        event.currentTarget,
        { scale: 0.93 },
        {
          scale: 1,
          duration: 0.3,
          ease: "back.out(2)",
          overwrite: "auto",
        },
      );
    }

    const target = rootRef.current?.querySelector<HTMLElement>(`#${sectionId}`);
    const targetY =
      sectionId === "overview" || !target
        ? 0
        : Math.max(0, window.scrollY + target.getBoundingClientRect().top - 84);
    const travelDistance = Math.abs(targetY - window.scrollY);

    if (travelDistance < 280) {
      playSectionAnimation(sectionId, sectionId === "overview");
    }

    let completed = true;
    if (onScrollToY) {
      completed = await onScrollToY(targetY);
    } else if (sectionId === "overview") {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    } else if (target) {
      target.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    }

    if (scrollId !== tabScrollIdRef.current) {
      return;
    }

    scrollLockUntilRef.current = 0;
    if (completed && target) {
      target.focus({ preventScroll: true });
    }
    if (completed && travelDistance >= 280) {
      playSectionAnimation(sectionId, sectionId === "overview");
    }
  };

  const handleCopyCli = async () => {
    try {
      await navigator.clipboard.writeText(CLONE_SNIPPET);
      setCopiedCli(true);
      window.setTimeout(() => setCopiedCli(false), 1800);
    } catch {
      setCopiedCli(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen w-full overflow-x-clip bg-[#F5F7FB] text-[#141418]"
    >
      {/* Top Navigation Matching Centered Dark Pill + Outlined Studio Button */}
      <header className="sticky top-0 z-30 border-b-2 border-[#141418]/10 bg-[#F5F7FB]/88 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <a
            href="#overview"
            onClick={(event) => handleSelectTab(event, "overview")}
            className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5b43be]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#141418] bg-[#5b43be] text-white shadow-[2px_2px_0_#141418]">
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="hidden sm:block">
              <span className="font-dots block text-[18px] leading-none font-bold tracking-[0.02em] text-[#141418]">
                BriefReady
              </span>
              <span className="mt-0.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#434956]">
                MIT Open Source
              </span>
            </span>
          </a>

          <nav
            ref={navRef}
            aria-label="Landing sections"
            className="landing-pill-nav max-w-full overflow-x-auto"
          >
            {NAV_ITEMS.map((item) => {
              const id = item.href.slice(1);
              const isCurrent = activeSection === id;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={isCurrent ? "true" : undefined}
                  onClick={(event) => handleSelectTab(event, id)}
                  className="landing-pill-link shrink-0"
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onStartBlankAudit}
              className="studio-btn-trigger hidden sm:inline-block"
            >
              <span className="studio-btn-surface">
                <span>New Audit</span>
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenStudio}
              className="studio-btn-trigger"
            >
              <span data-variant="primary" className="studio-btn-surface">
                <span>Open Studio</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1380px] px-4 pt-8 pb-20 sm:px-8 lg:pt-12">
        {/* Hero Composition */}
        <section
          id="overview"
          data-section
          tabIndex={-1}
          className="relative grid items-center gap-10 pb-16 focus:outline-none lg:grid-cols-12 lg:gap-8 lg:pb-24"
        >
          {/* Architectural drafting coordinate axes behind hero canvas */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 520"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full text-[#141418]"
          >
            <g stroke="currentColor" strokeOpacity="0.065" strokeWidth="1">
              <line x1="180" y1="0" x2="180" y2="520" />
              <line x1="560" y1="0" x2="560" y2="520" />
              <line x1="920" y1="0" x2="920" y2="520" />
              <line x1="0" y1="110" x2="1200" y2="110" />
              <line x1="0" y1="340" x2="1200" y2="340" />
            </g>
            <g fill="currentColor" fillOpacity="0.18">
              <circle cx="180" cy="110" r="3" />
              <circle cx="560" cy="110" r="3" />
              <circle cx="920" cy="110" r="3" />
              <circle cx="180" cy="340" r="3" />
              <circle cx="560" cy="340" r="3" />
              <circle cx="920" cy="340" r="3" />
            </g>
          </svg>
          {/* Left Hero Manifesto Column */}
          <div className="relative z-10 lg:col-span-6">
            <div
              data-landing-hero
              className="studio-chip mb-5 bg-[#c8dbfe] text-[#141418]"
            >
              <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ZERO LOGIN • LOCAL-FIRST • OPEN SOURCE</span>
            </div>

            <div data-landing-hero>
              <span className="block text-xl font-bold tracking-[0.14em] text-[#434956] uppercase sm:text-2xl">
                LOCAL STUDIO
              </span>
              <h1 className="font-dots mt-1 text-5xl leading-[0.98] font-bold tracking-[0.02em] text-[#141418] sm:text-7xl lg:text-[5rem]">
                BriefReady
              </h1>
            </div>

            <p
              data-landing-hero
              className="mt-5 max-w-xl text-[15px] leading-relaxed text-[#434956] sm:text-base"
            >
              An open-source Quote-or-Block audit engine built for developers
              and independent studios. Feed raw WhatsApp threads, client
              emails, or local voice notes—verify verbatim spans, score
              Decision Debt, and ship clean scope specs with zero sign-up.
            </p>

            <div
              data-landing-hero
              className="mt-7 flex flex-wrap items-center gap-3.5"
            >
              <DotArrowButton
                label="Launch Studio"
                size="lg"
                onClick={onOpenStudio}
              />

              <button
                type="button"
                onClick={onStartBlankAudit}
                className="studio-btn-trigger"
              >
                <span className="studio-btn-surface px-5 py-2.5 text-[13px]">
                  <Terminal className="h-4 w-4 text-[#5b43be]" aria-hidden="true" />
                  <span>Start Blank Audit</span>
                </span>
              </button>
            </div>

            <div
              data-landing-hero
              className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11.5px] font-medium text-[#434956]"
            >
              <span>No account required</span>
              <span aria-hidden="true">•</span>
              <span>Runs offline on localhost:8000</span>
              {projectCount > 0 && (
                <>
                  <span aria-hidden="true">•</span>
                  <span className="font-semibold text-[#141418]">
                    {projectCount} saved local{" "}
                    {projectCount === 1 ? "brief" : "briefs"} ({avgHealth}% avg
                    health)
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right Staggered Botanical Bloom + Interactive Callout Collage */}
          <div className="relative min-h-[430px] sm:min-h-[470px] lg:col-span-6">
            <BloomingArtwork replayKey={bloomReplayKey} />

            {/* Staggered Card 1: Top Right Pill Callout */}
            <div
              data-landing-callout
              className="relative z-10 flex justify-end"
            >
              <button
                type="button"
                onClick={onOpenStudio}
                className="landing-callout-card flex max-w-md items-center gap-3.5 rounded-full bg-white/95 p-2 pr-5 text-left backdrop-blur-xs"
              >
                <span className="shrink-0 rounded-full border-2 border-[#141418] bg-[#c8dbfe] px-4 py-2 text-xs font-bold text-[#141418]">
                  Explore Briefs
                </span>
                <span className="text-[12.5px] leading-snug font-medium text-[#434956]">
                  Discover verified briefs, risk scores &amp; client clarity in seconds.
                </span>
              </button>
            </div>

            {/* Staggered Card 2: Mid Left Callout with Rotating Circular Arrow */}
            <div
              data-landing-callout
              className="relative z-10 mt-14 flex justify-start sm:ml-2 lg:mt-20"
            >
              <button
                type="button"
                onClick={onStartBlankAudit}
                className="landing-callout-card relative max-w-[255px] rounded-2xl bg-white/95 p-4 pr-11 text-left backdrop-blur-xs"
              >
                <span
                  aria-hidden="true"
                  className="brief-card-arrow absolute -top-3 -right-3 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#141418] bg-[#c8dbfe]"
                >
                  <ArrowRight className="h-4 w-4 text-[#141418]" />
                </span>
                <p className="text-[13px] leading-snug font-semibold text-[#141418]">
                  Built for curious developer minds who verify exact spans before shipping.
                </p>
              </button>
            </div>

            {/* Staggered Card 3: Bottom Right Feature Card */}
            <div
              data-landing-callout
              className="relative z-10 mt-10 flex justify-end lg:mt-12"
            >
              <div className="landing-callout-card w-full max-w-[250px] rounded-2xl bg-[#F6F4FF]/95 p-5 backdrop-blur-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="studio-chip bg-white text-[#5b43be]">
                    Quote-or-Block
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#141418]">
                    v1.0
                  </span>
                </div>
                <h2 className="font-dots mt-3 text-[20px] leading-tight font-bold text-[#141418]">
                  Made to ship cleanly
                </h2>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#434956]">
                  Skip vague requirements. Turn raw chats and audio into locked engineering scope.
                </p>
                <div
                  aria-hidden="true"
                  className="mt-3.5 flex items-center justify-between gap-1 rounded-full border-2 border-[#141418] bg-[#c8dbfe] px-2.5 py-1.5 shadow-[2px_2px_0_#5b43be]"
                >
                  {Array.from({ length: 10 }, (_, idx) => {
                    const active = idx < 8;
                    return (
                      <span
                        key={idx}
                        data-landing-dot={active ? "active" : "idle"}
                        className={`h-2 w-2 rounded-full ${
                          active
                            ? "bg-[#141418]"
                            : "border border-[#141418]/35 bg-white/80"
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Local Pipeline Cards */}
        <section
          id="pipeline"
          data-section
          tabIndex={-1}
          className="scroll-mt-24 py-12 focus:outline-none"
        >
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div data-tab-reveal>
              <div className="font-mono text-[11.5px] font-bold tracking-[0.16em] text-[#5b43be] uppercase">
                01 / THE ENGINE
              </div>
              <h2 className="font-dots mt-1 text-3xl font-bold text-[#141418] sm:text-4xl">
                Zero black-box magic
              </h2>
            </div>
            <p data-tab-reveal className="max-w-md text-[13.5px] text-[#434956]">
              Every parser stage runs on your machine—so client NDA threads and
              voice notes never leave your network.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {PIPELINE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.step}
                  data-tab-reveal
                  className="brief-card-trigger h-full"
                  onClick={onStartBlankAudit}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onStartBlankAudit();
                    }
                  }}
                >
                  <div className="brief-card-surface h-full justify-between p-1.5">
                    <div
                      className={`flex h-32 flex-col justify-between rounded-[10px] p-4 ${card.tintClass}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-dots text-2xl font-bold text-[#141418]">
                          {card.step}
                        </span>
                        <span className={`studio-chip ${card.tagClass}`}>
                          {card.tag}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-bold text-[#141418]">
                        <Icon className="h-4 w-4 text-[#5b43be]" aria-hidden="true" />
                        <span>Local deterministic pass</span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-4 px-3 py-4">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-[17px] leading-snug font-bold tracking-tight text-[#141418]">
                            {card.title}
                          </h3>
                          <span className="brief-card-arrow shrink-0" aria-hidden="true">
                            <ArrowRight className="h-4 w-4" />
                          </span>
                        </div>
                        <p className="mt-2 text-[13px] leading-relaxed text-[#434956]">
                          {card.copy}
                        </p>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Section 3: Live Quote-or-Block Example Preview */}
        <section
          id="firewall"
          data-section
          tabIndex={-1}
          className="scroll-mt-24 py-12 focus:outline-none"
        >
          <div className="pr-3.5 pb-4">
            <div data-tab-reveal className="studio-framed-panel p-5 sm:p-7">
              <div
                data-tab-reveal
                className="mb-6 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="font-mono text-[11.5px] font-bold tracking-[0.16em] text-[#5b43be] uppercase">
                    02 / SCOPE FIREWALL PREVIEW
                  </div>
                  <h2 className="font-dots mt-1 text-2xl font-bold text-[#141418] sm:text-3xl">
                    Catch hidden scope creep early
                  </h2>
                </div>
                <DotArrowButton
                  label="Try Live Audit"
                  size="md"
                  onClick={onStartBlankAudit}
                />
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                {/* Raw Client Input Example */}
                <div
                  data-tab-reveal
                  className="rounded-xl border-2 border-[#141418] bg-[#FAFBFD] p-4 shadow-[4px_4px_0_#141418]"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="studio-chip bg-white text-[#141418]">
                      Raw Client Thread + Voice Note
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#6C7382]">
                      chars 0–214
                    </span>
                  </div>
                  <div className="rounded-lg border-2 border-[#141418] bg-white p-3.5 font-mono text-[12px] leading-relaxed text-[#141418]">
                    <div>
                      <span className="text-[#6C7382]">[11:18, 29/12] Rohan:</span>{" "}
                      Need an e-commerce store with{" "}
                      <mark className="rounded bg-emerald-100 px-1 py-0.5 font-semibold text-emerald-950">
                        Home, Shop, Cart &amp; Razorpay
                      </mark>
                      .
                    </div>
                    <div className="mt-2">
                      <span className="text-[#6C7382]">[11:21, 29/12] Rohan:</span>{" "}
                      Launch by{" "}
                      <mark className="rounded bg-rose-100 px-1 py-0.5 font-semibold text-rose-950">
                        Friday plz, later next month maybe
                      </mark>
                      , budget tight (~25k).
                    </div>
                  </div>
                </div>

                {/* Output Firewall Preview */}
                <div
                  data-tab-reveal
                  className="rounded-xl border-2 border-[#141418] bg-[#F6F4FF] p-4 shadow-[4px_4px_0_#141418]"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span
                      data-tone="danger"
                      className="studio-status-pill !py-1 !text-[11.5px]"
                    >
                      <span className="h-2 w-2 rounded-full border border-[#141418] bg-rose-500" />
                      Health 34% / Debt 66
                    </span>
                    <span className="studio-chip bg-rose-100 text-rose-950">
                      1 Conflict • 2 Missing Specs
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div
                      data-tab-reveal
                      className="rounded-xl border-2 border-[#141418] bg-white p-3 shadow-[2px_2px_0_#141418]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="studio-chip bg-rose-100 text-rose-950">
                          Conflict Detected
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#5b43be]">
                          Span [89:123]
                        </span>
                      </div>
                      <p className="mt-2 text-[13px] font-semibold text-[#141418]">
                        Launch deadline conflicts (&quot;by Friday&quot; vs &quot;next month&quot;).
                      </p>
                    </div>

                    <div
                      data-tab-reveal
                      className="rounded-xl border-2 border-[#141418] bg-white p-3 shadow-[2px_2px_0_#141418]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="studio-chip bg-emerald-100 text-emerald-950">
                          Confirmed Deliverable
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#5b43be]">
                          Span [56:81]
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] font-semibold text-[#141418]">
                        Storefront pages + cart + Razorpay checkout integration.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Open-Source Developer Manifesto & Final Launch CTA */}
        <section
          id="open-source"
          data-section
          tabIndex={-1}
          className="scroll-mt-24 pt-12 focus:outline-none"
        >
          <div
            data-tab-reveal
            className="rounded-2xl border-2 border-[#141418] bg-white p-6 shadow-[6px_6px_0_#141418] sm:p-9"
          >
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div data-tab-reveal className="lg:col-span-7">
                <div className="studio-chip mb-4 bg-[#c8dbfe] text-[#141418]">
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>BUILT FOR DEVELOPERS • NO CLOUD GATEKEEPING</span>
                </div>
                <h2 className="font-dots text-3xl leading-tight font-bold text-[#141418] sm:text-4xl">
                  No Login. No API Tax. Fork It &amp; Ship.
                </h2>
                <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-[#434956]">
                  Full transparent source: inspect every spaCy rule, tune Decision
                  Debt weights, swap Whisper models, or plug it straight into
                  your studio workflow.
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                  {STACK_CHIPS.map((label) => (
                    <span
                      key={label}
                      data-tab-reveal
                      className="studio-chip bg-[#FAFBFD] text-[#141418]"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-4 lg:col-span-5">
                <div
                  data-tab-reveal
                  className="rounded-xl border-2 border-[#141418] bg-[#141418] p-4 text-white shadow-[4px_4px_0_#5b43be]"
                >
                  <div className="mb-2 flex items-center justify-between text-[11px] font-mono text-white/70">
                    <span>local-quickstart.sh</span>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyCli();
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-white/25 px-2.5 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/15"
                    >
                      {copiedCli ? (
                        <>
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="overflow-x-auto font-mono text-[11.5px] leading-relaxed text-[#c8dbfe]">
                    <code>{CLONE_SNIPPET}</code>
                  </pre>
                </div>

                <div
                  data-tab-reveal
                  className="flex flex-wrap items-center gap-3"
                >
                  <DotArrowButton
                    label="Open BriefReady"
                    size="lg"
                    onClick={onOpenStudio}
                  />
                  <button
                    type="button"
                    onClick={onStartBlankAudit}
                    className="studio-btn-trigger"
                  >
                    <span className="studio-btn-surface px-4 py-2.5">
                      <span>Blank Workspace</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t-2 border-[#141418]/10 pt-6 font-mono text-xs text-[#434956]">
            <span>BriefReady • Open-Source Quote-or-Block Studio</span>
            <span>MIT License • Runs locally with zero telemetry</span>
          </footer>
        </section>
      </main>
    </div>
  );
}
