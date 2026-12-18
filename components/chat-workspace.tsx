"use client"

import * as React from "react"
import { ArrowUp, Globe, Menu, Play, RotateCcw, Square, AlertTriangle } from "lucide-react"
import { Sidebar } from "@/components/sidebar"
import { MessageBubble } from "@/components/message-bubble"
import type { ChatMessage, ChatSession } from "@/types/chat"

interface ChatWorkspaceProps {
  sessions: ChatSession[]
  activeSession: ChatSession | null
  onSelectSession: (id: string) => void
  onNewSession: () => void
  onDeleteSession: (id: string) => void
  onUpdateSession: (session: ChatSession, persist?: boolean) => void
  onGoHome: () => void
  onOpenAuth: () => void
  onSignOut: () => void
  userLabel: string | null
}

const STARTER_PROMPTS = [
  "Write a Rust Axum REST endpoint returning JSON",
  "Debug a React useEffect infinite re-render loop",
  "Explain JWT refresh token rotation in 5 bullets",
  "Build a TypeScript debounce hook",
]

function looksIncomplete(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  const fences = (trimmed.match(/```/g) || []).length
  if (fences % 2 !== 0) return true
  const lower = trimmed.toLowerCase()
  if (
    (lower.includes("<!doctype html") || lower.includes("<html")) &&
    !lower.includes("</html>")
  ) {
    return true
  }
  return false
}

function cleanContinuation(base: string, incoming: string): string {
  let text = incoming
  const insideFence = (base.match(/```/g) || []).length % 2 !== 0
  if (insideFence) {
    text = text.replace(/^\s*```[a-zA-Z0-9_-]*\r?\n/, "")
  }

  const maxCheck = Math.min(120, base.length, text.length)
  for (let len = maxCheck; len >= 12; len--) {
    if (base.endsWith(text.slice(0, len))) {
      text = text.slice(len)
      break
    }
  }

  return text
}

export function ChatWorkspace({
  sessions,
  activeSession,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  onUpdateSession,
  onGoHome,
  onOpenAuth,
  onSignOut,
  userLabel,
}: ChatWorkspaceProps) {
  const [input, setInput] = React.useState("")
  const [webSearch, setWebSearch] = React.useState(false)
  const [isStreaming, setIsStreaming] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const [truncatedMsgId, setTruncatedMsgId] = React.useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = React.useState(false)

  const abortRef = React.useRef<AbortController null |>(null)
  const bottomRef = React.useRef<HTMLDivElement null |>(null)
  const textareaRef = React.useRef<HTMLTextAreaElement null |>(null)

  const messages = activeSession?.messages ?? []
  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : undefined

  const showContinueBanner =
    !isStreaming &&
    lastMessage?.role === "assistant" &&
    lastMessage.content.trim().length > 0 &&
    (truncatedMsgId === lastMessage.id || looksIncomplete(lastMessage.content))

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: isStreaming ? "auto" : "smooth" })
  }, [messages.length, lastMessage?.content, isStreaming, showContinueBanner])

  const stopGeneration = () => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsStreaming(false)
  }

  const streamIntoAssistant = async ({
    initialSession,
    fallbackSessionOnEmpty,
    assistantId,
    apiMessages,
    baseContent,
    isContinue = false,
  }: {
    initialSession: ChatSession
    fallbackSessionOnEmpty: ChatSession
    assistantId: string
    apiMessages: Array<{ role: string; content: string }>
    baseContent: string
    isContinue?: boolean
  }) => {
    let currentSession: ChatSession = initialSession

    if (!isContinue) {
      onUpdateSession(currentSession, true)
    }

    setIsStreaming(true)
    setErrorMsg(null)
    setTruncatedMsgId(null)

    const controller = new AbortController()
    abortRef.current = controller

    let deltaAccumulated = ""
    let reasoningOpen = false
    let finishReason: string | null = null
    let receivedDone = false

    const buildMerged = () => {
      if (!baseContent) return deltaAccumulated
      return baseContent + cleanContinuation(baseContent, deltaAccumulated)
    }

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: apiMessages,
          webSearch: isContinue ? false : webSearch,
        }),
        signal: controller.signal,
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        const fallback =
          res.status === 503
            ? "All AI nodes are currently busy. Please retry shortly."
            : `Node request failed (${res.status})`
        if (!isContinue) {
          onUpdateSession(fallbackSessionOnEmpty, true)
        } else {
          setTruncatedMsgId(assistantId)
        }
        throw new Error(errData.error || fallback)
      }

      const reader = res.body?.getReader()
      if (!reader) throw new Error("Readable stream unavailable.")

      const decoder = new TextDecoder()
      let buffer = ""

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split("\n")
        buffer = lines.pop() ?? ""

        for (const rawLine of lines) {
          const line = rawLine.trim()
          if (!line.startsWith("data:")) continue
          const payload = line.slice(5).trim()
          if (!payload) continue
          if (payload === "[DONE]") {
            receivedDone = true
            continue
          }

          try {
            const parsed = JSON.parse(payload)
            const choice = parsed?.choices?.[0]
            const delta = choice?.delta

            if (typeof choice?.finish_reason === "string" && choice.finish_reason) {
              finishReason = choice.finish_reason
            }

            if (
              typeof delta?.reasoning_content === "string" &&
              delta.reasoning_content.length > 0
            ) {
              if (!reasoningOpen) {
                deltaAccumulated += "<think>"
                reasoningOpen = true
              }
              deltaAccumulated += delta.reasoning_content
            }

            if (typeof delta?.content === "string" && delta.content.length > 0) {
              if (reasoningOpen) {
                deltaAccumulated += "</think>\n"
                reasoningOpen = false
              }
              deltaAccumulated += delta.content
            }

            if (deltaAccumulated.length > 0) {
              const merged = buildMerged()
              currentSession = {
                ...currentSession,
                updatedAt: Date.now(),
                messages: currentSession.messages.map((m) =>
                  m.id === assistantId ? { ...m, content: merged } : m
                ),
              }
              onUpdateSession(currentSession, false)
            }
          } catch {
            // ignore partial JSON chunks
          }
        }
      }

      if (reasoningOpen) {
        deltaAccumulated += "</think>"
      }

      if (deltaAccumulated.trim().length === 0) {
        if (!isContinue) {
          onUpdateSession(fallbackSessionOnEmpty, true)
          setErrorMsg("No response received before timeout. Please retry.")
        } else {
          setTruncatedMsgId(assistantId)
          setErrorMsg("Continuation timed out. Click Continue to try again.")
        }
        return
      }

      const finalMerged = buildMerged()
      currentSession = {
        ...currentSession,
        updatedAt: Date.now(),
        messages: currentSession.messages.map((m) =>
          m.id === assistantId ? { ...m, content: finalMerged } : m
        ),
      }
      onUpdateSession(currentSession, true)

      const wasCutOff =
        finishReason === "length" || !receivedDone || looksIncomplete(finalMerged)

      setTruncatedMsgId(wasCutOff ? assistantId : null)
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        const partial = buildMerged()
        if (partial.trim().length > 0) {
          currentSession = {
            ...currentSession,
            updatedAt: Date.now(),
            messages: currentSession.messages.map((m) =>
              m.id === assistantId ? { ...m, content: partial } : m
            ),
          }
          onUpdateSession(currentSession, true)
          setTruncatedMsgId(assistantId)
        } else if (!isContinue) {
          onUpdateSession(fallbackSessionOnEmpty, true)
        }
      } else {
        const partial = buildMerged()
        if (partial.trim().length > 0) {
          currentSession = {
            ...currentSession,
            updatedAt: Date.now(),
            messages: currentSession.messages.map((m) =>
              m.id === assistantId ? { ...m, content: partial } : m
            ),
          }
          onUpdateSession(currentSession, true)
          setTruncatedMsgId(assistantId)
          if (deltaAccumulated.trim().length === 0) {
            setErrorMsg(err instanceof Error ? err.message : "Stream interrupted.")
          }
        } else {
          if (!isContinue) {
            onUpdateSession(fallbackSessionOnEmpty, true)
          }
          setErrorMsg(err instanceof Error ? err.message : "Failed to connect to AI cluster.")
        }
      }
    } finally {
      setIsStreaming(false)
      abortRef.current = null
    }
  }

  const streamForHistory = async (
    baseSession: ChatSession,
    historyWithUser: ChatMessage[]
  ) => {
    const assistantId = crypto.randomUUID()
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
    }

    const initialSession: ChatSession = {
      ...baseSession,
      messages: [...historyWithUser, assistantMessage],
      updatedAt: Date.now(),
    }

    const fallbackSessionOnEmpty: ChatSession = {
      ...baseSession,
      messages: historyWithUser,
      updatedAt: Date.now(),
    }

    const apiMessages = historyWithUser.map((m) => ({
      role: m.role,
      content: m.content,
    }))

    await streamIntoAssistant({
      initialSession,
      fallbackSessionOnEmpty,
      assistantId,
      apiMessages,
      baseContent: "",
      isContinue: false,
    })
  }

  const handleContinue = async () => {
    if (!activeSession || isStreaming) return
    const targetMsg =
      activeSession.messages.length > 0
        ? activeSession.messages[activeSession.messages.length - 1]
        : undefined
    if (!targetMsg || targetMsg.role !== "assistant" || !targetMsg.content.trim()) return

    let originalUserPrompt = ""
    for (let i = activeSession.messages.length - 2; i >= 0; i--) {
      if (activeSession.messages[i].role === "user") {
        originalUserPrompt = activeSession.messages[i].content
        break
      }
    }

    const baseContent = targetMsg.content
    const tail = baseContent.slice(-1400)
    const insideFence = (baseContent.match(/```/g) || []).length % 2 !== 0
    const isHtml = /<!doctype html|<html/i.test(baseContent)

    const continuationInstruction = [
      originalUserPrompt ? `Original request: ${originalUserPrompt.slice(0, 1000)}` : "",
      "Your previous output was cut off due to token output limits. Here is the exact end of what you already generated:",
      "<<<END_OF_PREVIOUS_OUTPUT>>>",
      tail,
      "<<<CONTINUE_IMMEDIATELY_HERE>>>",
      insideFence
        ? `Continue generating immediately from the exact next character after <<<CONTINUE_IMMEDIATELY_HERE>>>. Do NOT repeat any lines already written, do NOT add intro text, do NOT open a new markdown code fence, and finish all remaining code cleanly${
            isHtml ? " through </html>" : ""
          } then close the code fence.`
        : "Continue generating immediately from the exact next character after <<<CONTINUE_IMMEDIATELY_HERE>>>. Do NOT repeat any already written text and finish cleanly.",
    ]
      .filter(Boolean)
      .join("\n")

    await streamIntoAssistant({
      initialSession: activeSession,
      fallbackSessionOnEmpty: activeSession,
      assistantId: targetMsg.id,
      apiMessages: [{ role: "user", content: continuationInstruction }],
      baseContent,
      isContinue: true,
    })
  }

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim()
    if (!text || isStreaming) return

    setErrorMsg(null)
    setTruncatedMsgId(null)
    if (!overrideText) {
      setInput("")
      if (textareaRef.current) textareaRef.current.style.height = "auto"
    }

    const baseSession: ChatSession = activeSession ?? {
      id: crypto.randomUUID(),
      title: text.slice(0, 42),
      messages: [],
      updatedAt: Date.now(),
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      createdAt: Date.now(),
    }

    const sessionWithTitle: ChatSession = {
      ...baseSession,
      title: baseSession.messages.length === 0 ? text.slice(0, 42) : baseSession.title,
    }

    await streamForHistory(sessionWithTitle, [...baseSession.messages, userMessage])
  }

  const handleRetry = () => {
    if (!activeSession || isStreaming) return
    const lastUserIdx = [...activeSession.messages]
      .reverse()
      .findIndex((m) => m.role === "user")
    if (lastUserIdx === -1) return
    const sliceEnd = activeSession.messages.length - lastUserIdx
    const historyUpToLastUser = activeSession.messages.slice(0, sliceEnd)
    streamForHistory(activeSession, historyUpToLastUser)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  return (
    <div className="flex h-[100svh] w-full overflow-hidden bg-[#000000] text-[#f2f0ea]">
      <Sidebar
        sessions={sessions}
        activeId={activeSession?.id ?? null}
        onSelect={(id) => {
          stopGeneration()
          setErrorMsg(null)
          setTruncatedMsgId(null)
          onSelectSession(id)
        }}
        onNewChat={() => {
          stopGeneration()
          setErrorMsg(null)
          setTruncatedMsgId(null)
          onNewSession()
        }}
        onDelete={onDeleteSession}
        onGoHome={onGoHome}
        onOpenAuth={onOpenAuth}
        onSignOut={onSignOut}
        userLabel={userLabel}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex items-center justify-between border-b border-[#f2f0ea]/12 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-1 text-[#f2f0ea]/70 hover:text-[#f2f0ea] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#f2f0ea]" />
              <span className="font-mono text-xs uppercase tracking-[0.22em] text-[#f2f0ea]/80">
                Christopher // 4B Cluster
              </span>
            </div>
          </div>

          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#f2f0ea]/40">
            {webSearch ? "WEB CONTEXT: ON" : "LOCAL MODEL"}
          </span>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6">
          <div className="mx-auto max-w-3xl">
            {messages.length === 0 ? (
              <div className="flex min-h-[65vh] flex-col items-center justify-center text-center">
                <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-[#f2f0ea]/45">
                  Terminal Ready
                </p>
                <h2 className="mt-3 font-mono text-2xl font-light tracking-tight sm:text-3xl">
                  What are we building?
                </h2>
                <div className="mt-8 grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => sendMessage(prompt)}
                      className="border border-[#f2f0ea]/14 bg-[#070707] p-3 text-left font-mono text-xs text-[#f2f0ea]/70 transition hover:border-[#f2f0ea]/45 hover:bg-[#111111] hover:text-[#f2f0ea]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#f2f0ea]/8 py-4">
                {messages.map((msg, idx) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    isStreaming={isStreaming && idx === messages.length - 1}
                  />
                ))}
              </div>
            )}

            {showContinueBanner && (
              <div className="my-4 flex flex-col gap-3 border border-[#f2f0ea]/25 bg-[#0a0a0a] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="h-1.5 w-1.5 shrink-0 bg-[#f2f0ea]" />
                  <span className="font-mono text-xs text-[#f2f0ea]/85">
                    Token output limit reached. Would you like to continue generating?
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleContinue}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 border border-[#f2f0ea] bg-[#f2f0ea] px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-black transition hover:bg-transparent hover:text-[#f2f0ea]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Continue
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="my-4 flex items-center justify-between gap-3 border border-red-500/40 bg-red-950/20 px-4 py-3 text-xs text-red-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="font-mono">{errorMsg}</span>
                </div>
                <button
                  onClick={handleRetry}
                  className="inline-flex shrink-0 items-center gap-1 border border-red-300/30 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider hover:bg-red-500/20"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Input Bar */}
        <div className="border-t border-[#f2f0ea]/12 bg-[#040404] p-3 sm:p-4">
          <div className="mx-auto max-w-3xl">
            <div className="border border-[#f2f0ea]/20 bg-[#0a0a0a] transition focus-within:border-[#f2f0ea]/50">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  e.target.style.height = "auto"
                  e.target.style.height = Math.min(e.target.scrollHeight, 180) + "px"
                }}
                onKeyDown={handleKeyDown}
                placeholder="Ask Christopher to write, debug, or architect code..."
                className="block max-h-44 w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-sm text-[#f2f0ea] placeholder-[#f2f0ea]/35 outline-none"
              />

              <div className="flex items-center justify-between px-3 pb-2.5 pt-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={webSearch}
                  onClick={() => setWebSearch((v) => !v)}
                  className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#f2f0ea]/70 transition hover:text-[#f2f0ea]"
                >
                  <span
                    className={`relative inline-flex h-4 w-7 items-center rounded-full border transition-colors ${
                      webSearch
                        ? "border-[#f2f0ea] bg-[#f2f0ea]"
                        : "border-[#f2f0ea]/25 bg-black"
                    }`}
                  >
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full transition-transform ${
                        webSearch
                          ? "translate-x-3.5 bg-black"
                          : "translate-x-0.5 bg-[#f2f0ea]/60"
                      }`}
                    />
                  </span>
                  <Globe className="h-3 w-3" />
                  <span>Web Search</span>
                </button>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={stopGeneration}
                    className="inline-flex items-center gap-1.5 border border-[#f2f0ea] bg-[#f2f0ea] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-black transition hover:bg-transparent hover:text-[#f2f0ea]"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendMessage()}
                    disabled={!input.trim()}
                    className="inline-flex h-8 w-8 items-center justify-center border border-[#f2f0ea] bg-[#f2f0ea] text-black transition hover:bg-transparent hover:text-[#f2f0ea] disabled:border-[#f2f0ea]/15 disabled:bg-transparent disabled:text-[#f2f0ea]/25"
                    aria-label="Send message"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
