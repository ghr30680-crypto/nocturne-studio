import type {
  ApiSettings,
  BackupBundle,
  Character,
  ChatSession,
  ChatSessionSummary,
  ContextPreview,
  LorebookEntry,
  ModelOption,
  Persona,
  PromptModule,
} from '../shared/types.ts';
import { clientApi, clientStreamChatTurn } from './clientEngine.ts';

export const IS_STATIC_MODE = import.meta.env.VITE_STATIC_MODE === 'true';

async function jsonRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `요청 실패 (${res.status})`);
  }
  return data as T;
}

const serverApi = {
  // Auth
  getAuthStatus: () =>
    jsonRequest<{ authenticated: boolean; locked: boolean; isExternal: boolean }>('/api/auth/status'),
  login: (passcode: string) =>
    jsonRequest<{ ok: boolean; authenticated: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),
  logout: () => jsonRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePasscode: (passcode: string) =>
    jsonRequest<{ ok: boolean }>('/api/auth/passcode', {
      method: 'PUT',
      body: JSON.stringify({ passcode }),
    }),

  // Settings
  getSettings: () => jsonRequest<ApiSettings>('/api/settings'),
  saveSettings: (patch: Partial<ApiSettings>) =>
    jsonRequest<ApiSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  testConnection: (baseUrl: string, apiKey: string) =>
    jsonRequest<{ ok: boolean; message?: string; error?: string; modelCount?: number }>(
      '/api/settings/test',
      {
        method: 'POST',
        body: JSON.stringify({ baseUrl, apiKey }),
      }
    ),
  fetchModels: (baseUrl: string, apiKey: string) =>
    jsonRequest<{ models: ModelOption[] }>('/api/settings/models', {
      method: 'POST',
      body: JSON.stringify({ baseUrl, apiKey }),
    }),

  // Upload
  uploadImage: (dataUrl: string) =>
    jsonRequest<{ url: string }>('/api/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  // Characters
  getCharacters: () => jsonRequest<Character[]>('/api/characters'),
  createCharacter: (input: Partial<Character>) =>
    jsonRequest<Character>('/api/characters', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateCharacter: (id: string, patch: Partial<Character>) =>
    jsonRequest<Character>(`/api/characters/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteCharacter: (id: string) =>
    jsonRequest<{ ok: boolean }>(`/api/characters/${id}`, { method: 'DELETE' }),
  importCharacter: (cardJson: unknown) =>
    jsonRequest<Character>('/api/characters/import', {
      method: 'POST',
      body: JSON.stringify(cardJson),
    }),
  exportCharacter: (id: string) =>
    jsonRequest<Record<string, unknown>>(`/api/characters/${id}/export`),

  // Personas
  getPersonas: () => jsonRequest<Persona[]>('/api/personas'),
  createPersona: (input: Partial<Persona>) =>
    jsonRequest<Persona>('/api/personas', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updatePersona: (id: string, patch: Partial<Persona>) =>
    jsonRequest<Persona>(`/api/personas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deletePersona: (id: string) =>
    jsonRequest<{ ok: boolean }>(`/api/personas/${id}`, { method: 'DELETE' }),

  // Lorebooks
  getLorebooks: () => jsonRequest<LorebookEntry[]>('/api/lorebooks'),
  createLorebook: (input: Partial<LorebookEntry>) =>
    jsonRequest<LorebookEntry>('/api/lorebooks', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateLorebook: (id: string, patch: Partial<LorebookEntry>) =>
    jsonRequest<LorebookEntry>(`/api/lorebooks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteLorebook: (id: string) =>
    jsonRequest<{ ok: boolean }>(`/api/lorebooks/${id}`, { method: 'DELETE' }),

  // Prompt Modules
  getModules: () => jsonRequest<PromptModule[]>('/api/modules'),
  createModule: (input: Partial<PromptModule>) =>
    jsonRequest<PromptModule>('/api/modules', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateModule: (id: string, patch: Partial<PromptModule>) =>
    jsonRequest<PromptModule>(`/api/modules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteModule: (id: string) =>
    jsonRequest<{ ok: boolean }>(`/api/modules/${id}`, { method: 'DELETE' }),

  // Chats
  listChats: (characterId?: string) =>
    jsonRequest<ChatSessionSummary[]>(
      characterId ? `/api/chats?characterId=${encodeURIComponent(characterId)}` : '/api/chats'
    ),
  createChat: (characterId: string, personaId?: string | null, title?: string) =>
    jsonRequest<ChatSession>('/api/chats', {
      method: 'POST',
      body: JSON.stringify({ characterId, personaId, title }),
    }),
  getChat: (id: string) => jsonRequest<ChatSession>(`/api/chats/${id}`),
  updateChat: (
    id: string,
    patch: Partial<Pick<ChatSession, 'title' | 'personaId' | 'memory' | 'storyClues' | 'status'>>
  ) =>
    jsonRequest<ChatSession>(`/api/chats/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteChat: (id: string) =>
    jsonRequest<{ ok: boolean }>(`/api/chats/${id}`, { method: 'DELETE' }),

  patchMessage: (
    chatId: string,
    msgId: string,
    patch: { content?: string; activeSwipeIndex?: number }
  ) =>
    jsonRequest<ChatSession>(`/api/chats/${chatId}/messages/${msgId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteMessage: (chatId: string, msgId: string, truncate = false) =>
    jsonRequest<ChatSession>(
      `/api/chats/${chatId}/messages/${msgId}?truncate=${truncate ? 'true' : 'false'}`,
      { method: 'DELETE' }
    ),

  getContextPreview: (chatId: string) =>
    jsonRequest<ContextPreview>(`/api/chats/${chatId}/context-preview`, {
      method: 'POST',
    }),
  summarizeChat: (chatId: string) =>
    jsonRequest<ChatSession>(`/api/chats/${chatId}/summarize`, {
      method: 'POST',
    }),

  // Backup
  exportBackup: (includeApiKey: boolean) =>
    jsonRequest<BackupBundle>(
      `/api/backup/export?includeApiKey=${includeApiKey ? 'true' : 'false'}`
    ),
  importBackup: (bundle: Partial<BackupBundle>) =>
    jsonRequest<{
      ok: boolean;
      counts: { characters: number; personas: number; lorebooks: number; modules: number; chats: number };
    }>('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(bundle),
    }),
};

export const api = IS_STATIC_MODE ? clientApi : serverApi;

export interface StreamCallbacks {
  onUserMessage?: (session: ChatSession) => void;
  onMeta?: (preview: ContextPreview) => void;
  onDelta?: (text: string) => void;
  onDone?: (payload: {
    session: ChatSession;
    preview: ContextPreview;
    statusUpdated: boolean;
  }) => void;
  onError?: (error: string) => void;
}

export async function streamChatTurn(
  chatId: string,
  params: {
    mode: 'send' | 'regenerate' | 'continue';
    userText?: string;
    directorNote?: string;
  },
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  if (IS_STATIC_MODE) {
    return clientStreamChatTurn(chatId, params, callbacks, signal);
  }

  const res = await fetch(`/api/chats/${chatId}/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    callbacks.onError?.((data as { error?: string }).error || `오류 (${res.status})`);
    return;
  }

  if (!res.body) {
    callbacks.onError?.('스트리밍 응답 본문을 읽을 수 없습니다.');
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let currentEvent = 'message';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';

    for (const block of blocks) {
      const lines = block.split(/\r?\n/);
      currentEvent = 'message';
      let dataStr = '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }

      if (!dataStr) continue;
      try {
        const parsed = JSON.parse(dataStr);
        if (currentEvent === 'userMessage') {
          callbacks.onUserMessage?.(parsed.session);
        } else if (currentEvent === 'meta') {
          callbacks.onMeta?.(parsed.preview);
        } else if (currentEvent === 'delta') {
          callbacks.onDelta?.(parsed.text || '');
        } else if (currentEvent === 'done') {
          callbacks.onDone?.(parsed);
        } else if (currentEvent === 'error') {
          callbacks.onError?.(parsed.error || '알 수 없는 오류');
        }
      } catch {
        // Ignore malformed partial chunks
      }
    }
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('파일을 읽을 수 없습니다.'));
    reader.readAsDataURL(file);
  });
}
