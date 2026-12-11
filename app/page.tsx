"use client"

import * as React from "react"
import { HeroLanding } from "@/components/hero-landing"
import { ChatWorkspace } from "@/components/chat-workspace"
import { AuthModal } from "@/components/auth-modal"
import {
  auth,
  onAuthStateChanged,
  signOut,
  fetchUserSessions,
  persistSession,
  removeSession,
  type User,
} from "@/lib/firebase"
import type { ChatSession } from "@/types/chat"

export default function HomePage() {
  const [view, setView] = React.useState<"hero" | "chat">("hero")
  const [transitioning, setTransitioning] = React.useState(false)
  const [user, setUser] = React.useState<User | null>(null)
  const [authOpen, setAuthOpen] = React.useState(false)
  const [sessions, setSessions] = React.useState<ChatSession[]>([])
  const [activeId, setActiveId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!auth) {
      fetchUserSessions(null).then((list) => {
        setSessions(list)
        if (list.length > 0) setActiveId(list[0].id)
      })
      return
    }
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u)
      const list = await fetchUserSessions(u?.uid ?? null)
      setSessions(list)
      setActiveId((prev) => prev ?? list[0]?.id ?? null)
    })
    return () => unsub()
  }, [])

  const activeSession = React.useMemo(
    () => sessions.find((s) => s.id === activeId) ?? null,
    [sessions, activeId]
  )

  const switchView = (target: "hero" | "chat") => {
    setTransitioning(true)
    setTimeout(() => {
      setView(target)
      setTransitioning(false)
    }, 220)
  }

  const handleNewSession = () => {
    const fresh: ChatSession = {
      id: crypto.randomUUID(),
      title: "New Session",
      messages: [],
      updatedAt: Date.now(),
    }
    setSessions((prev) => [fresh, ...prev])
    setActiveId(fresh.id)
  }

  const handleUpdateSession = React.useCallback(
    (updated: ChatSession, persist = true) => {
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === updated.id)
        const next = exists
          ? prev.map((s) => (s.id === updated.id ? updated : s))
          : [updated, ...prev]
        return [...next].sort((a, b) => b.updatedAt - a.updatedAt)
      })
      setActiveId(updated.id)
      if (persist) {
        persistSession(user?.uid ?? null, updated)
      }
    },
    [user?.uid]
  )

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id)
      if (activeId === id) setActiveId(next[0]?.id ?? null)
      return next
    })
    removeSession(user?.uid ?? null, id)
  }

  const handleSignOut = async () => {
    if (auth) await signOut(auth)
  }

  const userLabel = user ? (user.isAnonymous ? "Guest" : user.email ?? "Signed In") : null

  return (
    <div
      className={`min-h-[100svh] bg-[#000000] transition-opacity duration-200 ${
        transitioning ? "opacity-0" : "opacity-100"
      }`}
    >
      {view === "hero" ? (
        <HeroLanding
          onLaunch={() => switchView("chat")}
          onOpenAuth={() => setAuthOpen(true)}
          userLabel={userLabel}
        />
      ) : (
        <ChatWorkspace
          sessions={sessions}
          activeSession={activeSession}
          onSelectSession={setActiveId}
          onNewSession={handleNewSession}
          onDeleteSession={handleDeleteSession}
          onUpdateSession={handleUpdateSession}
          onGoHome={() => switchView("hero")}
          onOpenAuth={() => setAuthOpen(true)}
          onSignOut={handleSignOut}
          userLabel={userLabel}
        />
      )}

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  )
}
