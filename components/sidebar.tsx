"use client"

import { MessageSquare, Plus, Trash2, LogIn, LogOut, Orbit, X } from "lucide-react"
import type { ChatSession } from "@/types/chat"

interface SidebarProps {
  sessions: ChatSession[]
  activeId: string | null
  onSelect: (id: string) => void
  onNewChat: () => void
  onDelete: (id: string) => void
  onGoHome: () => void
  onOpenAuth: () => void
  onSignOut: () => void
  userLabel: string | null
  isOpen: boolean
  onClose: () => void
}

export function Sidebar({
  sessions,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
  onGoHome,
  onOpenAuth,
  onSignOut,
  userLabel,
  isOpen,
  onClose,
}: SidebarProps) {
  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/75 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-[#f2f0ea]/12 bg-[#050505] transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#f2f0ea]/12 px-4 py-3.5">
          <button
            onClick={onGoHome}
            className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.24em] text-[#f2f0ea] transition hover:opacity-75"
          >
            <Orbit className="h-4 w-4" />
            CHRISTOPHER
          </button>
          <button
            onClick={onClose}
            className="p-1 text-[#f2f0ea]/60 hover:text-[#f2f0ea] lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* New Chat Button */}
        <div className="p-3">
          <button
            onClick={() => {
              onNewChat()
              onClose()
            }}
            className="flex w-full items-center justify-center gap-2 border border-[#f2f0ea]/25 bg-[#0e0e0e] px-3 py-2.5 font-mono text-xs uppercase tracking-[0.2em] text-[#f2f0ea] transition hover:border-[#f2f0ea] hover:bg-[#f2f0ea] hover:text-black"
          >
            <Plus className="h-3.5 w-3.5" />
            New Chat
          </button>
        </div>

        {/* Session List */}
        <div className="flex-1 overflow-y-auto px-3 pb-3">
          <p className="mb-2 px-1 font-mono text-[10px] uppercase tracking-[0.24em] text-[#f2f0ea]/35">
            History
          </p>
          {sessions.length === 0 ? (
            <p className="px-1 py-4 font-mono text-xs text-[#f2f0ea]/35">No sessions yet.</p>
          ) : (
            <ul className="space-y-1">
              {sessions.map((s) => {
                const active = s.id === activeId
                return (
                  <li key={s.id} className="group relative flex items-center">
                    <button
                      onClick={() => {
                        onSelect(s.id)
                        onClose()
                      }}
                      className={`flex w-full items-center gap-2.5 truncate border px-2.5 py-2 pr-8 text-left text-xs transition ${
                        active
                          ? "border-[#f2f0ea]/30 bg-[#141414] text-[#f2f0ea]"
                          : "border-transparent text-[#f2f0ea]/60 hover:border-[#f2f0ea]/12 hover:bg-[#0d0d0d] hover:text-[#f2f0ea]"
                      }`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-60" />
                      <span className="truncate">{s.title || "Untitled Session"}</span>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onDelete(s.id)
                      }}
                      className="absolute right-2 p-1 text-[#f2f0ea]/35 opacity-0 transition hover:text-[#f2f0ea] group-hover:opacity-100"
                      aria-label="Delete session"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Account Footer */}
        <div className="border-t border-[#f2f0ea]/12 p-3">
          {userLabel ? (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-mono text-[11px] text-[#f2f0ea]/70">{userLabel}</span>
              <button
                onClick={onSignOut}
                className="inline-flex items-center gap-1 border border-[#f2f0ea]/15 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#f2f0ea]/60 transition hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
              >
                <LogOut className="h-3 w-3" />
                Out
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="flex w-full items-center justify-center gap-2 border border-[#f2f0ea]/15 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#f2f0ea]/70 transition hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In / Sync
            </button>
          )}
        </div>
      </aside>
    </>
  )
}
