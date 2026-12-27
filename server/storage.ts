import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  ApiSettings,
  Character,
  ChatSession,
  ChatSessionSummary,
  LorebookEntry,
  Persona,
  PromptModule,
} from '../shared/types.ts';
import { createDefaultModules, createDefaultSettings, createSeedData } from './seed.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(PROJECT_ROOT, 'data');
export const CHATS_DIR = path.join(DATA_DIR, 'chats');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const CHARACTERS_FILE = path.join(DATA_DIR, 'characters.json');
const PERSONAS_FILE = path.join(DATA_DIR, 'personas.json');
const LOREBOOKS_FILE = path.join(DATA_DIR, 'lorebooks.json');
const MODULES_FILE = path.join(DATA_DIR, 'modules.json');

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function readJson<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function initStorage(): void {
  ensureDir(DATA_DIR);
  ensureDir(CHATS_DIR);
  ensureDir(UPLOADS_DIR);

  if (!fs.existsSync(SETTINGS_FILE)) {
    writeJsonAtomic(SETTINGS_FILE, createDefaultSettings());
  }
  if (!fs.existsSync(MODULES_FILE)) {
    writeJsonAtomic(MODULES_FILE, createDefaultModules());
  }

  if (!fs.existsSync(CHARACTERS_FILE)) {
    const seed = createSeedData();
    writeJsonAtomic(PERSONAS_FILE, seed.personas);
    writeJsonAtomic(CHARACTERS_FILE, seed.characters);
    writeJsonAtomic(LOREBOOKS_FILE, seed.lorebooks);
    for (const chat of seed.chats) {
      saveChat(chat);
    }
  } else {
    if (!fs.existsSync(PERSONAS_FILE)) writeJsonAtomic(PERSONAS_FILE, []);
    if (!fs.existsSync(LOREBOOKS_FILE)) writeJsonAtomic(LOREBOOKS_FILE, []);
  }
}

// --- Settings ---
export function getSettings(): ApiSettings {
  const defaults = createDefaultSettings();
  const saved = readJson<Partial<ApiSettings>>(SETTINGS_FILE, {});
  return { ...defaults, ...saved };
}

export function saveSettings(partial: Partial<ApiSettings>): ApiSettings {
  const merged = { ...getSettings(), ...partial };
  writeJsonAtomic(SETTINGS_FILE, merged);
  return merged;
}

// --- Characters ---
export function getCharacters(): Character[] {
  return readJson<Character[]>(CHARACTERS_FILE, []);
}

export function getCharacterById(id: string): Character | undefined {
  return getCharacters().find((c) => c.id === id);
}

export function saveCharacters(characters: Character[]): void {
  writeJsonAtomic(CHARACTERS_FILE, characters);
}

export function createCharacter(input: Partial<Character>): Character {
  const now = Date.now();
  const char: Character = {
    id: input.id || `char-${crypto.randomUUID().slice(0, 8)}`,
    name: (input.name || '새 캐릭터').trim(),
    tagline: input.tagline || '',
    avatar: input.avatar || '',
    description: input.description || '',
    personality: input.personality || '',
    scenario: input.scenario || '',
    firstMessage: input.firstMessage || '',
    exampleDialogue: input.exampleDialogue || '',
    systemPromptOverride: input.systemPromptOverride || '',
    tags: Array.isArray(input.tags) ? input.tags : [],
    statusConfig: {
      enabled: input.statusConfig?.enabled ?? false,
      initialAffection: Math.max(0, Math.min(100, Number(input.statusConfig?.initialAffection ?? 30))),
      initialEmotion: input.statusConfig?.initialEmotion || '평온함',
      initialLocation: input.statusConfig?.initialLocation || '미정',
      initialSituation: input.statusConfig?.initialSituation || '대화를 시작하려 하고 있다',
      customInstruction: input.statusConfig?.customInstruction || '',
    },
    createdAt: now,
    updatedAt: now,
  };
  const list = getCharacters();
  list.unshift(char);
  saveCharacters(list);
  return char;
}

export function updateCharacter(id: string, patch: Partial<Character>): Character | null {
  const list = getCharacters();
  const idx = list.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const existing = list[idx];
  const updated: Character = {
    ...existing,
    ...patch,
    id: existing.id,
    statusConfig: patch.statusConfig
      ? { ...existing.statusConfig, ...patch.statusConfig }
      : existing.statusConfig,
    updatedAt: Date.now(),
  };
  list[idx] = updated;
  saveCharacters(list);
  return updated;
}

export function deleteCharacter(id: string): boolean {
  const list = getCharacters();
  const next = list.filter((c) => c.id !== id);
  if (next.length === list.length) return false;
  saveCharacters(next);

  // Also delete chats belonging to this character
  for (const chat of listChatSummaries(id)) {
    deleteChat(chat.id);
  }
  return true;
}

// Import native or SillyTavern V2 JSON card
export function importCharacterCard(raw: Record<string, unknown>): Character {
  // Check SillyTavern V2 spec (chara_card_v2)
  const data =
    raw.spec === 'chara_card_v2' && raw.data && typeof raw.data === 'object'
      ? (raw.data as Record<string, unknown>)
      : raw;

  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const tags = Array.isArray(data.tags)
    ? data.tags.filter((t): t is string => typeof t === 'string')
    : [];

  const statusCfg =
    raw.statusConfig && typeof raw.statusConfig === 'object'
      ? (raw.statusConfig as Character['statusConfig'])
      : undefined;

  const char = createCharacter({
    name: str(data.name) || '가져온 캐릭터',
    tagline: str(data.tagline) || str(data.creator_notes).slice(0, 80),
    avatar: str(data.avatar),
    description: str(data.description),
    personality: str(data.personality),
    scenario: str(data.scenario),
    firstMessage: str(data.firstMessage) || str(data.first_mes),
    exampleDialogue: str(data.exampleDialogue) || str(data.mes_example),
    systemPromptOverride: str(data.systemPromptOverride) || str(data.system_prompt),
    tags,
    statusConfig: statusCfg,
  });

  // If SillyTavern character_book exists, also import its lorebook entries!
  const book = data.character_book as
    | { entries?: Array<Record<string, unknown>> | Record<string, Record<string, unknown>> }
    | undefined;
  if (book && book.entries) {
    const entriesArray = Array.isArray(book.entries)
      ? book.entries
      : Object.values(book.entries);
    for (const entry of entriesArray) {
      const keys = Array.isArray(entry.keys)
        ? entry.keys.filter((k): k is string => typeof k === 'string')
        : [];
      const content = str(entry.content);
      if (!content) continue;
      createLorebookEntry({
        title: str(entry.name) || str(entry.comment) || keys[0] || '가져온 로어북',
        keywords: keys,
        content,
        enabled: entry.enabled !== false,
        alwaysOn: Boolean(entry.constant),
        scope: char.id,
        priority: typeof entry.insertion_order === 'number' ? Math.min(100, entry.insertion_order) : 50,
        scanDepth: 6,
      });
    }
  }

  return char;
}

// --- Personas ---
export function getPersonas(): Persona[] {
  return readJson<Persona[]>(PERSONAS_FILE, []);
}

export function savePersonas(personas: Persona[]): void {
  writeJsonAtomic(PERSONAS_FILE, personas);
}

export function createPersona(input: Partial<Persona>): Persona {
  const now = Date.now();
  const list = getPersonas();
  const isDefault = input.isDefault ?? list.length === 0;
  if (isDefault) {
    list.forEach((p) => {
      p.isDefault = false;
    });
  }
  const persona: Persona = {
    id: `persona-${crypto.randomUUID().slice(0, 8)}`,
    name: (input.name || '새 페르소나').trim(),
    avatar: input.avatar || '',
    description: input.description || '',
    isDefault,
    createdAt: now,
    updatedAt: now,
  };
  list.push(persona);
  savePersonas(list);
  return persona;
}

export function updatePersona(id: string, patch: Partial<Persona>): Persona | null {
  const list = getPersonas();
  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  if (patch.isDefault) {
    list.forEach((p) => {
      p.isDefault = false;
    });
  }
  list[idx] = {
    ...list[idx],
    ...patch,
    id: list[idx].id,
    updatedAt: Date.now(),
  };
  savePersonas(list);
  return list[idx];
}

export function deletePersona(id: string): boolean {
  const list = getPersonas();
  const next = list.filter((p) => p.id !== id);
  if (next.length === list.length) return false;
  if (next.length > 0 && !next.some((p) => p.isDefault)) {
    next[0].isDefault = true;
  }
  savePersonas(next);
  return true;
}

// --- Lorebooks ---
export function getLorebooks(): LorebookEntry[] {
  return readJson<LorebookEntry[]>(LOREBOOKS_FILE, []);
}

export function saveLorebooks(entries: LorebookEntry[]): void {
  writeJsonAtomic(LOREBOOKS_FILE, entries);
}

export function createLorebookEntry(input: Partial<LorebookEntry>): LorebookEntry {
  const now = Date.now();
  const entry: LorebookEntry = {
    id: `lore-${crypto.randomUUID().slice(0, 8)}`,
    title: (input.title || '새 로어북 항목').trim(),
    keywords: Array.isArray(input.keywords)
      ? input.keywords.map((k) => k.trim()).filter(Boolean)
      : [],
    content: input.content || '',
    enabled: input.enabled ?? true,
    alwaysOn: input.alwaysOn ?? false,
    scope: input.scope || 'global',
    priority: Math.max(1, Math.min(100, Number(input.priority ?? 50))),
    scanDepth: Math.max(1, Math.min(30, Number(input.scanDepth ?? 6))),
    createdAt: now,
    updatedAt: now,
  };
  const list = getLorebooks();
  list.unshift(entry);
  saveLorebooks(list);
  return entry;
}

export function updateLorebookEntry(
  id: string,
  patch: Partial<LorebookEntry>
): LorebookEntry | null {
  const list = getLorebooks();
  const idx = list.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  list[idx] = {
    ...list[idx],
    ...patch,
    id: list[idx].id,
    keywords: Array.isArray(patch.keywords)
      ? patch.keywords.map((k) => k.trim()).filter(Boolean)
      : list[idx].keywords,
    updatedAt: Date.now(),
  };
  saveLorebooks(list);
  return list[idx];
}

export function deleteLorebookEntry(id: string): boolean {
  const list = getLorebooks();
  const next = list.filter((e) => e.id !== id);
  if (next.length === list.length) return false;
  saveLorebooks(next);
  return true;
}

// --- Prompt Modules ---
export function getModules(): PromptModule[] {
  if (!fs.existsSync(MODULES_FILE)) {
    const defaults = createDefaultModules();
    writeJsonAtomic(MODULES_FILE, defaults);
    return defaults;
  }
  return readJson<PromptModule[]>(MODULES_FILE, []);
}

export function saveModules(list: PromptModule[]): void {
  writeJsonAtomic(MODULES_FILE, list);
}

export function createModule(input: Partial<PromptModule>): PromptModule {
  const now = Date.now();
  const mod: PromptModule = {
    id: `mod-${crypto.randomUUID().slice(0, 8)}`,
    title: (input.title || '새 프롬프트 스위치').trim(),
    category: input.category || 'custom',
    description: (input.description || '').trim(),
    prompt: input.prompt || '',
    enabled: input.enabled ?? true,
    position: input.position || 'bottom',
    createdAt: now,
    updatedAt: now,
  };
  const list = getModules();
  list.push(mod);
  saveModules(list);
  return mod;
}

export function updateModule(id: string, patch: Partial<PromptModule>): PromptModule | null {
  const list = getModules();
  const idx = list.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  list[idx] = {
    ...list[idx],
    ...patch,
    id: list[idx].id,
    builtInKey: list[idx].builtInKey,
    updatedAt: Date.now(),
  };
  saveModules(list);
  return list[idx];
}

export function deleteModule(id: string): boolean {
  const list = getModules();
  const next = list.filter((m) => m.id !== id);
  if (next.length === list.length) return false;
  saveModules(next);
  return true;
}

// --- Chats ---
function chatFilePath(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(CHATS_DIR, `${safeId}.json`);
}

export function getChat(id: string): ChatSession | null {
  const fp = chatFilePath(id);
  if (!fs.existsSync(fp)) return null;
  const chat = readJson<ChatSession | null>(fp, null);
  if (chat && !Array.isArray(chat.storyClues)) {
    chat.storyClues = [];
  }
  return chat;
}

export function saveChat(session: ChatSession): ChatSession {
  session.updatedAt = Date.now();
  writeJsonAtomic(chatFilePath(session.id), session);
  return session;
}

export function deleteChat(id: string): boolean {
  const fp = chatFilePath(id);
  if (!fs.existsSync(fp)) return false;
  fs.unlinkSync(fp);
  return true;
}

export function listChatSummaries(characterId?: string): ChatSessionSummary[] {
  ensureDir(CHATS_DIR);
  const files = fs.readdirSync(CHATS_DIR).filter((f) => f.endsWith('.json'));
  const summaries: ChatSessionSummary[] = [];

  for (const file of files) {
    const chat = readJson<ChatSession | null>(path.join(CHATS_DIR, file), null);
    if (!chat) continue;
    if (characterId && chat.characterId !== characterId) continue;
    const lastMsg = chat.messages[chat.messages.length - 1];
    summaries.push({
      id: chat.id,
      characterId: chat.characterId,
      personaId: chat.personaId,
      title: chat.title,
      messageCount: chat.messages.length,
      lastMessagePreview: lastMsg ? lastMsg.content.slice(0, 70) : '',
      updatedAt: chat.updatedAt,
      createdAt: chat.createdAt,
    });
  }

  return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function createChatSession(
  character: Character,
  persona: Persona | null,
  title?: string
): ChatSession {
  const now = Date.now();
  const id = `chat-${crypto.randomUUID().slice(0, 10)}`;
  const userName = persona?.name || '당신';

  const initialStatus = {
    affection: character.statusConfig?.initialAffection ?? 30,
    emotion: character.statusConfig?.initialEmotion || '평온함',
    location: character.statusConfig?.initialLocation || '미정',
    situation: character.statusConfig?.initialSituation || '대화가 시작되었다',
    innerThought: '',
    updatedAt: now,
  };

  const messages: ChatSession['messages'] = [];
  const statusHistory: ChatSession['statusHistory'] = [];

  if (character.firstMessage.trim()) {
    const rendered = character.firstMessage
      .replace(/\{\{user\}\}/gi, userName)
      .replace(/\{\{char\}\}/gi, character.name);
    const firstMsgId = crypto.randomUUID();
    messages.push({
      id: firstMsgId,
      role: 'assistant',
      content: rendered,
      swipes: [
        {
          content: rendered,
          rawContent: rendered,
          statusSnapshot: initialStatus,
          createdAt: now,
        },
      ],
      activeSwipeIndex: 0,
      createdAt: now,
      updatedAt: now,
    });
    statusHistory.push({
      messageId: firstMsgId,
      affection: initialStatus.affection,
      emotion: initialStatus.emotion,
      location: initialStatus.location,
      timestamp: now,
    });
  }

  const session: ChatSession = {
    id,
    characterId: character.id,
    personaId: persona?.id || null,
    title:
      title?.trim() ||
      `${character.name}와의 대화 (${new Date(now).toLocaleDateString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })})`,
    messages,
    memory: {
      summary: '',
      pinnedNotes: '',
    },
    storyClues: [],
    status: initialStatus,
    statusHistory,
    lastTriggeredLoreIds: [],
    createdAt: now,
    updatedAt: now,
  };

  return saveChat(session);
}

// --- Image Upload (Base64 data URL -> /uploads/<id>.<ext>) ---
export function saveUploadedImage(dataUrl: string): string {
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
  if (!match) {
    throw new Error('지원하지 않는 이미지 형식입니다. (PNG, JPG, WEBP, GIF 가능)');
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 8 * 1024 * 1024) {
    throw new Error('이미지 크기는 최대 8MB까지 지원합니다.');
  }
  ensureDir(UPLOADS_DIR);
  const filename = `${crypto.randomUUID().slice(0, 12)}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
  return `/uploads/${filename}`;
}
