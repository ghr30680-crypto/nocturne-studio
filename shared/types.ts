export interface CharacterStatusConfig {
  enabled: boolean;
  initialAffection: number;
  initialEmotion: string;
  initialLocation: string;
  initialSituation: string;
  customInstruction?: string;
}

export interface Character {
  id: string;
  name: string;
  tagline: string;
  avatar: string;
  description: string;
  personality: string;
  scenario: string;
  firstMessage: string;
  exampleDialogue: string;
  systemPromptOverride: string;
  tags: string[];
  statusConfig: CharacterStatusConfig;
  createdAt: number;
  updatedAt: number;
}

export interface Persona {
  id: string;
  name: string;
  avatar: string;
  description: string;
  isDefault: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LorebookEntry {
  id: string;
  title: string;
  keywords: string[];
  content: string;
  enabled: boolean;
  alwaysOn: boolean;
  scope: string; // 'global' or characterId
  priority: number;
  scanDepth: number;
  createdAt: number;
  updatedAt: number;
}

export interface StatusState {
  affection: number;
  emotion: string;
  location: string;
  situation: string;
  innerThought: string;
  updatedAt: number;
}

export interface StatusHistoryPoint {
  messageId: string;
  affection: number;
  emotion: string;
  location: string;
  timestamp: number;
}

export interface MessageSwipe {
  content: string;
  rawContent?: string;
  statusSnapshot?: StatusState;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  swipes: MessageSwipe[];
  activeSwipeIndex: number;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMemory {
  summary: string;
  summarizedUpToMessageId?: string;
  pinnedNotes: string;
  updatedAt?: number;
}

export interface PromptModule {
  id: string;
  title: string;
  category: 'style' | 'memory' | 'custom';
  description: string;
  prompt: string;
  enabled: boolean;
  position: 'top' | 'bottom';
  builtInKey?: 'story_clues';
  createdAt: number;
  updatedAt: number;
}

export interface ChatSession {
  id: string;
  characterId: string;
  personaId: string | null;
  title: string;
  messages: ChatMessage[];
  memory: ChatMemory;
  storyClues: string[];
  status: StatusState;
  statusHistory: StatusHistoryPoint[];
  lastTriggeredLoreIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ChatSessionSummary {
  id: string;
  characterId: string;
  personaId: string | null;
  title: string;
  messageCount: number;
  lastMessagePreview: string;
  updatedAt: number;
  createdAt: number;
}

export type ProviderPreset = 'openrouter' | 'lmstudio' | 'ollama' | 'koboldcpp' | 'custom';
export type ResponseLengthMode = 'short' | 'medium' | 'long' | 'novel';
export type WritingStylePreset = 'balanced' | 'romance_novel' | 'bl_tension' | 'custom';

export interface ApiSettings {
  preset: ProviderPreset;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  authorNote: string;
  responseLength: ResponseLengthMode;
  writingPreset: WritingStylePreset;
  temperature: number;
  topP: number;
  minP: number;
  repetitionPenalty: number;
  frequencyPenalty: number;
  presencePenalty: number;
  maxTokens: number;
  contextLimit: number;
  lorebookScanDepth: number;
  uiFontSize: 'sm' | 'md' | 'lg';
  uiFontStyle: 'serif' | 'sans';
  renderDialogueHighlight: boolean;
}

export interface ContextPreview {
  estimatedPromptTokens: number;
  contextLimit: number;
  maxTokens: number;
  includedMessageCount: number;
  totalMessageCount: number;
  triggeredLoreIds: string[];
  triggeredLoreTitles: string[];
  activeModuleTitles: string[];
  breakdown: {
    systemAndCharacter: number;
    modules: number;
    lorebook: number;
    memory: number;
    messages: number;
  };
}

export interface ModelOption {
  id: string;
  name: string;
}

export interface BackupBundle {
  version: 1;
  exportedAt: number;
  settings: ApiSettings;
  characters: Character[];
  personas: Persona[];
  lorebooks: LorebookEntry[];
  modules: PromptModule[];
  chats: ChatSession[];
}
