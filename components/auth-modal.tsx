"use client"

import * as React from "react"
import { X } from "lucide-react"
import {
  auth,
  isFirebaseConfigured,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from "@/lib/firebase"

interface AuthModalProps {
  open: boolean
  onClose: () => void
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const [mode, setMode] = React.useState<"login" | "register">("login")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!auth) return
    setError(null)
    setLoading(true)
    try {
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, email, password)
      } else {
        await createUserWithEmailAndPassword(auth, email, password)
      }
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed.")
    } finally {
      setLoading(false)
    }
  }

  const handleGuest = async () => {
    if (!auth) {
      onClose()
      return
    }
    setError(null)
    setLoading(true)
    try {
      await signInAnonymously(auth)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Guest sign-in failed.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm border border-[#f2f0ea]/20 bg-[#080808] p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-xs uppercase tracking-[0.25em] text-[#f2f0ea]">
            {mode === "login" ? "Authenticate" : "Create Account"}
          </h2>
          <button onClick={onClose} className="text-[#f2f0ea]/60 hover:text-[#f2f0ea]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isFirebaseConfigured ? (
          <div className="mt-4 space-y-4">
            <p className="text-xs leading-relaxed text-[#f2f0ea]/65">
              Firebase environment keys are not configured yet in <code className="font-mono">.env.local</code>.
              Your chats are automatically saved in local browser storage for now.
            </p>
            <button
              onClick={onClose}
              className="w-full border border-[#f2f0ea] bg-[#f2f0ea] py-2.5 font-mono text-xs uppercase tracking-[0.2em] text-black"
            >
              Continue Locally
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.2em] text-[#f2f0ea]/50">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-[#f2f0ea]/20 bg-black px-3 py-2 text-sm text-[#f2f0ea] outline-none focus:border-[#f2f0ea]"
                placeholder="you@domain.com"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.2em] text-[#f2f0ea]/50">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-[#f2f0ea]/20 bg-black px-3 py-2 text-sm text-[#f2f0ea] outline-none focus:border-[#f2f0ea]"
                placeholder="••••••••"
              />
            </div>

            {error && <p className="font-mono text-xs text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full border border-[#f2f0ea] bg-[#f2f0ea] py-2.5 font-mono text-xs uppercase tracking-[0.2em] text-black transition hover:bg-transparent hover:text-[#f2f0ea] disabled:opacity-50"
            >
              {loading ? "Processing..." : mode === "login" ? "Sign In" : "Sign Up"}
            </button>

            <button
              type="button"
              onClick={handleGuest}
              disabled={loading}
              className="w-full border border-[#f2f0ea]/20 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#f2f0ea]/75 transition hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
            >
              Continue as Guest
            </button>

            <button
              type="button"
              onClick={() => setMode((m) => (m === "login" ? "register" : "login"))}
              className="w-full pt-1 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-[#f2f0ea]/50 hover:text-[#f2f0ea]"
            >
              {mode === "login" ? "Need an account? Sign up" : "Already have an account? Sign in"}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
