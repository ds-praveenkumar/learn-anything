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

export type UserRole = "user" | "admin";

export interface PublicUser {
  name: string;
  email: string;
  role: UserRole;
}

export type ProviderId = "openai" | "gemini" | "groq" | "openrouter" | "opencode";

export interface UserSettings {
  provider: ProviderId;
  model: string;
  hasKey: boolean;
}
