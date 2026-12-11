import { initializeApp, getApps, type FirebaseApp } from "firebase/app"
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from "firebase/analytics"
import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from "firebase/auth"
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
  type Firestore,
} from "firebase/firestore"
import type { ChatSession } from "@/types/chat"

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.authDomain
)

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null
let analytics: Analytics | null = null

if (isFirebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)
  auth = getAuth(app)
  db = getFirestore(app)

  if (typeof window !== "undefined") {
    isAnalyticsSupported()
      .then((supported) => {
        if (supported && app) {
          analytics = getAnalytics(app)
        }
      })
      .catch(() => {
        // ignore analytics init errors in restricted environments
      })
  }
}

export {
  app,
  auth,
  db,
  analytics,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
}
export type { User }

const LOCAL_STORAGE_KEY = "christopher_local_sessions_v1"

function loadLocalSessions(): ChatSession[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as ChatSession[]) : []
  } catch {
    return []
  }
}

function saveLocalSessions(sessions: ChatSession[]) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sessions))
  } catch {
    // ignore quota errors
  }
}

export async function fetchUserSessions(uid: string | null): Promise<ChatSession[]> {
  if (!isFirebaseConfigured || !db || !uid) {
    return loadLocalSessions().sort((a, b) => b.updatedAt - a.updatedAt)
  }
  try {
    const ref = collection(db, "users", uid, "sessions")
    const q = query(ref, orderBy("updatedAt", "desc"))
    const snap = await getDocs(q)
    return snap.docs.map((d) => d.data() as ChatSession)
  } catch {
    return loadLocalSessions().sort((a, b) => b.updatedAt - a.updatedAt)
  }
}

export async function persistSession(uid: string | null, session: ChatSession): Promise<void> {
  const local = loadLocalSessions().filter((s) => s.id !== session.id)
  saveLocalSessions([session, ...local])

  if (!isFirebaseConfigured || !db || !uid) return
  try {
    const ref = doc(db, "users", uid, "sessions", session.id)
    await setDoc(ref, session, { merge: true })
  } catch {
    // fallback already saved locally
  }
}

export async function removeSession(uid: string | null, sessionId: string): Promise<void> {
  const local = loadLocalSessions().filter((s) => s.id !== sessionId)
  saveLocalSessions(local)

  if (!isFirebaseConfigured || !db || !uid) return
  try {
    const ref = doc(db, "users", uid, "sessions", sessionId)
    await deleteDoc(ref)
  } catch {
    // ignore remote error
  }
}
