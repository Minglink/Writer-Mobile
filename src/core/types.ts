import type { AppearanceSettings } from "./theme";
import type { MobilePublishAssistantState } from "./publish-assistant";
import type {
  SubscriptionAccountRecord,
  SubscriptionProviderId,
} from "./subscriptions";

export type BookSpaceType = "long" | "short" | "script" | "academic" | "mystery";

export type BookGenreChannel = "male" | "female";

export type LongPacingMode = "fanqie" | "qidian" | "jinjiang";
export type ShortPacingMode = "viral_short" | "refined_short";

export type LongStageId =
  | "worldbuilding"
  | "characters"
  | "plot"
  | "manuscript"
  | "continuity";

export type WritersRoomRoleId =
  | "coordinator"
  | "plot_architect"
  | "scene_actor"
  | "chapter_writer"
  | "prose_auditor"
  | "continuity_recorder"
  | "continuity_reviewer";

export type StudioToolId =
  | "brainhole"
  | "imitation"
  | "theater"
  | "decompose"
  | "identity"
  | "publish";

export interface AssociatedFileTab {
  key: string;
  label: string;
  path: string;
  readonly?: boolean;
}

export interface BookTreeNode {
  id: string;
  title: string;
  subtitle?: string;
  stage?: LongStageId;
  groupLabel?: string;
  entityId?: string;
  primaryPath: string;
  tabs: AssociatedFileTab[];
  order: number;
  canDelete?: boolean;
}

export interface MobileBookProject {
  id: string;
  /** Desktop WebDAV sync kind (`long-book` or `book`; `mystery-local` stays local/exportable as Desktop device-sync excludes mystery). */
  syncKind: "long-book" | "book" | "mystery-local";
  spaceType: BookSpaceType;
  title: string;
  genre: string;
  channel?: BookGenreChannel;
  pacingMode?: LongPacingMode | ShortPacingMode;
  tropes: string[];
  status: "editing" | "completed";
  revision: number;
  createdAt: string;
  updatedAt: string;
  files: Record<string, string>;
}

export type MaterialCategory =
  | "character"
  | "gimmick"
  | "plot"
  | "world"
  | "other";
export type SkillCategory = "general" | "plot" | "style" | "audit";

export interface MaterialItem {
  id: string;
  title: string;
  category: MaterialCategory;
  content: string;
  tags: string[];
  updatedAt: string;
}

export interface SkillItem {
  id: string;
  title: string;
  category: SkillCategory;
  summary: string;
  prompt: string;
  builtin?: boolean;
  updatedAt: string;
}

export type ModelApiKind =
  | "openai-completions"
  | "openai-responses"
  | "openai-codex-responses"
  | "anthropic-messages"
  | "anthropic-oauth"
  | "google-generative-ai"
  | "google-cloud-code-assist"
  | "github-copilot";

export type AccountStatus = "active" | "disabled" | "trashed";

export interface CustomModelConfig {
  group?: string;
  note?: string;
  status?: AccountStatus;
  lastUsedAt?: string;
  id: string;
  label: string;
  provider: string;
  modelId: string;
  api: ModelApiKind;
  baseUrl: string;
  temperature: number;
  maxTokens: number;
  hasApiKey: boolean;
  subscriptionProvider?: SubscriptionProviderId;
  subscriptionAccountId?: string;
  updatedAt: string;
}

export type CoWriteMode = "rewrite" | "continue" | "brainstorm" | "audit";

export interface DiffHunkLine {
  type: "context" | "remove" | "add";
  text: string;
  lineNumberOld?: number;
  lineNumberNew?: number;
}

export interface GuardrailCheckResult {
  passed: boolean;
  numericConservationPassed: boolean;
  missingAnchors: string[];
  quoteBalancePassed: boolean;
  metaLeakPassed: boolean;
  warnings: string[];
}

export type DiffProposalStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "conflict";

export interface DiffProposal {
  id: string;
  bookId: string;
  targetPath: string;
  targetTitle: string;
  summary: string;
  baseSha256: string;
  originalText: string;
  proposedText: string;
  additions: number;
  deletions: number;
  hunks: DiffHunkLine[];
  guardrail: GuardrailCheckResult;
  status: DiffProposalStatus;
  createdAt: string;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  mode: CoWriteMode;
  agentRole?: WritersRoomRoleId;
  content: string;
  mountedSkillTitles?: string[];
  mountedMaterialTitles?: string[];
  webSearchSources?: Array<{ title: string; url: string; siteName?: string }>;
  proposal?: DiffProposal;
  createdAt: string;
  modelLabel?: string;
  error?: boolean;
}

export interface DocumentVersionSnapshot {
  id: string;
  bookId: string;
  path: string;
  label: string;
  content: string;
  wordCount: number;
  createdAt: string;
}

export interface ManuscriptAuditIssue {
  id: string;
  category: "ai_cliche" | "quote_unclosed" | "dense_paragraph" | "repeated_opener";
  severity: "warning" | "info";
  title: string;
  excerpt: string;
  suggestion: string;
  replaceFrom?: string;
  replaceTo?: string;
}

export interface ManuscriptAuditReport {
  score: number;
  wordCount: number;
  paragraphCount: number;
  issues: ManuscriptAuditIssue[];
}

export interface BookSearchHit {
  nodeId: string;
  tabKey: string;
  path: string;
  title: string;
  matchCount: number;
  snippet: string;
}

export type SyncProviderType = "jianguoyun" | "webdav";

export interface WebDavSyncConfig {
  provider: SyncProviderType;
  endpoint: string;
  username: string;
  directory: string;
  spaceId: string | null;
  deviceName: string;
}

export type SyncClock = Record<string, number>;

export interface SyncLogEntry {
  id: string;
  at: string;
  summary: string;
  pulledCount: number;
  pushedCount: number;
  conflictCount: number;
}

export interface SyncStateSnapshot {
  deviceId: string;
  config: WebDavSyncConfig | null;
  hasPassword: boolean;
  sequence: number;
  lastSyncedAt: string | null;
  baselines: Record<
    string,
    {
      clock: SyncClock;
      contentHash: string;
    }
  >;
  logs: SyncLogEntry[];
}

export interface PersistedAppState {
  schemaVersion: 1;
  appearance: AppearanceSettings;
  books: MobileBookProject[];
  activeBookId: string | null;
  editorByBookId?: Record<string, { nodeId: string; tabKey: string }>;
  materials: MaterialItem[];
  skills: SkillItem[];
  models: CustomModelConfig[];
  defaultModelId: string | null;
  conversationsByBookId: Record<string, ConversationMessage[]>;
  versionsByBookId: Record<string, DocumentVersionSnapshot[]>;
  sync: SyncStateSnapshot;
  publishAssistant?: MobilePublishAssistantState;
  subscriptionAccounts?: SubscriptionAccountRecord[];
}
