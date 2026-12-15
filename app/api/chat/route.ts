export const runtime = "edge"

const NODES = [
  "https://louissz-christopher-1.hf.space",
  // ကျန်တဲ့ Space တွေ Running on ZERO ဖြစ်သွားမှ အောက်က // တွေ ဖြုတ်ပါ:
  // "https://louissz-christopher-2.hf.space",
  // "https://YOUR_ACC2-christopher-3.hf.space",
  // "https://YOUR_ACC2-christopher-4.hf.space",
]

const MEMORY = [
  {
    keywords: ["php", "rust"],
    content: "Use PHP 8.3 for frontend SSR calling Rust Axum REST API via JSON.",
  },
]

async function fetchWebContext(query: string): Promise<string> {
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`
    )
    if (!res.ok) return ""
    const data = await res.json()
    const snippets: string[] = []
    if (data.AbstractText) snippets.push(data.AbstractText)
    if (Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, 4)) {
        if (topic?.Text) snippets.push(topic.Text)
      }
    }
    return snippets.join("\n").slice(0, 1200)
  } catch {
    return ""
  }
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

    const lastMsg = String(messages.at(-1)?.content || "").trim()
    const lowerMsg = lastMsg.toLowerCase()

    const matchedMemory = MEMORY.filter((m) =>
      m.keywords.some((k) => lowerMsg.includes(k))
    )
      .map((m) => m.content)
      .join("\n")

    const webContext = webSearch && lastMsg ? await fetchWebContext(lastMsg) : ""

    const systemContent = [
      "You are Christopher, an expert coding AI assistant. Focus strictly on programming, debugging, and software architecture.",
      "Keep your internal reasoning brief and concise.",
      "If the user writes in Burmese (Myanmar), reply naturally in clear, grammatically correct Myanmar Unicode while keeping code blocks and technical programming terms in English.",
      matchedMemory ? `Reference:\n${matchedMemory}` : "",
      webContext ? `Web Search Context:\n${webContext}` : "",
    ]
      .filter(Boolean)
      .join("\n\n")

    const recentMessages = messages.slice(-10)
    const finalMessages = [{ role: "system", content: systemContent }, ...recentMessages]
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
            max_tokens: 1024,
            temperature: 0.3,
            stream: true,
          }),
        })

        if (res.ok && res.body) {
          return new Response(res.body, {
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache, no-transform",
              Connection: "keep-alive",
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
