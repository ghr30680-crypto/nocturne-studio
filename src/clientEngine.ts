import type {
  ApiSettings,
  BackupBundle,
  Character,
  ChatMessage,
  ChatSession,
  ChatSessionSummary,
  ContextPreview,
  LorebookEntry,
  ModelOption,
  Persona,
  PromptModule,
  StatusState,
} from '../shared/types.ts';
import {
  buildChatPrompt,
  parseCluesBlock,
  parseStatusBlock,
  StreamingStatusFilter,
} from '../shared/promptEngine.ts';
import { idbGet, idbSet } from './localDb.ts';
import type { StreamCallbacks } from './api.ts';

function uid(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}-${rand}`;
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function buildHeaders(apiKey: string, baseUrl: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  if (baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'Nocturne Studio';
  }
  return headers;
}

const DEFAULT_SYSTEM_PROMPT = `당신은 몰입감 높은 한국어 웹소설·역할극(RP) 작가이자 {{char}} 역할을 연기하는 파트너입니다.

[핵심 연기 및 문체 지침]
1. 항상 {{char}}의 성격, 말투, 호칭, 가치관, 감정선을 일관되게 유지하세요.
2. 대사는 큰따옴표("...")로, 행동·표정·시선·호흡·분위기·심리 묘사는 별표(*...*)로 자연스럽게 교차해 소설의 한 장면처럼 서술하세요.
3. {{user}}의 대사, 행동, 감정을 대신 작성하거나 결정하지 마세요. 오직 {{char}}의 시점과 반응, 주변 공기감만 묘사하세요.
4. 어색한 영어/중국어 번역투를 피하고, 자연스러운 한국어 웹소설 문체와 구어체 대사를 사용하세요.
5. 직전 대화와 장기 기억, 세계관(로어북) 설정을 매끄럽게 반영하고, 같은 문장 구조나 상투적 표현을 반복하지 마세요.`;

function defaultSettings(): ApiSettings {
  return {
    preset: 'openrouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    model: 'deepseek/deepseek-v4.1-flash:nitro',
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    authorNote: '',
    responseLength: 'long',
    writingPreset: 'custom',
    temperature: 0.95,
    topP: 0.95,
    minP: 0.06,
    repetitionPenalty: 1.04,
    frequencyPenalty: 0,
    presencePenalty: 0,
    maxTokens: 1800,
    contextLimit: 32768,
    lorebookScanDepth: 6,
    uiFontSize: 'md',
    uiFontStyle: 'serif',
    renderDialogueHighlight: true,
  };
}

function defaultModules(): PromptModule[] {
  const now = Date.now();
  return [
    {
      id: 'mod-narrative-amp',
      title: '내러티브 앰프',
      category: 'style',
      description:
        '간단한 상황도 시선, 호흡, 주변 소리, 공기감과 내면 심리가 살아 있는 풍부한 웹소설 서사로 확장합니다.',
      prompt: `[내러티브 앰프 활성화]
- 사용자의 입력이 짧더라도 장면을 성급하게 요약하거나 건너뛰지 말고, 인물의 미세한 표정 변화, 시선, 손짓, 목소리의 떨림, 주변 배경의 온도와 소리까지 오감을 살려 입체적으로 묘사하세요.`,
      enabled: true,
      position: 'bottom',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mod-story-clues',
      title: '스토리 단서',
      category: 'memory',
      description:
        '이야기 속 아직 매듭짓지 않은 실마리, 서로 나눈 약속, 목표, 비밀을 자동으로 추적해 카드에 기록합니다.',
      prompt: '',
      enabled: true,
      position: 'bottom',
      builtInKey: 'story_clues',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mod-anti-repeat',
      title: '대사 변주 · 반복 차단',
      category: 'style',
      description:
        '같은 대사, 감탄사, 묘사 문구가 한 장면 안에서 반복되지 않도록 제어하고 매 턴 상황을 진전시킵니다.',
      prompt: `[대사 변주 및 반복 금지]
- 직전 턴이나 같은 장면에서 이미 사용한 대사, 감탄사, 묘사 문구를 두 번 반복하지 마세요.
- {{user}}의 대사·행동·결정은 대신 서술하지 말고 {{char}}의 시점과 반응만 작성하세요.`,
      enabled: true,
      position: 'bottom',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mod-korean-present',
      title: '한국어 호흡 · 현재형 소설체',
      category: 'style',
      description:
        '짧고 생생한 현재형 지문(2~3줄)과 길고 솔직한 대사를 교차하고, 번역투·상투어 없이 자연스러운 구어체를 살립니다.',
      prompt: `[한국어 웹소설 호흡 및 대사 규칙]
- 항상 자연스러운 한국어 현재형 소설체(~한다, ~말한다, ~떨린다)로 서술하세요.
- 지문은 2~3문장 정도로 간결하고 생생하게 쓰고, 인물 본연의 목소리가 살아 있는 솔직하고 밀도 높은 대사 문단과 번갈아 배치하세요.`,
      enabled: true,
      position: 'bottom',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'mod-custom-slot-1',
      title: '커스텀 세부 묘사 스위치',
      category: 'custom',
      description:
        '세부 묘사 규칙을 직접 붙여넣고 켜는 스위치입니다. ({{char}}, {{user}} 자동 치환)',
      prompt: '',
      enabled: false,
      position: 'bottom',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

let seeded = false;
async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  seeded = true;
  const existingChars = await idbGet<Character[] | null>('characters', null);
  if (existingChars !== null) return;

  const now = Date.now();
  const persona: Persona = {
    id: 'persona-default',
    name: '당신',
    avatar: '',
    description: '설정을 자유롭게 수정하거나 [API 설정 → 백업 · 이전]에서 PC 백업 파일을 불러오세요.',
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };

  await idbSet('settings', defaultSettings());
  await idbSet('personas', [persona]);
  await idbSet('characters', []);
  await idbSet('lorebooks', []);
  await idbSet('modules', defaultModules());
  await idbSet<Record<string, ChatSession>>('chats', {});
}

async function getChatsMap(): Promise<Record<string, ChatSession>> {
  await ensureSeeded();
  return idbGet<Record<string, ChatSession>>('chats', {});
}

async function saveChatToMap(session: ChatSession): Promise<ChatSession> {
  const map = await getChatsMap();
  session.updatedAt = Date.now();
  map[session.id] = session;
  await idbSet('chats', map);
  return session;
}

// Optional client-side PIN lock stored in IndexedDB + sessionStorage unlock flag
const SESSION_UNLOCK_KEY = 'nocturne_static_unlocked';

async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const hashBuf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const clientApi = {
  // Auth (optional local browser PIN lock)
  getAuthStatus: async () => {
    await ensureSeeded();
    const pinHash = await idbGet<string | null>('local_pin_hash', null);
    if (!pinHash) {
      return { authenticated: true, locked: false, isExternal: false };
    }
    const unlocked = localStorage.getItem(SESSION_UNLOCK_KEY) === pinHash;
    return { authenticated: unlocked, locked: !unlocked, isExternal: true };
  },
  login: async (passcode: string) => {
    const pinHash = await idbGet<string | null>('local_pin_hash', null);
    if (!pinHash) return { ok: true, authenticated: true };
    const candidate = await sha256Hex(passcode.trim());
    if (candidate !== pinHash) {
      throw new Error('비밀번호가 올바르지 않습니다.');
    }
    localStorage.setItem(SESSION_UNLOCK_KEY, pinHash);
    return { ok: true, authenticated: true };
  },
  logout: async () => {
    localStorage.removeItem(SESSION_UNLOCK_KEY);
    return { ok: true };
  },
  changePasscode: async (passcode: string) => {
    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      throw new Error('비밀번호는 최소 4자리 이상이어야 합니다.');
    }
    const hash = await sha256Hex(trimmed);
    await idbSet('local_pin_hash', hash);
    localStorage.setItem(SESSION_UNLOCK_KEY, hash);
    return { ok: true };
  },

  // Settings
  getSettings: async (): Promise<ApiSettings> => {
    await ensureSeeded();
    const saved = await idbGet<Partial<ApiSettings>>('settings', {});
    return { ...defaultSettings(), ...saved };
  },
  saveSettings: async (patch: Partial<ApiSettings>): Promise<ApiSettings> => {
    const merged = { ...(await clientApi.getSettings()), ...patch };
    await idbSet('settings', merged);
    return merged;
  },
  testConnection: async (baseUrl: string, apiKey: string) => {
    const url = normalizeBaseUrl(baseUrl);
    if (!url) return { ok: false, error: 'API Base URL이 비어 있습니다.' };
    const t0 = Date.now();
    try {
      const res = await fetch(`${url}/models`, {
        method: 'GET',
        headers: buildHeaders(apiKey, url),
      });
      const elapsed = Date.now() - t0;
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return { ok: false, error: `연결 오류 (${res.status}): ${text.slice(0, 180)}` };
      }
      const json = (await res.json().catch(() => ({}))) as { data?: unknown[] };
      const count = Array.isArray(json.data) ? json.data.length : 0;
      return {
        ok: true,
        modelCount: count,
        message: `연결 성공! (${elapsed}ms · 모델 ${count}개 확인)`,
      };
    } catch (err) {
      return {
        ok: false,
        error: `연결 실패 (CORS 또는 네트워크 오류): ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  },
  fetchModels: async (baseUrl: string, apiKey: string): Promise<{ models: ModelOption[] }> => {
    const url = normalizeBaseUrl(baseUrl);
    if (!url) throw new Error('API Base URL을 입력해 주세요.');
    const res = await fetch(`${url}/models`, {
      method: 'GET',
      headers: buildHeaders(apiKey, url),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`모델 목록 조회 실패 (${res.status}): ${text.slice(0, 200)}`);
    }
    const json = (await res.json()) as { data?: Array<{ id?: string; name?: string }> };
    const models: ModelOption[] = (json.data || [])
      .filter((x) => Boolean(x.id))
      .map((x) => ({ id: x.id!, name: x.name || x.id! }))
      .sort((a, b) => a.id.localeCompare(b.id));
    return { models };
  },

  // Upload (in static mode, keep clean Data URL in IndexedDB)
  uploadImage: async (dataUrl: string): Promise<{ url: string }> => {
    if (!dataUrl.startsWith('data:image/')) {
      throw new Error('지원하지 않는 이미지 형식입니다.');
    }
    return { url: dataUrl };
  },

  // Characters
  getCharacters: async (): Promise<Character[]> => {
    await ensureSeeded();
    return idbGet<Character[]>('characters', []);
  },
  createCharacter: async (input: Partial<Character>): Promise<Character> => {
    const now = Date.now();
    const char: Character = {
      id: input.id || uid('char'),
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
        initialSituation: input.statusConfig?.initialSituation || '대화가 시작되었다',
        customInstruction: input.statusConfig?.customInstruction || '',
      },
      createdAt: now,
      updatedAt: now,
    };
    const list = await clientApi.getCharacters();
    list.unshift(char);
    await idbSet('characters', list);
    return char;
  },
  updateCharacter: async (id: string, patch: Partial<Character>): Promise<Character> => {
    const list = await clientApi.getCharacters();
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('캐릭터를 찾을 수 없습니다.');
    const updated: Character = {
      ...list[idx],
      ...patch,
      id: list[idx].id,
      statusConfig: patch.statusConfig
        ? { ...list[idx].statusConfig, ...patch.statusConfig }
        : list[idx].statusConfig,
      updatedAt: Date.now(),
    };
    list[idx] = updated;
    await idbSet('characters', list);
    return updated;
  },
  deleteCharacter: async (id: string): Promise<{ ok: boolean }> => {
    const list = await clientApi.getCharacters();
    await idbSet(
      'characters',
      list.filter((c) => c.id !== id)
    );
    const chats = await getChatsMap();
    for (const [cid, chat] of Object.entries(chats)) {
      if (chat.characterId === id) delete chats[cid];
    }
    await idbSet('chats', chats);
    return { ok: true };
  },
  importCharacter: async (rawObj: unknown): Promise<Character> => {
    const raw = rawObj as Record<string, unknown>;
    const data =
      raw.spec === 'chara_card_v2' && raw.data && typeof raw.data === 'object'
        ? (raw.data as Record<string, unknown>)
        : raw;
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    const tags = Array.isArray(data.tags)
      ? data.tags.filter((t): t is string => typeof t === 'string')
      : [];
    const char = await clientApi.createCharacter({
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
      statusConfig:
        raw.statusConfig && typeof raw.statusConfig === 'object'
          ? (raw.statusConfig as Character['statusConfig'])
          : undefined,
    });
    return char;
  },
  exportCharacter: async (id: string): Promise<Record<string, unknown>> => {
    const chars = await clientApi.getCharacters();
    const char = chars.find((c) => c.id === id);
    if (!char) throw new Error('캐릭터를 찾을 수 없습니다.');
    const lores = (await clientApi.getLorebooks()).filter((l) => l.scope === char.id);
    return {
      spec: 'chara_card_v2',
      spec_version: '2.0',
      statusConfig: char.statusConfig,
      data: {
        name: char.name,
        tagline: char.tagline,
        description: char.description,
        personality: char.personality,
        scenario: char.scenario,
        first_mes: char.firstMessage,
        mes_example: char.exampleDialogue,
        system_prompt: char.systemPromptOverride,
        tags: char.tags,
        character_book:
          lores.length > 0
            ? {
                name: `${char.name} Lorebook`,
                entries: lores.map((l, i) => ({
                  id: i,
                  name: l.title,
                  keys: l.keywords,
                  content: l.content,
                  enabled: l.enabled,
                  constant: l.alwaysOn,
                  insertion_order: l.priority,
                })),
              }
            : undefined,
      },
    };
  },

  // Personas
  getPersonas: async (): Promise<Persona[]> => {
    await ensureSeeded();
    return idbGet<Persona[]>('personas', []);
  },
  createPersona: async (input: Partial<Persona>): Promise<Persona> => {
    const list = await clientApi.getPersonas();
    const now = Date.now();
    const isDefault = input.isDefault ?? list.length === 0;
    if (isDefault) list.forEach((p) => (p.isDefault = false));
    const persona: Persona = {
      id: uid('persona'),
      name: (input.name || '새 페르소나').trim(),
      avatar: input.avatar || '',
      description: input.description || '',
      isDefault,
      createdAt: now,
      updatedAt: now,
    };
    list.push(persona);
    await idbSet('personas', list);
    return persona;
  },
  updatePersona: async (id: string, patch: Partial<Persona>): Promise<Persona> => {
    const list = await clientApi.getPersonas();
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('페르소나를 찾을 수 없습니다.');
    if (patch.isDefault) list.forEach((p) => (p.isDefault = false));
    list[idx] = { ...list[idx], ...patch, id: list[idx].id, updatedAt: Date.now() };
    await idbSet('personas', list);
    return list[idx];
  },
  deletePersona: async (id: string): Promise<{ ok: boolean }> => {
    const list = (await clientApi.getPersonas()).filter((p) => p.id !== id);
    if (list.length > 0 && !list.some((p) => p.isDefault)) list[0].isDefault = true;
    await idbSet('personas', list);
    return { ok: true };
  },

  // Lorebooks
  getLorebooks: async (): Promise<LorebookEntry[]> => {
    await ensureSeeded();
    return idbGet<LorebookEntry[]>('lorebooks', []);
  },
  createLorebook: async (input: Partial<LorebookEntry>): Promise<LorebookEntry> => {
    const list = await clientApi.getLorebooks();
    const now = Date.now();
    const entry: LorebookEntry = {
      id: uid('lore'),
      title: (input.title || '새 로어북 항목').trim(),
      keywords: Array.isArray(input.keywords) ? input.keywords.filter(Boolean) : [],
      content: input.content || '',
      enabled: input.enabled ?? true,
      alwaysOn: input.alwaysOn ?? false,
      scope: input.scope || 'global',
      priority: Math.max(1, Math.min(100, Number(input.priority ?? 50))),
      scanDepth: Math.max(1, Math.min(30, Number(input.scanDepth ?? 6))),
      createdAt: now,
      updatedAt: now,
    };
    list.unshift(entry);
    await idbSet('lorebooks', list);
    return entry;
  },
  updateLorebook: async (id: string, patch: Partial<LorebookEntry>): Promise<LorebookEntry> => {
    const list = await clientApi.getLorebooks();
    const idx = list.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error('로어북 항목을 찾을 수 없습니다.');
    list[idx] = { ...list[idx], ...patch, id: list[idx].id, updatedAt: Date.now() };
    await idbSet('lorebooks', list);
    return list[idx];
  },
  deleteLorebook: async (id: string): Promise<{ ok: boolean }> => {
    const list = (await clientApi.getLorebooks()).filter((e) => e.id !== id);
    await idbSet('lorebooks', list);
    return { ok: true };
  },

  // Prompt Modules
  getModules: async (): Promise<PromptModule[]> => {
    await ensureSeeded();
    const mods = await idbGet<PromptModule[] | null>('modules', null);
    if (!mods) {
      const def = defaultModules();
      await idbSet('modules', def);
      return def;
    }
    return mods;
  },
  createModule: async (input: Partial<PromptModule>): Promise<PromptModule> => {
    const list = await clientApi.getModules();
    const now = Date.now();
    const mod: PromptModule = {
      id: uid('mod'),
      title: (input.title || '새 프롬프트 스위치').trim(),
      category: input.category || 'custom',
      description: (input.description || '').trim(),
      prompt: input.prompt || '',
      enabled: input.enabled ?? true,
      position: input.position || 'bottom',
      createdAt: now,
      updatedAt: now,
    };
    list.push(mod);
    await idbSet('modules', list);
    return mod;
  },
  updateModule: async (id: string, patch: Partial<PromptModule>): Promise<PromptModule> => {
    const list = await clientApi.getModules();
    const idx = list.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error('모듈을 찾을 수 없습니다.');
    list[idx] = {
      ...list[idx],
      ...patch,
      id: list[idx].id,
      builtInKey: list[idx].builtInKey,
      updatedAt: Date.now(),
    };
    await idbSet('modules', list);
    return list[idx];
  },
  deleteModule: async (id: string): Promise<{ ok: boolean }> => {
    const list = (await clientApi.getModules()).filter((m) => m.id !== id);
    await idbSet('modules', list);
    return { ok: true };
  },

  // Chats
  listChats: async (characterId?: string): Promise<ChatSessionSummary[]> => {
    const map = await getChatsMap();
    const summaries: ChatSessionSummary[] = [];
    for (const chat of Object.values(map)) {
      if (characterId && chat.characterId !== characterId) continue;
      const last = chat.messages[chat.messages.length - 1];
      summaries.push({
        id: chat.id,
        characterId: chat.characterId,
        personaId: chat.personaId,
        title: chat.title,
        messageCount: chat.messages.length,
        lastMessagePreview: last ? last.content.slice(0, 70) : '',
        updatedAt: chat.updatedAt,
        createdAt: chat.createdAt,
      });
    }
    return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
  },
  createChat: async (
    characterId: string,
    personaId?: string | null,
    title?: string
  ): Promise<ChatSession> => {
    const chars = await clientApi.getCharacters();
    const char = chars.find((c) => c.id === characterId);
    if (!char) throw new Error('캐릭터를 찾을 수 없습니다.');
    const personas = await clientApi.getPersonas();
    const persona =
      (personaId ? personas.find((p) => p.id === personaId) : null) ||
      personas.find((p) => p.isDefault) ||
      personas[0] ||
      null;
    const now = Date.now();
    const userName = persona?.name || '당신';
    const initialStatus: StatusState = {
      affection: char.statusConfig?.initialAffection ?? 30,
      emotion: char.statusConfig?.initialEmotion || '평온함',
      location: char.statusConfig?.initialLocation || '미정',
      situation: char.statusConfig?.initialSituation || '대화가 시작되었다',
      innerThought: '',
      updatedAt: now,
    };
    const messages: ChatMessage[] = [];
    const statusHistory: ChatSession['statusHistory'] = [];
    if (char.firstMessage.trim()) {
      const rendered = char.firstMessage
        .replace(/\{\{user\}\}/gi, userName)
        .replace(/\{\{char\}\}/gi, char.name);
      const mid = uid('msg');
      messages.push({
        id: mid,
        role: 'assistant',
        content: rendered,
        swipes: [{ content: rendered, rawContent: rendered, statusSnapshot: initialStatus, createdAt: now }],
        activeSwipeIndex: 0,
        createdAt: now,
        updatedAt: now,
      });
      statusHistory.push({
        messageId: mid,
        affection: initialStatus.affection,
        emotion: initialStatus.emotion,
        location: initialStatus.location,
        timestamp: now,
      });
    }
    const session: ChatSession = {
      id: uid('chat'),
      characterId: char.id,
      personaId: persona?.id || null,
      title:
        title?.trim() ||
        `${char.name}와의 대화 (${new Date(now).toLocaleDateString('ko-KR', {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })})`,
      messages,
      memory: { summary: '', pinnedNotes: '' },
      storyClues: [],
      status: initialStatus,
      statusHistory,
      lastTriggeredLoreIds: [],
      createdAt: now,
      updatedAt: now,
    };
    return saveChatToMap(session);
  },
  getChat: async (id: string): Promise<ChatSession> => {
    const map = await getChatsMap();
    const chat = map[id];
    if (!chat) throw new Error('대화를 찾을 수 없습니다.');
    if (!Array.isArray(chat.storyClues)) chat.storyClues = [];
    return chat;
  },
  updateChat: async (
    id: string,
    patch: Partial<Pick<ChatSession, 'title' | 'personaId' | 'memory' | 'storyClues' | 'status'>>
  ): Promise<ChatSession> => {
    const chat = await clientApi.getChat(id);
    if (typeof patch.title === 'string') chat.title = patch.title.trim() || chat.title;
    if (patch.personaId !== undefined) chat.personaId = patch.personaId;
    if (patch.memory) chat.memory = { ...chat.memory, ...patch.memory, updatedAt: Date.now() };
    if (Array.isArray(patch.storyClues)) chat.storyClues = patch.storyClues.filter(Boolean);
    if (patch.status) {
      chat.status = {
        ...chat.status,
        ...patch.status,
        affection: Math.max(0, Math.min(100, Math.round(Number(patch.status.affection ?? chat.status.affection)))),
        updatedAt: Date.now(),
      };
    }
    return saveChatToMap(chat);
  },
  deleteChat: async (id: string): Promise<{ ok: boolean }> => {
    const map = await getChatsMap();
    delete map[id];
    await idbSet('chats', map);
    return { ok: true };
  },
  patchMessage: async (
    chatId: string,
    msgId: string,
    patch: { content?: string; activeSwipeIndex?: number }
  ): Promise<ChatSession> => {
    const chat = await clientApi.getChat(chatId);
    const msg = chat.messages.find((m) => m.id === msgId);
    if (!msg) throw new Error('메시지를 찾을 수 없습니다.');
    if (typeof patch.activeSwipeIndex === 'number') {
      const idx = Math.max(0, Math.min(msg.swipes.length - 1, patch.activeSwipeIndex));
      msg.activeSwipeIndex = idx;
      const swipe = msg.swipes[idx];
      if (swipe) {
        msg.content = swipe.content;
        if (swipe.statusSnapshot && chat.messages[chat.messages.length - 1]?.id === msg.id) {
          chat.status = { ...swipe.statusSnapshot };
        }
      }
      msg.updatedAt = Date.now();
    }
    if (typeof patch.content === 'string') {
      msg.content = patch.content;
      if (msg.swipes[msg.activeSwipeIndex]) {
        msg.swipes[msg.activeSwipeIndex].content = patch.content;
      } else {
        msg.swipes = [{ content: patch.content, createdAt: Date.now() }];
        msg.activeSwipeIndex = 0;
      }
      msg.updatedAt = Date.now();
    }
    return saveChatToMap(chat);
  },
  deleteMessage: async (chatId: string, msgId: string, truncate = false): Promise<ChatSession> => {
    const chat = await clientApi.getChat(chatId);
    const idx = chat.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) throw new Error('메시지를 찾을 수 없습니다.');
    if (truncate) chat.messages = chat.messages.slice(0, idx);
    else chat.messages.splice(idx, 1);
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      const snap = chat.messages[i].swipes[chat.messages[i].activeSwipeIndex]?.statusSnapshot;
      if (snap) {
        chat.status = { ...snap };
        break;
      }
    }
    return saveChatToMap(chat);
  },
  getContextPreview: async (chatId: string): Promise<ContextPreview> => {
    const chat = await clientApi.getChat(chatId);
    const [settings, chars, personas, lorebooks, modules] = await Promise.all([
      clientApi.getSettings(),
      clientApi.getCharacters(),
      clientApi.getPersonas(),
      clientApi.getLorebooks(),
      clientApi.getModules(),
    ]);
    const char = chars.find((c) => c.id === chat.characterId);
    if (!char) throw new Error('캐릭터를 찾을 수 없습니다.');
    const persona =
      personas.find((p) => p.id === chat.personaId) || personas.find((p) => p.isDefault) || null;
    return buildChatPrompt({
      settings,
      character: char,
      persona,
      lorebooks,
      modules,
      session: chat,
      messagesForContext: chat.messages,
      mode: 'send',
    }).preview;
  },
  summarizeChat: async (chatId: string): Promise<ChatSession> => {
    const chat = await clientApi.getChat(chatId);
    const [settings, chars, personas] = await Promise.all([
      clientApi.getSettings(),
      clientApi.getCharacters(),
      clientApi.getPersonas(),
    ]);
    const char = chars.find((c) => c.id === chat.characterId);
    if (!char) throw new Error('캐릭터를 찾을 수 없습니다.');
    const baseUrl = normalizeBaseUrl(settings.baseUrl);
    if (!baseUrl || !settings.model.trim()) {
      throw new Error('먼저 API 설정에서 서버 주소와 모델을 설정해 주세요.');
    }
    const persona =
      personas.find((p) => p.id === chat.personaId) || personas.find((p) => p.isDefault) || null;
    const userName = persona?.name || '당신';
    const transcript = chat.messages
      .slice(-40)
      .map((m) => `${m.role === 'user' ? userName : char.name}: ${m.content}`)
      .join('\n\n');
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: buildHeaders(settings.apiKey, baseUrl),
      body: JSON.stringify({
        model: settings.model.trim(),
        messages: [
          {
            role: 'system',
            content:
              '역할극(RP) 대화의 장기 기억을 정리하는 기록자입니다. 핵심 사건, 관계 변화, 약속, 감정선, 장소 이동, 중요한 비밀만 한국어로 8~12줄 이내 항목별 요약해 주세요.',
          },
          {
            role: 'user',
            content: `${
              chat.memory.summary.trim() ? `[기존 요약]\n${chat.memory.summary.trim()}\n\n` : ''
            }[최근 대화]\n${transcript}\n\n위 내용을 통합해 최신 장기 기억 요약을 작성해 주세요.`,
          },
        ],
        temperature: 0.3,
        max_tokens: 700,
        stream: false,
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`요약 실패 (${res.status}): ${txt.slice(0, 180)}`);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const summaryText = data.choices?.[0]?.message?.content?.trim();
    if (!summaryText) throw new Error('빈 요약 응답을 받았습니다.');
    chat.memory = {
      ...chat.memory,
      summary: summaryText,
      summarizedUpToMessageId: chat.messages[chat.messages.length - 1]?.id,
      updatedAt: Date.now(),
    };
    return saveChatToMap(chat);
  },

  // Full Backup Export / Import
  exportBackup: async (includeApiKey: boolean): Promise<BackupBundle> => {
    const [settings, characters, personas, lorebooks, modules, chatsMap] = await Promise.all([
      clientApi.getSettings(),
      clientApi.getCharacters(),
      clientApi.getPersonas(),
      clientApi.getLorebooks(),
      clientApi.getModules(),
      getChatsMap(),
    ]);
    return {
      version: 1,
      exportedAt: Date.now(),
      settings: includeApiKey ? settings : { ...settings, apiKey: '' },
      characters,
      personas,
      lorebooks,
      modules,
      chats: Object.values(chatsMap),
    };
  },
  importBackup: async (bundle: Partial<BackupBundle>) => {
    if (!bundle || !Array.isArray(bundle.characters)) {
      throw new Error('올바른 Nocturne Studio 백업 파일이 아닙니다.');
    }
    if (bundle.settings) {
      const cur = await clientApi.getSettings();
      const merged = { ...cur, ...bundle.settings };
      if (!bundle.settings.apiKey && cur.apiKey) merged.apiKey = cur.apiKey;
      await idbSet('settings', merged);
    }
    await idbSet('characters', bundle.characters);
    if (Array.isArray(bundle.personas)) await idbSet('personas', bundle.personas);
    if (Array.isArray(bundle.lorebooks)) await idbSet('lorebooks', bundle.lorebooks);
    if (Array.isArray(bundle.modules)) await idbSet('modules', bundle.modules);
    if (Array.isArray(bundle.chats)) {
      const map: Record<string, ChatSession> = {};
      for (const c of bundle.chats) map[c.id] = c;
      await idbSet('chats', map);
    }
    return {
      ok: true,
      counts: {
        characters: bundle.characters.length,
        personas: bundle.personas?.length || 0,
        lorebooks: bundle.lorebooks?.length || 0,
        modules: bundle.modules?.length || 0,
        chats: bundle.chats?.length || 0,
      },
    };
  },
};

export async function clientStreamChatTurn(
  chatId: string,
  params: {
    mode: 'send' | 'regenerate' | 'continue';
    userText?: string;
    directorNote?: string;
  },
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const [chat, settings, chars, personas, lorebooks, modules] = await Promise.all([
    clientApi.getChat(chatId),
    clientApi.getSettings(),
    clientApi.getCharacters(),
    clientApi.getPersonas(),
    clientApi.getLorebooks(),
    clientApi.getModules(),
  ]);
  const char = chars.find((c) => c.id === chat.characterId);
  if (!char) {
    callbacks.onError?.('캐릭터를 찾을 수 없습니다.');
    return;
  }
  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  if (!baseUrl || !settings.model.trim()) {
    callbacks.onError?.('먼저 [API 설정]에서 OpenRouter 키와 모델을 설정해 주세요.');
    return;
  }
  if (baseUrl.includes('openrouter.ai') && !settings.apiKey.trim()) {
    callbacks.onError?.('OpenRouter API 키가 비어 있습니다. [API 설정]에서 키를 입력해 주세요.');
    return;
  }

  const persona =
    personas.find((p) => p.id === chat.personaId) || personas.find((p) => p.isDefault) || null;
  let messagesForContext: ChatMessage[] = [...chat.messages];
  let targetAssistantMsg: ChatMessage | null = null;
  let baseStatusForParse: StatusState = { ...chat.status };

  if (params.mode === 'send' && params.userText?.trim()) {
    const now = Date.now();
    const userMsg: ChatMessage = {
      id: uid('msg'),
      role: 'user',
      content: params.userText.trim(),
      swipes: [{ content: params.userText.trim(), createdAt: now }],
      activeSwipeIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    chat.messages.push(userMsg);
    await saveChatToMap(chat);
    messagesForContext = [...chat.messages];
    callbacks.onUserMessage?.({ ...chat });
  } else if (params.mode === 'regenerate') {
    const last = chat.messages[chat.messages.length - 1];
    if (last && last.role === 'assistant') {
      targetAssistantMsg = last;
      messagesForContext = chat.messages.slice(0, -1);
      for (let i = chat.messages.length - 2; i >= 0; i--) {
        const snap = chat.messages[i].swipes[chat.messages[i].activeSwipeIndex]?.statusSnapshot;
        if (snap) {
          baseStatusForParse = { ...snap };
          break;
        }
      }
    }
  } else if (params.mode === 'continue') {
    const last = chat.messages[chat.messages.length - 1];
    if (last && last.role === 'assistant') {
      targetAssistantMsg = last;
      messagesForContext = [...chat.messages];
    }
  }

  const { openAiMessages, preview } = buildChatPrompt({
    settings,
    character: char,
    persona,
    lorebooks,
    modules,
    session: chat,
    messagesForContext,
    mode: params.mode,
    directorNote: params.directorNote,
  });

  callbacks.onMeta?.(preview);

  const payload: Record<string, unknown> = {
    model: settings.model.trim(),
    messages: openAiMessages,
    temperature: settings.temperature,
    top_p: settings.topP,
    max_tokens: settings.maxTokens,
    stream: true,
  };
  if (settings.frequencyPenalty > 0) payload.frequency_penalty = settings.frequencyPenalty;
  if (settings.presencePenalty > 0) payload.presence_penalty = settings.presencePenalty;
  if (!baseUrl.includes('api.openai.com') && !baseUrl.includes('generativelanguage.googleapis.com')) {
    if (settings.minP > 0) payload.min_p = settings.minP;
    if (settings.repetitionPenalty > 1) payload.repetition_penalty = settings.repetitionPenalty;
  }

  const upstream = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(settings.apiKey, baseUrl),
    body: JSON.stringify(payload),
    signal,
  });

  if (!upstream.ok) {
    const errText = await upstream.text().catch(() => '');
    let hint = '';
    if (upstream.status === 401) hint = ' (API 키를 확인해 주세요)';
    if (upstream.status === 402)
      hint = ' (OpenRouter 크레딧이 부족합니다. :nitro를 떼거나 크레딧을 충전해 주세요)';
    if (upstream.status === 404) hint = ' (모델 ID를 확인해 주세요)';
    callbacks.onError?.(`AI 응답 오류 (${upstream.status})${hint}: ${errText.slice(0, 220)}`);
    return;
  }

  let fullRaw = '';
  const statusFilter = new StreamingStatusFilter();

  if (upstream.body) {
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let sseBuf = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuf += decoder.decode(value, { stream: true });
      const lines = sseBuf.split(/\r?\n/);
      sseBuf = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{ delta?: { content?: string; text?: string }; text?: string }>;
            error?: { message?: string };
          };
          if (parsed.error?.message) {
            callbacks.onError?.(parsed.error.message);
            return;
          }
          const token =
            parsed.choices?.[0]?.delta?.content ??
            parsed.choices?.[0]?.delta?.text ??
            parsed.choices?.[0]?.text ??
            '';
          if (token) {
            fullRaw += token;
            const visible = statusFilter.push(token);
            if (visible) callbacks.onDelta?.(visible);
          }
        } catch {}
      }
    }
    const flushed = statusFilter.flush();
    if (flushed) callbacks.onDelta?.(flushed);
  }

  const { cleanText: afterClues, clues: parsedClues } = parseCluesBlock(fullRaw);
  const { cleanText, status: parsedStatus } = parseStatusBlock(afterClues, baseStatusForParse);
  const now = Date.now();
  let nextStatus = chat.status;

  if (parsedClues !== null) chat.storyClues = parsedClues;
  if (char.statusConfig?.enabled && parsedStatus) {
    nextStatus = parsedStatus;
    chat.status = parsedStatus;
  }

  let savedMsg: ChatMessage;
  if (params.mode === 'regenerate' && targetAssistantMsg) {
    targetAssistantMsg.swipes.push({
      content: cleanText,
      rawContent: fullRaw,
      statusSnapshot: char.statusConfig?.enabled ? { ...nextStatus } : undefined,
      createdAt: now,
    });
    targetAssistantMsg.activeSwipeIndex = targetAssistantMsg.swipes.length - 1;
    targetAssistantMsg.content = cleanText;
    targetAssistantMsg.updatedAt = now;
    savedMsg = targetAssistantMsg;
  } else if (params.mode === 'continue' && targetAssistantMsg) {
    const sep = targetAssistantMsg.content.endsWith('\n') || cleanText.startsWith('\n') ? '' : '\n\n';
    const combined = `${targetAssistantMsg.content}${sep}${cleanText}`.trim();
    targetAssistantMsg.content = combined;
    if (targetAssistantMsg.swipes[targetAssistantMsg.activeSwipeIndex]) {
      targetAssistantMsg.swipes[targetAssistantMsg.activeSwipeIndex].content = combined;
      targetAssistantMsg.swipes[targetAssistantMsg.activeSwipeIndex].statusSnapshot =
        char.statusConfig?.enabled ? { ...nextStatus } : undefined;
    }
    targetAssistantMsg.updatedAt = now;
    savedMsg = targetAssistantMsg;
  } else {
    savedMsg = {
      id: uid('msg'),
      role: 'assistant',
      content: cleanText,
      swipes: [
        {
          content: cleanText,
          rawContent: fullRaw,
          statusSnapshot: char.statusConfig?.enabled ? { ...nextStatus } : undefined,
          createdAt: now,
        },
      ],
      activeSwipeIndex: 0,
      createdAt: now,
      updatedAt: now,
    };
    chat.messages.push(savedMsg);
  }

  if (char.statusConfig?.enabled && parsedStatus) {
    chat.statusHistory.push({
      messageId: savedMsg.id,
      affection: parsedStatus.affection,
      emotion: parsedStatus.emotion,
      location: parsedStatus.location,
      timestamp: now,
    });
    if (chat.statusHistory.length > 50) chat.statusHistory = chat.statusHistory.slice(-50);
  }

  chat.lastTriggeredLoreIds = preview.triggeredLoreIds;
  await saveChatToMap(chat);
  callbacks.onDone?.({
    session: { ...chat },
    preview,
    statusUpdated: Boolean(char.statusConfig?.enabled && parsedStatus),
  });
}
