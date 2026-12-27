import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import cors from 'cors';
import express from 'express';
import type { BackupBundle, ChatMessage, ChatSession, ModelOption, StatusState } from '../shared/types.ts';
import {
  checkRateLimit,
  clearAuthCookie,
  clearFailedAttempts,
  getClientKey,
  initAuth,
  isDirectLocalhostRequest,
  isRequestAuthenticated,
  recordFailedAttempt,
  requireAuthMiddleware,
  setAuthCookie,
  updatePasscode,
  verifyPasscode,
} from './auth.ts';
import {
  buildChatPrompt,
  parseCluesBlock,
  parseStatusBlock,
  StreamingStatusFilter,
} from './promptEngine.ts';
import {
  createCharacter,
  createChatSession,
  createLorebookEntry,
  createModule,
  createPersona,
  deleteCharacter,
  deleteChat,
  deleteLorebookEntry,
  deleteModule,
  deletePersona,
  getCharacterById,
  getCharacters,
  getChat,
  getLorebooks,
  getModules,
  getPersonas,
  getSettings,
  importCharacterCard,
  initStorage,
  listChatSummaries,
  PROJECT_ROOT,
  saveCharacters,
  saveChat,
  saveLorebooks,
  saveModules,
  savePersonas,
  saveSettings,
  saveUploadedImage,
  updateCharacter,
  updateLorebookEntry,
  updateModule,
  updatePersona,
  UPLOADS_DIR,
} from './storage.ts';

initStorage();
const { generatedPasscode } = initAuth();
if (generatedPasscode) {
  console.log(`Initial remote passcode created (stored in data/.initial-passcode.txt): ${generatedPasscode}`);
}

const app = express();
const PORT = Number(process.env.PORT || 3100);

app.use(cors());
app.use(express.json({ limit: '15mb' }));

// --- Public Auth & Health Endpoints ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'Nocturne Studio' });
});

app.get('/api/auth/status', (req, res) => {
  const isLocal = isDirectLocalhostRequest(req);
  const authenticated = isRequestAuthenticated(req);
  res.json({
    authenticated,
    locked: !authenticated,
    isExternal: !isLocal,
  });
});

app.post('/api/auth/login', (req, res) => {
  const clientKey = getClientKey(req);
  const limit = checkRateLimit(clientKey);
  if (!limit.allowed) {
    res.status(429).json({
      error: `비밀번호를 여러 번 틀렸습니다. ${limit.retryAfterSec}초 후에 다시 시도해 주세요.`,
    });
    return;
  }
  const passcode = String(req.body?.passcode || '');
  if (!verifyPasscode(passcode)) {
    recordFailedAttempt(clientKey);
    res.status(401).json({ error: '비밀번호가 올바르지 않습니다.' });
    return;
  }
  clearFailedAttempts(clientKey);
  setAuthCookie(res, req);
  res.json({ ok: true, authenticated: true });
});

app.post('/api/auth/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

// Protect all other /api/* and /uploads/* routes for non-localhost / tunnel traffic
app.use('/api', requireAuthMiddleware);
app.use('/uploads', requireAuthMiddleware, express.static(UPLOADS_DIR));

app.put('/api/auth/passcode', (req, res) => {
  try {
    const nextPasscode = String(req.body?.passcode || '');
    updatePasscode(nextPasscode);
    setAuthCookie(res, req);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '비밀번호 변경 실패' });
  }
});

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function buildProviderHeaders(apiKey: string, baseUrl: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  if (baseUrl.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = 'http://localhost:3100';
    headers['X-Title'] = 'Nocturne Studio';
  }
  return headers;
}

function formatProviderError(err: unknown, baseUrl: string): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('ECONNREFUSED') || msg.includes('fetch failed')) {
    return `AI 서버(${baseUrl})에 연결할 수 없습니다. 로컬 서버(LM Studio / Ollama / KoboldCPP)가 켜져 있는지 또는 인터넷 연결과 주소를 확인해 주세요.`;
  }
  return msg;
}

// --- Settings ---
app.get('/api/settings', (_req, res) => {
  res.json(getSettings());
});

app.put('/api/settings', (req, res) => {
  const updated = saveSettings(req.body || {});
  res.json(updated);
});

app.post('/api/settings/models', async (req, res) => {
  const current = getSettings();
  const baseUrl = normalizeBaseUrl(req.body?.baseUrl ?? current.baseUrl);
  const apiKey = String(req.body?.apiKey ?? current.apiKey ?? '');

  if (!baseUrl) {
    res.status(400).json({ error: 'API Base URL을 입력해 주세요.' });
    return;
  }

  try {
    const response = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: buildProviderHeaders(apiKey, baseUrl),
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      res.status(response.status).json({
        error: `모델 목록 조회 실패 (${response.status}): ${text.slice(0, 200)}`,
      });
      return;
    }

    const json = (await response.json()) as {
      data?: Array<{ id?: string; name?: string }>;
      models?: Array<{ name?: string; model?: string }>;
    };

    const list: ModelOption[] = [];
    if (Array.isArray(json.data)) {
      for (const item of json.data) {
        if (item.id) {
          list.push({ id: item.id, name: item.name || item.id });
        }
      }
    } else if (Array.isArray(json.models)) {
      for (const item of json.models) {
        const id = item.model || item.name;
        if (id) list.push({ id, name: item.name || id });
      }
    }

    list.sort((a, b) => a.id.localeCompare(b.id));
    res.json({ models: list });
  } catch (err) {
    res.status(502).json({ error: formatProviderError(err, baseUrl) });
  }
});

app.post('/api/settings/test', async (req, res) => {
  const current = getSettings();
  const baseUrl = normalizeBaseUrl(req.body?.baseUrl ?? current.baseUrl);
  const apiKey = String(req.body?.apiKey ?? current.apiKey ?? '');

  if (!baseUrl) {
    res.status(400).json({ ok: false, error: 'API Base URL이 비어 있습니다.' });
    return;
  }

  const started = Date.now();
  try {
    const response = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: buildProviderHeaders(apiKey, baseUrl),
      signal: AbortSignal.timeout(10000),
    });

    const elapsed = Date.now() - started;
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      res.json({
        ok: false,
        status: response.status,
        elapsedMs: elapsed,
        error: `연결 오류 (${response.status}): ${text.slice(0, 180)}`,
      });
      return;
    }

    const json = (await response.json().catch(() => ({}))) as { data?: unknown[]; models?: unknown[] };
    const count = Array.isArray(json.data)
      ? json.data.length
      : Array.isArray(json.models)
      ? json.models.length
      : 0;

    res.json({
      ok: true,
      elapsedMs: elapsed,
      modelCount: count,
      message: `연결 성공! (${elapsed}ms · 사용 가능한 모델 ${count}개 확인)`,
    });
  } catch (err) {
    res.json({ ok: false, error: formatProviderError(err, baseUrl) });
  }
});

// --- Upload ---
app.post('/api/upload', (req, res) => {
  try {
    const dataUrl = String(req.body?.dataUrl || '');
    const url = saveUploadedImage(dataUrl);
    res.json({ url });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '이미지 업로드 실패' });
  }
});

// --- Characters ---
app.get('/api/characters', (_req, res) => {
  res.json(getCharacters());
});

app.post('/api/characters', (req, res) => {
  const char = createCharacter(req.body || {});
  res.status(201).json(char);
});

app.put('/api/characters/:id', (req, res) => {
  const updated = updateCharacter(req.params.id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: '캐릭터를 찾을 수 없습니다.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/characters/:id', (req, res) => {
  const ok = deleteCharacter(req.params.id);
  if (!ok) {
    res.status(404).json({ error: '캐릭터를 찾을 수 없습니다.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/characters/import', (req, res) => {
  try {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ error: '올바른 JSON 형식이 아닙니다.' });
      return;
    }
    const char = importCharacterCard(req.body as Record<string, unknown>);
    res.status(201).json(char);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '캐릭터 가져오기 실패' });
  }
});

app.get('/api/characters/:id/export', (req, res) => {
  const char = getCharacterById(req.params.id);
  if (!char) {
    res.status(404).json({ error: '캐릭터를 찾을 수 없습니다.' });
    return;
  }
  const charLores = getLorebooks().filter((l) => l.scope === char.id);
  const v2Card = {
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
        charLores.length > 0
          ? {
              name: `${char.name} Lorebook`,
              entries: charLores.map((l, idx) => ({
                id: idx,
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
  res.json(v2Card);
});

// --- Personas ---
app.get('/api/personas', (_req, res) => {
  res.json(getPersonas());
});

app.post('/api/personas', (req, res) => {
  const persona = createPersona(req.body || {});
  res.status(201).json(persona);
});

app.put('/api/personas/:id', (req, res) => {
  const updated = updatePersona(req.params.id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: '페르소나를 찾을 수 없습니다.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/personas/:id', (req, res) => {
  const ok = deletePersona(req.params.id);
  if (!ok) {
    res.status(404).json({ error: '페르소나를 찾을 수 없습니다.' });
    return;
  }
  res.json({ ok: true });
});

// --- Lorebooks ---
app.get('/api/lorebooks', (_req, res) => {
  res.json(getLorebooks());
});

app.post('/api/lorebooks', (req, res) => {
  const entry = createLorebookEntry(req.body || {});
  res.status(201).json(entry);
});

app.put('/api/lorebooks/:id', (req, res) => {
  const updated = updateLorebookEntry(req.params.id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: '로어북 항목을 찾을 수 없습니다.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/lorebooks/:id', (req, res) => {
  const ok = deleteLorebookEntry(req.params.id);
  if (!ok) {
    res.status(404).json({ error: '로어북 항목을 찾을 수 없습니다.' });
    return;
  }
  res.json({ ok: true });
});

// --- Prompt Modules ---
app.get('/api/modules', (_req, res) => {
  res.json(getModules());
});

app.post('/api/modules', (req, res) => {
  const mod = createModule(req.body || {});
  res.status(201).json(mod);
});

app.put('/api/modules/:id', (req, res) => {
  const updated = updateModule(req.params.id, req.body || {});
  if (!updated) {
    res.status(404).json({ error: '프롬프트 모듈을 찾을 수 없습니다.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/modules/:id', (req, res) => {
  const ok = deleteModule(req.params.id);
  if (!ok) {
    res.status(404).json({ error: '프롬프트 모듈을 찾을 수 없습니다.' });
    return;
  }
  res.json({ ok: true });
});

// --- Chats ---
app.get('/api/chats', (req, res) => {
  const characterId = typeof req.query.characterId === 'string' ? req.query.characterId : undefined;
  res.json(listChatSummaries(characterId));
});

app.post('/api/chats', (req, res) => {
  const characterId = String(req.body?.characterId || '');
  const char = getCharacterById(characterId);
  if (!char) {
    res.status(404).json({ error: '캐릭터를 찾을 수 없습니다.' });
    return;
  }
  const personas = getPersonas();
  const personaId = req.body?.personaId ? String(req.body.personaId) : null;
  const persona =
    (personaId ? personas.find((p) => p.id === personaId) : null) ||
    personas.find((p) => p.isDefault) ||
    personas[0] ||
    null;

  const session = createChatSession(char, persona, req.body?.title);
  res.status(201).json(session);
});

app.get('/api/chats/:id', (req, res) => {
  const chat = getChat(req.params.id);
  if (!chat) {
    res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    return;
  }
  res.json(chat);
});

app.put('/api/chats/:id', (req, res) => {
  const chat = getChat(req.params.id);
  if (!chat) {
    res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    return;
  }
  const body = req.body || {};
  if (typeof body.title === 'string') chat.title = body.title.trim() || chat.title;
  if (body.personaId !== undefined) chat.personaId = body.personaId;
  if (body.memory && typeof body.memory === 'object') {
    chat.memory = { ...chat.memory, ...body.memory, updatedAt: Date.now() };
  }
  if (Array.isArray(body.storyClues)) {
    chat.storyClues = body.storyClues
      .map((s: unknown) => String(s).trim())
      .filter(Boolean);
  }
  if (body.status && typeof body.status === 'object') {
    chat.status = {
      ...chat.status,
      ...body.status,
      affection: Math.max(
        0,
        Math.min(100, Math.round(Number(body.status.affection ?? chat.status.affection)))
      ),
      updatedAt: Date.now(),
    };
  }
  saveChat(chat);
  res.json(chat);
});

app.delete('/api/chats/:id', (req, res) => {
  const ok = deleteChat(req.params.id);
  if (!ok) {
    res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    return;
  }
  res.json({ ok: true });
});

// Edit message or switch swipe
app.patch('/api/chats/:id/messages/:msgId', (req, res) => {
  const chat = getChat(req.params.id);
  if (!chat) {
    res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    return;
  }
  const msg = chat.messages.find((m) => m.id === req.params.msgId);
  if (!msg) {
    res.status(404).json({ error: '메시지를 찾을 수 없습니다.' });
    return;
  }

  if (typeof req.body?.activeSwipeIndex === 'number') {
    const idx = Math.max(0, Math.min(msg.swipes.length - 1, req.body.activeSwipeIndex));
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

  if (typeof req.body?.content === 'string') {
    msg.content = req.body.content;
    if (msg.swipes[msg.activeSwipeIndex]) {
      msg.swipes[msg.activeSwipeIndex].content = req.body.content;
    } else {
      msg.swipes = [{ content: req.body.content, createdAt: Date.now() }];
      msg.activeSwipeIndex = 0;
    }
    msg.updatedAt = Date.now();
  }

  saveChat(chat);
  res.json(chat);
});

// Delete message (single or truncate from this message onwards)
app.delete('/api/chats/:id/messages/:msgId', (req, res) => {
  const chat = getChat(req.params.id);
  if (!chat) {
    res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    return;
  }
  const idx = chat.messages.findIndex((m) => m.id === req.params.msgId);
  if (idx === -1) {
    res.status(404).json({ error: '메시지를 찾을 수 없습니다.' });
    return;
  }

  const truncate = req.query.truncate === 'true';
  if (truncate) {
    chat.messages = chat.messages.slice(0, idx);
  } else {
    chat.messages.splice(idx, 1);
  }

  // Restore latest status snapshot if available
  for (let i = chat.messages.length - 1; i >= 0; i--) {
    const m = chat.messages[i];
    const snap = m.swipes[m.activeSwipeIndex]?.statusSnapshot;
    if (snap) {
      chat.status = { ...snap };
      break;
    }
  }

  saveChat(chat);
  res.json(chat);
});

// Context token preview
app.post('/api/chats/:id/context-preview', (req, res) => {
  const chat = getChat(req.params.id);
  if (!chat) {
    res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    return;
  }
  const char = getCharacterById(chat.characterId);
  if (!char) {
    res.status(404).json({ error: '캐릭터를 찾을 수 없습니다.' });
    return;
  }
  const personas = getPersonas();
  const persona =
    personas.find((p) => p.id === chat.personaId) || personas.find((p) => p.isDefault) || null;

  const { preview } = buildChatPrompt({
    settings: getSettings(),
    character: char,
    persona,
    lorebooks: getLorebooks(),
    modules: getModules(),
    session: chat,
    messagesForContext: chat.messages,
    mode: 'send',
  });
  res.json(preview);
});

// Long-term memory AI summarization
app.post('/api/chats/:id/summarize', async (req, res) => {
  const chat = getChat(req.params.id);
  if (!chat) {
    res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    return;
  }
  const char = getCharacterById(chat.characterId);
  if (!char) {
    res.status(404).json({ error: '캐릭터를 찾을 수 없습니다.' });
    return;
  }
  const settings = getSettings();
  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  if (!baseUrl || !settings.model.trim()) {
    res.status(400).json({ error: '먼저 API 설정에서 서버 주소와 모델을 설정해 주세요.' });
    return;
  }
  if (chat.messages.length < 2) {
    res.status(400).json({ error: '요약할 대화가 아직 충분하지 않습니다. (최소 2개 이상)' });
    return;
  }

  const personas = getPersonas();
  const persona =
    personas.find((p) => p.id === chat.personaId) || personas.find((p) => p.isDefault) || null;
  const userName = persona?.name || '당신';

  const transcript = chat.messages
    .slice(-40)
    .map((m) => `${m.role === 'user' ? userName : char.name}: ${m.content}`)
    .join('\n\n');

  const promptMessages = [
    {
      role: 'system',
      content:
        '당신은 역할극(RP) 대화의 장기 기억을 정리하는 기록자입니다. 앞으로의 대화에서 캐릭터가 잊으면 안 되는 핵심 사건, 관계 변화, 약속, 감정선, 장소 이동, 중요한 물건/비밀만 한국어로 간결하게 항목별 요약해 주세요. 불필요한 미사여구는 빼고 8~12줄 이내로 정리하세요.',
    },
    {
      role: 'user',
      content: `${
        chat.memory.summary.trim()
          ? `[기존 장기 기억 요약]\n${chat.memory.summary.trim()}\n\n`
          : ''
      }[최근 대화 기록]\n${transcript}\n\n위 내용을 통합해 최신 장기 기억 요약을 작성해 주세요.`,
    },
  ];

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: buildProviderHeaders(settings.apiKey, baseUrl),
      body: JSON.stringify({
        model: settings.model.trim(),
        messages: promptMessages,
        temperature: 0.3,
        max_tokens: 700,
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      res.status(response.status).json({
        error: `요약 요청 실패 (${response.status}): ${errText.slice(0, 220)}`,
      });
      return;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const summaryText = data.choices?.[0]?.message?.content?.trim();
    if (!summaryText) {
      res.status(502).json({ error: '모델이 빈 요약 응답을 반환했습니다.' });
      return;
    }

    chat.memory = {
      ...chat.memory,
      summary: summaryText,
      summarizedUpToMessageId: chat.messages[chat.messages.length - 1]?.id,
      updatedAt: Date.now(),
    };
    saveChat(chat);
    res.json(chat);
  } catch (err) {
    res.status(502).json({ error: formatProviderError(err, baseUrl) });
  }
});

// --- SSE Streaming Generation Endpoint ---
app.post('/api/chats/:id/stream', async (req, res) => {
  const chat = getChat(req.params.id);
  if (!chat) {
    res.status(404).json({ error: '대화를 찾을 수 없습니다.' });
    return;
  }
  const char = getCharacterById(chat.characterId);
  if (!char) {
    res.status(404).json({ error: '캐릭터를 찾을 수 없습니다.' });
    return;
  }

  const mode = (req.body?.mode || 'send') as 'send' | 'regenerate' | 'continue';
  const userText = typeof req.body?.userText === 'string' ? req.body.userText.trim() : '';
  const directorNote =
    typeof req.body?.directorNote === 'string' ? req.body.directorNote.trim() : '';

  const settings = getSettings();
  const baseUrl = normalizeBaseUrl(settings.baseUrl);
  if (!baseUrl || !settings.model.trim()) {
    res.status(400).json({
      error: 'API 연결 설정이 완료되지 않았습니다. 우측 상단 [API 설정]에서 서버와 모델을 선택해 주세요.',
    });
    return;
  }
  if (baseUrl.includes('openrouter.ai') && !settings.apiKey.trim()) {
    res.status(400).json({
      error: 'OpenRouter API 키가 비어 있습니다. [API 설정]에서 키를 입력하거나 로컬 서버(LM Studio / Ollama)로 전환해 주세요.',
    });
    return;
  }

  // Setup SSE response headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, payload: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    }
  };

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const personas = getPersonas();
    const persona =
      personas.find((p) => p.id === chat.personaId) || personas.find((p) => p.isDefault) || null;

    let messagesForContext: ChatMessage[] = [...chat.messages];
    let targetAssistantMsg: ChatMessage | null = null;
    let baseStatusForParse: StatusState = { ...chat.status };

    if (mode === 'send') {
      if (userText) {
        const now = Date.now();
        const userMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'user',
          content: userText,
          swipes: [{ content: userText, createdAt: now }],
          activeSwipeIndex: 0,
          createdAt: now,
          updatedAt: now,
        };
        chat.messages.push(userMsg);
        saveChat(chat);
        messagesForContext = [...chat.messages];
        sendEvent('userMessage', { message: userMsg, session: chat });
      }
    } else if (mode === 'regenerate') {
      const last = chat.messages[chat.messages.length - 1];
      if (last && last.role === 'assistant') {
        targetAssistantMsg = last;
        messagesForContext = chat.messages.slice(0, -1);
        // Find previous status snapshot before this assistant message
        for (let i = chat.messages.length - 2; i >= 0; i--) {
          const prevSnap = chat.messages[i].swipes[chat.messages[i].activeSwipeIndex]?.statusSnapshot;
          if (prevSnap) {
            baseStatusForParse = { ...prevSnap };
            break;
          }
        }
      }
    } else if (mode === 'continue') {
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
      lorebooks: getLorebooks(),
      modules: getModules(),
      session: chat,
      messagesForContext,
      mode,
      directorNote,
    });

    sendEvent('meta', { preview });

    const requestPayload: Record<string, unknown> = {
      model: settings.model.trim(),
      messages: openAiMessages,
      temperature: settings.temperature,
      top_p: settings.topP,
      max_tokens: settings.maxTokens,
      stream: true,
    };

    if (settings.frequencyPenalty > 0) {
      requestPayload.frequency_penalty = settings.frequencyPenalty;
    }
    if (settings.presencePenalty > 0) {
      requestPayload.presence_penalty = settings.presencePenalty;
    }

    // Pass RP-friendly min_p and repetition_penalty for providers that support them (OpenRouter, KoboldCPP, LM Studio, Ollama, vLLM)
    if (!baseUrl.includes('api.openai.com') && !baseUrl.includes('generativelanguage.googleapis.com')) {
      if (typeof settings.minP === 'number' && settings.minP > 0) {
        requestPayload.min_p = settings.minP;
      }
      if (typeof settings.repetitionPenalty === 'number' && settings.repetitionPenalty > 1) {
        requestPayload.repetition_penalty = settings.repetitionPenalty;
      }
    }

    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: buildProviderHeaders(settings.apiKey, baseUrl),
      body: JSON.stringify(requestPayload),
      signal: abortController.signal,
    });

    if (!upstream.ok) {
      const errBody = await upstream.text().catch(() => '');
      let hint = '';
      if (upstream.status === 401) hint = ' (API 키가 올바른지 확인해 주세요)';
      if (upstream.status === 402) hint = ' (크레딧 잔액이 부족할 수 있습니다)';
      if (upstream.status === 404) hint = ' (모델명 또는 Base URL을 확인해 주세요)';
      sendEvent('error', {
        error: `AI 응답 오류 (${upstream.status})${hint}: ${errBody.slice(0, 260)}`,
      });
      res.end();
      return;
    }

    const contentType = upstream.headers.get('content-type') || '';
    let fullRaw = '';
    const statusFilter = new StreamingStatusFilter();

    if (contentType.includes('application/json')) {
      // Fallback if provider ignored stream:true
      const json = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      fullRaw = json.choices?.[0]?.message?.content || '';
      const visible = statusFilter.push(fullRaw) + statusFilter.flush();
      if (visible) sendEvent('delta', { text: visible });
    } else if (upstream.body) {
      const reader = upstream.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let sseBuffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const lines = sseBuffer.split(/\r?\n/);
        sseBuffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{
                delta?: { content?: string; text?: string };
                text?: string;
              }>;
              error?: { message?: string };
            };
            if (parsed.error?.message) {
              throw new Error(parsed.error.message);
            }
            const token =
              parsed.choices?.[0]?.delta?.content ??
              parsed.choices?.[0]?.delta?.text ??
              parsed.choices?.[0]?.text ??
              '';
            if (token) {
              fullRaw += token;
              const visible = statusFilter.push(token);
              if (visible) {
                sendEvent('delta', { text: visible });
              }
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
              throw parseErr;
            }
          }
        }
      }

      const flushed = statusFilter.flush();
      if (flushed) sendEvent('delta', { text: flushed });
    }

    const { cleanText: afterClues, clues: parsedClues } = parseCluesBlock(fullRaw);
    const { cleanText, status: parsedStatus } = parseStatusBlock(afterClues, baseStatusForParse);
    const now = Date.now();
    let nextStatus = chat.status;

    if (parsedClues !== null) {
      chat.storyClues = parsedClues;
    }
    if (char.statusConfig?.enabled && parsedStatus) {
      nextStatus = parsedStatus;
      chat.status = parsedStatus;
    }

    let savedAssistantMsg: ChatMessage;

    if (mode === 'regenerate' && targetAssistantMsg) {
      targetAssistantMsg.swipes.push({
        content: cleanText,
        rawContent: fullRaw,
        statusSnapshot: char.statusConfig?.enabled ? { ...nextStatus } : undefined,
        createdAt: now,
      });
      targetAssistantMsg.activeSwipeIndex = targetAssistantMsg.swipes.length - 1;
      targetAssistantMsg.content = cleanText;
      targetAssistantMsg.updatedAt = now;
      savedAssistantMsg = targetAssistantMsg;
    } else if (mode === 'continue' && targetAssistantMsg) {
      const separator =
        targetAssistantMsg.content.endsWith('\n') || cleanText.startsWith('\n') ? '' : '\n\n';
      const combined = `${targetAssistantMsg.content}${separator}${cleanText}`.trim();
      targetAssistantMsg.content = combined;
      if (targetAssistantMsg.swipes[targetAssistantMsg.activeSwipeIndex]) {
        targetAssistantMsg.swipes[targetAssistantMsg.activeSwipeIndex].content = combined;
        targetAssistantMsg.swipes[targetAssistantMsg.activeSwipeIndex].statusSnapshot =
          char.statusConfig?.enabled ? { ...nextStatus } : undefined;
      }
      targetAssistantMsg.updatedAt = now;
      savedAssistantMsg = targetAssistantMsg;
    } else {
      const msgId = crypto.randomUUID();
      savedAssistantMsg = {
        id: msgId,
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
      chat.messages.push(savedAssistantMsg);
    }

    if (char.statusConfig?.enabled && parsedStatus) {
      chat.statusHistory.push({
        messageId: savedAssistantMsg.id,
        affection: parsedStatus.affection,
        emotion: parsedStatus.emotion,
        location: parsedStatus.location,
        timestamp: now,
      });
      if (chat.statusHistory.length > 50) {
        chat.statusHistory = chat.statusHistory.slice(-50);
      }
    }

    chat.lastTriggeredLoreIds = preview.triggeredLoreIds;
    saveChat(chat);

    sendEvent('done', {
      session: chat,
      message: savedAssistantMsg,
      preview,
      statusUpdated: Boolean(char.statusConfig?.enabled && parsedStatus),
    });
    res.end();
  } catch (err) {
    if (abortController.signal.aborted) {
      res.end();
      return;
    }
    sendEvent('error', { error: formatProviderError(err, baseUrl) });
    res.end();
  }
});

// --- Full Backup Export / Import (Portable between Local PC & GitHub Pages!) ---
function inlineUploadAsDataUrl(avatar: string): string {
  if (!avatar || !avatar.startsWith('/uploads/')) return avatar || '';
  const filename = path.basename(avatar);
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(fullPath)) return avatar;
  try {
    const ext = path.extname(filename).toLowerCase().replace('.', '');
    const mime =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
        ? 'image/webp'
        : ext === 'gif'
        ? 'image/gif'
        : 'image/jpeg';
    const b64 = fs.readFileSync(fullPath).toString('base64');
    return `data:${mime};base64,${b64}`;
  } catch {
    return avatar;
  }
}

app.get('/api/backup/export', (req, res) => {
  const includeApiKey = req.query.includeApiKey === 'true';
  const settings = { ...getSettings() };
  if (!includeApiKey) settings.apiKey = '';

  const characters = getCharacters().map((c) => ({
    ...c,
    avatar: inlineUploadAsDataUrl(c.avatar),
  }));
  const personas = getPersonas().map((p) => ({
    ...p,
    avatar: inlineUploadAsDataUrl(p.avatar),
  }));
  const lorebooks = getLorebooks();
  const modules = getModules();
  const chats: ChatSession[] = [];
  for (const summary of listChatSummaries()) {
    const chat = getChat(summary.id);
    if (chat) chats.push(chat);
  }

  const bundle: BackupBundle = {
    version: 1,
    exportedAt: Date.now(),
    settings,
    characters,
    personas,
    lorebooks,
    modules,
    chats,
  };
  res.json(bundle);
});

app.post('/api/backup/import', (req, res) => {
  try {
    const bundle = req.body as Partial<BackupBundle>;
    if (!bundle || typeof bundle !== 'object' || !Array.isArray(bundle.characters)) {
      res.status(400).json({ error: '올바른 Nocturne Studio 백업 JSON 파일이 아닙니다.' });
      return;
    }

    const saveAvatarIfDataUrl = (av?: string) => {
      if (!av) return '';
      if (av.startsWith('data:image/')) {
        try {
          return saveUploadedImage(av);
        } catch {
          return '';
        }
      }
      return av;
    };

    if (bundle.settings && typeof bundle.settings === 'object') {
      const current = getSettings();
      const nextSettings = { ...current, ...bundle.settings };
      if (!bundle.settings.apiKey && current.apiKey) {
        nextSettings.apiKey = current.apiKey;
      }
      saveSettings(nextSettings);
    }

    const nextChars = bundle.characters.map((c) => ({
      ...c,
      avatar: saveAvatarIfDataUrl(c.avatar),
    }));
    saveCharacters(nextChars);

    if (Array.isArray(bundle.personas)) {
      const nextPersonas = bundle.personas.map((p) => ({
        ...p,
        avatar: saveAvatarIfDataUrl(p.avatar),
      }));
      savePersonas(nextPersonas);
    }
    if (Array.isArray(bundle.lorebooks)) {
      saveLorebooks(bundle.lorebooks);
    }
    if (Array.isArray(bundle.modules)) {
      saveModules(bundle.modules);
    }
    if (Array.isArray(bundle.chats)) {
      for (const existing of listChatSummaries()) {
        deleteChat(existing.id);
      }
      for (const chat of bundle.chats) {
        saveChat(chat);
      }
    }

    res.json({
      ok: true,
      counts: {
        characters: nextChars.length,
        personas: bundle.personas?.length || 0,
        lorebooks: bundle.lorebooks?.length || 0,
        modules: bundle.modules?.length || 0,
        chats: bundle.chats?.length || 0,
      },
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '백업 불러오기 실패' });
  }
});

// --- Production static serving ---
const distDir = path.join(PROJECT_ROOT, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Nocturne Studio server running at http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const [name, list] of Object.entries(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  -> Network (${name}): http://${net.address}:${PORT}`);
      }
    }
  }
});
