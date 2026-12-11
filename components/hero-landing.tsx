"use client"

import { ArrowUpRight, Terminal } from "lucide-react"
import AsteroidBeltPlanet from "@/components/ui/asteroid-belt-planet"

interface HeroLandingProps {
  onLaunch: () => void
  onOpenAuth: () => void
  userLabel?: string | null
}

export function HeroLanding({ onLaunch, onOpenAuth, userLabel }: HeroLandingProps) {
  return (
    <div className="relative w-full">
      <AsteroidBeltPlanet
        height="100svh"
        params={{
          ink: "#f2f0ea",
          background: "#000000",
          stipple: "dither",
          levels: 4,
          center: [0.66, 0.47],
        }}
      >
        <div className="pointer-events-none flex h-full flex-col justify-between p-6 sm:p-10 md:p-14">
          {/* Top Bar */}
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-block h-2 w-2 rounded-full bg-[#f2f0ea] animate-pulse" />
              <span className="font-mono text-[11px] uppercase tracking-[0.28em] text-[#f2f0ea]/80">
                CHRISTOPHER // DISTRIBUTED 4B CLUSTER
              </span>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                onClick={onOpenAuth}
                className="border border-[#f2f0ea]/20 bg-black/60 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#f2f0ea]/80 backdrop-blur-sm transition hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
              >
                {userLabel ? userLabel : "Sign In"}
              </button>
              <button
                onClick={onLaunch}
                className="hidden items-center gap-1.5 border border-[#f2f0ea]/40 bg-[#f2f0ea] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-black transition hover:bg-transparent hover:text-[#f2f0ea] sm:inline-flex"
              >
                Launch
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>

          {/* Bottom-Left Hero Copy */}
          <div className="max-w-xl">
            <p
              data-shatter
              className="w-fit font-mono text-[11px] uppercase tracking-[0.3em] text-[#f2f0ea]/55"
            >
              Distributed Inference Engine
            </p>
            <h1
              data-shatter
              className="mt-3 w-fit max-w-[14ch] font-mono text-4xl font-light leading-[1.06] tracking-tight text-[#f2f0ea] sm:text-6xl"
            >
              Code with its own gravity.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#f2f0ea]/60">
              Load-balanced 4B DeepSeek nodes, real-time SSE streaming, collapsible reasoning traces, and optional web context.
            </p>

            <div className="pointer-events-auto mt-8 flex flex-wrap items-center gap-3">
              <button
                onClick={onLaunch}
                className="inline-flex items-center gap-2 border border-[#f2f0ea] bg-[#f2f0ea] px-6 py-3 font-mono text-xs uppercase tracking-[0.22em] text-black transition hover:bg-black/70 hover:text-[#f2f0ea]"
              >
                <Terminal className="h-4 w-4" />
                Open Terminal
              </button>
              <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#f2f0ea]/40">
                Drag rocks · Throw at title
              </span>
            </div>
          </div>
        </div>
      </AsteroidBeltPlanet>
    </div>
  )
}
