export type Role = "user" | "assistant";

export interface Message {
  role: Role;
  content: string;
}

export interface Subskill {
  id: string;
  name: string;
  level: number;
}

export type Phase = "diagnostic" | "teaching" | "assessment" | "complete";

export interface Session {
  id: string;
  topic: string;
  targetLevel: number;
  phase: Phase;
  subskills: Subskill[];
  focusId: string | null;
  messages: Message[];
  summary?: string;
  weakAreas?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TutorResult {
  reply: string;
  phase?: Phase;
  subskills?: Subskill[];
  focusId?: string | null;
  summary?: string;
  weakAreas?: string[];
}

export type ProviderId = "openai" | "gemini" | "groq" | "openrouter" | "custom";

export interface ProviderConfig {
  provider: ProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
}
