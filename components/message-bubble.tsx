"use client"

import * as React from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import rehypeHighlight from "rehype-highlight"
import { Check, ChevronDown, ChevronRight, Copy, Cpu, User } from "lucide-react"
import type { ChatMessage } from "@/types/chat"

function parseThinkContent(
  raw: string,
  isStreaming: boolean
): { thinking: string; answer: string; isThinkingOpen: boolean } {
  const openIdx = raw.indexOf("<think>")
  if (openIdx === -1) {
    return { thinking: "", answer: raw, isThinkingOpen: false }
  }
  const closeIdx = raw.indexOf("</think>", openIdx + 7)
  if (closeIdx === -1) {
    const thinking = raw.slice(openIdx + 7).trim()
    const before = raw.slice(0, openIdx).trim()
    return { thinking, answer: before, isThinkingOpen: isStreaming }
  }
  const thinking = raw.slice(openIdx + 7, closeIdx).trim()
  const before = raw.slice(0, openIdx).trim()
  const after = raw.slice(closeIdx + 8).trim()
  const answer = [before, after].filter(Boolean).join("\n\n")
  return { thinking, answer, isThinkingOpen: false }
}

function extractTextFromNode(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(extractTextFromNode).join("")
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextFromNode(node.props.children)
  }
  return ""
}

function CodeBlock({
  className,
  children,
}: {
  className?: string
  children?: React.ReactNode
}) {
  const [copied, setCopied] = React.useState(false)
  const match = /language-([\w-]+)/.exec(className || "")
  const lang = match?.[1] || "code"
  const rawCode = React.useMemo(
    () => extractTextFromNode(children).replace(/\n$/, ""),
    [children]
  )

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="my-3 overflow-hidden border border-[#f2f0ea]/15 bg-[#050505]">
      <div className="flex items-center justify-between border-b border-[#f2f0ea]/10 bg-[#0d0d0d] px-3 py-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#f2f0ea]/50">
          {lang}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#f2f0ea]/65 transition hover:text-[#f2f0ea]"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-[#f2f0ea]/90">
        <code className={className}>{children}</code>
      </pre>
    </div>
  )
}

export function MessageBubble({
  message,
  isStreaming = false,
}: {
  message: ChatMessage
  isStreaming?: boolean
}) {
  const isUser = message.role === "user"
  const { thinking, answer, isThinkingOpen } = React.useMemo(
    () =>
      isUser
        ? { thinking: "", answer: message.content, isThinkingOpen: false }
        : parseThinkContent(message.content, isStreaming),
    [isUser, message.content, isStreaming]
  )
  const [showThink, setShowThink] = React.useState(false)

  React.useEffect(() => {
    if (isThinkingOpen) setShowThink(true)
  }, [isThinkingOpen])

  return (
    <div className={`flex w-full gap-3.5 py-5 ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-[#f2f0ea]/20 bg-[#0a0a0a]">
          <Cpu className={`h-3.5 w-3.5 text-[#f2f0ea]/80 ${isStreaming ? "animate-pulse" : ""}`} />
        </div>
      )}

      <div
        className={`max-w-[88%] sm:max-w-[80%] ${
          isUser ? "border border-[#f2f0ea]/20 bg-[#111111] px-4 py-3" : "min-w-0 flex-1"
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#f2f0ea]">
            {message.content}
          </p>
        ) : (
          <div className="space-y-2.5 text-sm leading-relaxed text-[#f2f0ea]/90">
            {thinking && (
              <div className="border border-[#f2f0ea]/14 bg-[#080808]">
                <button
                  type="button"
                  onClick={() => setShowThink((v) => !v)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left font-mono text-[11px] uppercase tracking-[0.2em] text-[#f2f0ea]/60 transition hover:text-[#f2f0ea]"
                >
                  {showThink ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  <span>{isThinkingOpen ? "Thinking..." : "Thought Process"}</span>
                </button>
                {showThink && (
                  <div className="border-t border-[#f2f0ea]/10 px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[#f2f0ea]/55">
                    {thinking}
                  </div>
                )}
              </div>
            )}

            {answer ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeHighlight]}
                components={{
                  pre: ({ children }) => <>{children}</>,
                  code({ className, children, ...props }) {
                    const isBlock =
                      Boolean(className) || extractTextFromNode(children).includes("\n")
                    if (isBlock) {
                      return <CodeBlock className={className}>{children}</CodeBlock>
                    }
                    return (
                      <code
                        className="border border-[#f2f0ea]/15 bg-[#121212] px-1.5 py-0.5 font-mono text-xs text-[#f2f0ea]"
                        {...props}
                      >
                        {children}
                      </code>
                    )
                  },
                  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
                  ul: ({ children }) => (
                    <ul className="mb-3 list-disc space-y-1 pl-5">{children}</ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="mb-3 list-decimal space-y-1 pl-5">{children}</ol>
                  ),
                  h1: ({ children }) => (
                    <h1 className="mb-2 mt-4 font-mono text-lg font-medium text-[#f2f0ea]">
                      {children}
                    </h1>
                  ),
                  h2: ({ children }) => (
                    <h2 className="mb-2 mt-3 font-mono text-base font-medium text-[#f2f0ea]">
                      {children}
                    </h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="mb-1.5 mt-3 font-mono text-sm font-medium text-[#f2f0ea]">
                      {children}
                    </h3>
                  ),
                  blockquote: ({ children }) => (
                    <blockquote className="my-3 border-l-2 border-[#f2f0ea]/30 pl-3 text-[#f2f0ea]/70">
                      {children}
                    </blockquote>
                  ),
                  table: ({ children }) => (
                    <div className="my-3 overflow-x-auto border border-[#f2f0ea]/14">
                      <table className="w-full border-collapse text-left text-xs">
                        {children}
                      </table>
                    </div>
                  ),
                  th: ({ children }) => (
                    <th className="border-b border-[#f2f0ea]/14 bg-[#0d0d0d] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#f2f0ea]/70">
                      {children}
                    </th>
                  ),
                  td: ({ children }) => (
                    <td className="border-b border-[#f2f0ea]/10 px-3 py-2">{children}</td>
                  ),
                  a: ({ href, children }) => (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-[#f2f0ea]/40 underline-offset-4 hover:decoration-[#f2f0ea]"
                    >
                      {children}
                    </a>
                  ),
                }}
              >
                {answer}
              </ReactMarkdown>
            ) : isStreaming && !thinking ? (
              <span className="inline-block h-4 w-2 animate-pulse bg-[#f2f0ea]/70" />
            ) : null}
          </div>
        )}
      </div>

      {isUser && (
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-[#f2f0ea]/20 bg-[#f2f0ea] text-black">
          <User className="h-3.5 w-3.5" />
        </div>
      )}
    </div>
  )
}
