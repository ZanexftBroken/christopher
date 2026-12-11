export type Role = "user" | "assistant"

export interface ChatMessage {
  id: string
  role: Role
  content: string
  createdAt: number
}

export interface ChatSession {
  id: string
  title: string
  messages: ChatMessage[]
  updatedAt: number
}
