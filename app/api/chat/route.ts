export const runtime = "edge"
export const preferredRegion = "iad1"

const hfHost = ["louissz-christopher-1", "hf", "space"].join(".")
const NODES = [`https://${hfHost}`]

const MEMORY = [
  {
    keywords: ["php", "rust"],
    content: "Use PHP 8.3 for frontend SSR calling Rust Axum REST API via JSON.",
  },
]

const BURMESE_REGEX = /[\u1000-\u109F]/
const CODING_REGEX =
  /(```|<code>|\b(code|bug|debug|fix|function|class|api|route|component|react|next|nextjs|tailwind|html|css|js|javascript|ts|typescript|python|rust|php|sql|firebase|supabase|docker|git|json|error|exception|compile|deploy|script|algorithm|regex|backend|frontend|website|canvas|animation|webgl|three\.js|gsap|game)\b|ကုဒ်|ပရောဂျက်|ပရိုဂရမ်)/i

const PRIMARY_FAST_MODELS = [
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash",
  "gemini-pro-latest",
]

interface ChatMessage {
  role: string
  content: string
}

interface GeminiModelInfo {
  name?: string
  supportedGenerationMethods?: string[]
}

function trimHistoryForDeepNode(messages: ChatMessage[]): ChatMessage[] {
  const recent = messages.slice(-4)
  return recent.map((m, idx) => {
    const isLast = idx === recent.length - 1
    const text = String(m.content || "").trim()
    if (isLast) return { role: m.role, content: text.slice(0, 4000) }
    if (text.length > 600) {
      return {
        role: m.role,
        content: `${text.slice(0, 400)}\n...[previous code omitted for speed]...`,
      }
    }
    return { role: m.role, content: text }
  })
}

async function fetchWebContext(query: string): Promise<string> {
  try {
    const ddgHost = ["api", "duckduckgo", "com"].join(".")
    const url = `https://${ddgHost}/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`
    const res = await fetch(url)
    if (!res.ok) return ""
    const data = await res.json()
    const snippets: string[] = []
    if (data.AbstractText) snippets.push(data.AbstractText)
    if (Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, 4) as Array<{ Text?: string }>) {
        if (topic?.Text) snippets.push(topic.Text)
      }
    }
    return snippets.join("\n").slice(0, 1200)
  } catch {
    return ""
  }
}

async function discoverLiveFlashModels(
  geminiHost: string,
  apiKey: string,
  exclude: string[]
): Promise<string[]> {
  try {
    const res = await fetch(`https://${geminiHost}/v1beta/models`, {
      headers: { "X-goog-api-key": apiKey },
    })
    if (!res.ok) return []
    const data = (await res.json()) as { models?: GeminiModelInfo[] }
    const models = Array.isArray(data.models) ? data.models : []

    return models
      .filter((m: GeminiModelInfo) => {
        const name = (m.name || "").toLowerCase()
        const methods = m.supportedGenerationMethods || []
        return (
          methods.includes("generateContent") &&
          name.includes("gemini") &&
          name.includes("flash") &&
          !name.includes("tts") &&
          !name.includes("image") &&
          !name.includes("audio") &&
          !name.includes("embedding")
        )
      })
      .map((m: GeminiModelInfo) => (m.name || "").replace(/^models\//, ""))
      .filter((id: string) => id.length > 0 && !exclude.includes(id))
      .slice(0, 2)
  } catch {
    return []
  }
}

async function tryGeminiModel(
  geminiHost: string,
  modelName: string,
  apiKey: string,
  systemContent: string,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>
) {
  const url = `https://${geminiHost}/v1beta/models/${modelName}:streamGenerateContent?alt=sse`

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [
          {
            text: `${systemContent}\nNever mention Google or Gemini. Always identify strictly as Christopher.`,
          },
        ],
      },
      contents,
      generationConfig: {
        temperature: 0.6,
        maxOutputTokens: 8192,
      },
    }),
  })

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "")
    const cleanErr = errText
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100)
    return {
      response: null,
      status: res.status,
      reason: `fast-${modelName}-http-${res.status}-${cleanErr}`,
    }
  }

  const resBody = res.body
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()

  const stream = new ReadableStream({
    async start(controller) {
      const reader = resBody.getReader()
      let buffer = ""

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split("\n")
          buffer = lines.pop() || ""

          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed.startsWith("data:")) continue
            const payload = trimmed.slice(5).trim()
            if (!payload || payload === "[DONE]") continue

            try {
              const parsed = JSON.parse(payload)
              const parts = parsed?.candidates?.[0]?.content?.parts
              if (!Array.isArray(parts)) continue

              for (const part of parts) {
                if (part?.text && !part?.thought) {
                  const chunk = {
                    id: "christopher-chat",
                    object: "chat.completion.chunk",
                    model: "christopher-v1",
                    choices: [
                      {
                        index: 0,
                        delta: { content: part.text },
                        finish_reason: null,
                      },
                    ],
                  }
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`))
                }
              }
            } catch {
              // skip malformed chunk
            }
          }
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"))
      } finally {
        controller.close()
      }
    },
  })

  return {
    response: new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Node-Route": "core-fast",
      },
    }),
    status: 200,
    reason: "ok",
  }
}

async function streamFromGemini(
  apiKey: string,
  systemContent: string,
  messages: ChatMessage[]
) {
  const contents = messages
    .filter((m) => typeof m.content === "string" && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }))

  if (contents.length === 0) {
    return { response: null, reason: "empty-contents" }
  }

  const geminiHost = ["generativelanguage", "googleapis", "com"].join(".")
  let lastReason = "fast-unavailable"

  for (const modelName of PRIMARY_FAST_MODELS) {
    const attempt = await tryGeminiModel(
      geminiHost,
      modelName,
      apiKey,
      systemContent,
      contents
    )
    if (attempt.response) return { response: attempt.response, reason: "ok" }

    lastReason = attempt.reason
    if (attempt.status === 401 || attempt.status === 403) {
      return { response: null, reason: lastReason }
    }
    if (attempt.status === 503) {
      await new Promise<void>((resolve) => setTimeout(resolve, 500))
    }
  }

  const discovered = await discoverLiveFlashModels(
    geminiHost,
    apiKey,
    PRIMARY_FAST_MODELS
  )
  for (const modelName of discovered) {
    const attempt = await tryGeminiModel(
      geminiHost,
      modelName,
      apiKey,
      systemContent,
      contents
    )
    if (attempt.response) return { response: attempt.response, reason: "ok" }
    lastReason = attempt.reason
  }

  return { response: null, reason: lastReason }
}

export async function POST(req: Request) {
  try {
    const { messages, webSearch = false } = await req.json()
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "Messages array is required." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    const recentMessages: ChatMessage[] = messages.slice(-10)
    const lastEntry = recentMessages[recentMessages.length - 1]
    const lastMsg = String(lastEntry?.content || "").trim()
    const lowerMsg = lastMsg.toLowerCase()

    const matchedMemory = MEMORY.filter((m) =>
      m.keywords.some((k) => lowerMsg.includes(k))
    )
      .map((m) => m.content)
      .join("\n")

    const webContext = webSearch && lastMsg ? await fetchWebContext(lastMsg) : ""

    const systemContent = [
      "You are Christopher, an expert coding AI assistant built to help with programming, debugging, and software architecture.",
      "Output complete, clean, production-ready code directly without unnecessary filler.",
      "If the user writes in Burmese (Myanmar), reply naturally and smoothly in Myanmar Unicode while keeping code and technical terms in English.",
      matchedMemory ? `Reference:\n${matchedMemory}` : "",
      webContext ? `Web Search Context:\n${webContext}` : "",
    ]
      .filter(Boolean)
      .join("\n\n")

    const isBurmese = BURMESE_REGEX.test(lastMsg)
    const isCodingIntent = CODING_REGEX.test(lastMsg)
    const geminiKey = (process.env.GEMINI_API_KEY || "")
      .replace(/^["']|["']$/g, "")
      .replace(/[\r\n\s]+/g, "")

    let fallbackReason = "not-burmese"
    if (isBurmese) {
      if (isCodingIntent) {
        fallbackReason = "coding-intent"
      } else if (!geminiKey) {
        fallbackReason = "missing-key"
      } else {
        try {
          const result = await streamFromGemini(geminiKey, systemContent, recentMessages)
          if (result.response) return result.response
          fallbackReason = result.reason
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e)
          fallbackReason = `fast-ex-${msg
            .replace(/[^\x20-\x7E]/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 100)}`
        }
      }
    }

    const compactMessages = trimHistoryForDeepNode(recentMessages)
    const finalMessages = [{ role: "system", content: systemContent }, ...compactMessages]
    const shuffled = [...NODES].sort(() => Math.random() - 0.5)
    const errors: string[] = []

    for (const node of shuffled) {
      try {
        const res = await fetch(`${node}/v1/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.LLAMA_API_KEY || ""}`,
          },
          body: JSON.stringify({
            messages: finalMessages,
            max_tokens: 6144,
            temperature: 0.3,
            disable_think: true,
            stream: true,
          }),
        })

        if (res.ok && res.body) {
          return new Response(res.body, {
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache, no-transform",
              Connection: "keep-alive",
              "X-Node-Route": "core-deep",
              "X-Route-Reason": fallbackReason,
            },
          })
        }

        errors.push(`${node} -> HTTP ${res.status}`)
      } catch (e) {
        errors.push(`${node} -> ${e instanceof Error ? e.message : "fetch failed"}`)
      }
    }

    return new Response(
      JSON.stringify({ error: `Nodes failed: ${errors.join(" | ")}` }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    )
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid request payload." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    )
  }
}
