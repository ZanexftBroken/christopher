# CHRISTOPHER // Distributed 4B Coding AI

Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui structure + Three.js (`AsteroidBeltPlanet`) + Vercel Edge Gateway + Firebase.

## Quick Start

1. Extract this zip folder and open it in VS Code / Terminal:
   ```bash
   cd christopher-web
   npm install
   npm run dev
   ```
2. Open `http://localhost:3000`.
3. Update `NODES` in `app/api/chat/route.ts` with all your Hugging Face `.hf.space` URLs.
4. Put your Firebase keys in `.env.local` (if left blank, chat history saves automatically to browser `localStorage`).
5. Deploy to Vercel and add `LLAMA_API_KEY=christopher12345` (plus your `NEXT_PUBLIC_FIREBASE_*` keys) under **Vercel → Settings → Environment Variables**.
