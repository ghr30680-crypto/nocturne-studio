import type {
  ApiSettings,
  Character,
  ChatMessage,
  ChatSession,
  ContextPreview,
  LorebookEntry,
  Persona,
  PromptModule,
  StatusState,
} from './types.ts';

export interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function applyMacros(text: string, charName: string, userName: string): string {
  if (!text) return '';
  return text
    .replace(/\{\{char\}\}/gi, charName)
    .replace(/\{\{user\}\}/gi, userName)
    .replace(/<CHAR>/gi, charName)
    .replace(/<USER>/gi, userName);
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  let tokens = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0x3131 && code <= 0x318e) ||
      (code >= 0x4e00 && code <= 0x9fff)
    ) {
      tokens += 0.72;
    } else if (code <= 0x7f) {
      tokens += 0.28;
    } else {
      tokens += 0.6;
    }
  }
  return Math.ceil(tokens);
}

export function selectTriggeredLorebooks(
  allLorebooks: LorebookEntry[],
  characterId: string,
  messages: ChatMessage[],
  defaultScanDepth: number
): LorebookEntry[] {
  const candidates = allLorebooks.filter(
    (entry) => entry.enabled && (entry.scope === 'global' || entry.scope === characterId)
  );

  const triggered: LorebookEntry[] = [];

  for (const entry of candidates) {
    if (entry.alwaysOn) {
      triggered.push(entry);
      continue;
    }
    if (!entry.keywords || entry.keywords.length === 0) continue;

    const depth = Math.max(1, entry.scanDepth || defaultScanDepth || 6);
    const recentSlice = messages.slice(-depth);
    const haystack = recentSlice.map((m) => m.content).join('\n').toLowerCase();

    const matched = entry.keywords.some((kw) => {
      const normalized = kw.trim().toLowerCase();
      return normalized.length > 0 && haystack.includes(normalized);
    });

    if (matched) {
      triggered.push(entry);
    }
  }

  return triggered.sort((a, b) => b.priority - a.priority);
}

function buildLengthInstruction(mode: ApiSettings['responseLength']): string {
  switch (mode) {
    case 'short':
      return '[분량 지침] 1~2문단(약 120~250자)으로 속도감 있고 간결하게 대사 위주로 응답하세요.';
    case 'medium':
      return '[분량 지침] 2~3문단(약 280~450자)으로 행동 묘사와 대사를 균형 있게 작성하세요.';
    case 'novel':
      return '[분량 지침] 한국 웹소설 연재 1장면처럼 6~8문단(최소 750자 이상)의 충분하고 밀도 있는 장문으로 작성하세요. 장면을 서두르지 말고 시선, 미세한 표정 변화, 손짓, 호흡, 주변 소리·온도, 인물의 내면 심리와 대사 사이의 정적까지 천천히 공들여 묘사하세요.';
    case 'long':
    default:
      return '[분량 지침] 4~6문단(최소 480~750자 이상)의 풍부한 웹소설 분량으로 작성하세요. 짧은 1~2문장 답변을 피하고, 행동·표정·목소리 톤·심리 묘사와 자연스러운 대사를 번갈아 엮어 장면에 충분한 호흡을 주세요.';
  }
}

function buildWritingStyleInstruction(preset: ApiSettings['writingPreset']): string {
  switch (preset) {
    case 'romance_novel':
      return `[문체 프리셋: 감성 로맨스 웹소설]
- 리디북스 감성 로맨스 소설처럼 세련되고 자연스러운 현대 한국어 문장을 구사하세요.
- 번역투나 기계적인 요약 문장을 배제하고, 두 사람 사이의 물리적 거리, 시선이 머무는 시간, 말끝의 미묘한 흔들림과 감정의 여운을 섬세하게 포착하세요.
- 대사는 실제 사람이 감정을 담아 말하는 것처럼 생생한 한국어 구어체와 리듬감을 살리세요.`;
    case 'bl_tension':
      return `[문체 프리셋: BL 로맨스 웹소설]
- 한국 BL 웹소설 특유의 밀도 높은 감정선, 인물 간의 기류와 긴장감(텐션), 주도권의 미묘한 흔들림을 섬세하게 서술하세요.
- 두 캐릭터의 성격 대비, 평소 말투와 감정이 격해질 때의 온도차, 호칭이 주는 뉘앙스, 낮아지는 목소리, 시선 교차, 손끝이나 호흡 같은 감각적 디테일을 살려 몰입감을 극대화하세요.
- 어색한 직역체나 평면적인 설명 대신, 속내를 감추거나 서서히 드러내는 심리 묘사와 여운 있는 대사로 장면의 텐션을 끌어올리세요.`;
    case 'custom':
      return '';
    case 'balanced':
    default:
      return '[문체 프리셋: 기본 몰입형] 자연스러운 한국어 소설체와 생생한 대사를 균형 있게 유지하세요.';
  }
}

function buildStatusInstruction(character: Character, currentStatus: StatusState): string {
  const custom = character.statusConfig.customInstruction?.trim();
  return `[상태창 시스템]
현재 {{char}}의 상태:
- 호감도: ${currentStatus.affection}/100
- 감정: ${currentStatus.emotion}
- 장소: ${currentStatus.location}
- 상황: ${currentStatus.situation}
${currentStatus.innerThought ? `- 직전 속마음: ${currentStatus.innerThought}` : ''}
${custom ? `- 추가 규칙: ${custom}` : ''}

반드시 매 응답의 가장 마지막 줄에 아래 형식의 <status> 블록을 덧붙이세요. (본문에는 상태 태그를 언급하지 마세요.)
<status>
affection: 0~100 사이 정수 (현재 값 ${currentStatus.affection}에서 이번 대화 변화량만 반영해 보통 -4 ~ +5 이내로 아주 서서히 변화시킬 것. 절대 한 번에 크게 점프하지 마세요.)
emotion: 현재 감정 (짧은 한국어 1~3단어)
location: 현재 장소
situation: 현재 상황 한 줄 요약
thought: {{char}}의 솔직한 속마음 한 줄
</status>`;
}

function buildCluesInstruction(currentClues: string[]): string {
  const list =
    currentClues.length > 0
      ? currentClues.map((c) => `- ${c}`).join('\n')
      : '- (아직 기록된 미해결 단서 없음)';
  return `[스토리 단서 추적 시스템]
현재 이야기 속 미해결 단서 · 약속 · 목표 · 숨겨진 비밀:
${list}

이번 응답에서 새로운 약속·단서·비밀·목표가 생기거나 기존 단서가 해결되었다면, 응답 맨 끝(<status> 바로 앞 또는 뒤)에 <clues> 블록으로 최신 미해결 단서 목록(최대 6개, 각 한 줄)만 간결히 갱신하세요. 변화가 없으면 <clues> 블록을 생략해도 됩니다. (본문에서는 태그를 언급하지 마세요.)
<clues>
- 미해결 단서 또는 약속 1
- 미해결 단서 또는 약속 2
</clues>`;
}

export function buildChatPrompt(params: {
  settings: ApiSettings;
  character: Character;
  persona: Persona | null;
  lorebooks: LorebookEntry[];
  modules: PromptModule[];
  session: ChatSession;
  messagesForContext: ChatMessage[];
  mode: 'send' | 'regenerate' | 'continue';
  directorNote?: string;
}): { openAiMessages: OpenAiMessage[]; preview: ContextPreview } {
  const {
    settings,
    character,
    persona,
    lorebooks,
    modules,
    session,
    messagesForContext,
    mode,
    directorNote,
  } = params;
  const userName = persona?.name || '당신';
  const charName = character.name;
  const m = (text: string) => applyMacros(text, charName, userName);

  const activeModules = modules.filter((mod) => mod.enabled);
  const topModuleTexts = activeModules
    .filter((mod) => mod.position === 'top' && mod.prompt.trim())
    .map((mod) => m(mod.prompt.trim()));
  const bottomModuleTexts = activeModules
    .filter((mod) => mod.position === 'bottom' && mod.prompt.trim())
    .map((mod) => m(mod.prompt.trim()));
  const cluesEnabled = activeModules.some((mod) => mod.builtInKey === 'story_clues');

  const coreSystemParts: string[] = [];
  const baseSys = character.systemPromptOverride.trim() || settings.systemPrompt.trim();
  if (baseSys) coreSystemParts.push(m(baseSys));

  const charProfileLines: string[] = [`[캐릭터 프로필: ${charName}]`];
  if (character.description.trim()) charProfileLines.push(`외형 및 배경:\n${m(character.description)}`);
  if (character.personality.trim()) charProfileLines.push(`성격 및 말투:\n${m(character.personality)}`);
  if (character.scenario.trim()) charProfileLines.push(`현재 시나리오:\n${m(character.scenario)}`);
  if (character.exampleDialogue.trim()) {
    charProfileLines.push(`대화 스타일 예시:\n${m(character.exampleDialogue)}`);
  }
  coreSystemParts.push(charProfileLines.join('\n\n'));

  if (persona && (persona.name.trim() || persona.description.trim())) {
    coreSystemParts.push(
      `[상대방({{user}}) 프로필]\n이름: ${persona.name}\n${
        persona.description.trim() ? `설정: ${m(persona.description)}` : ''
      }`.trim()
    );
  }

  const systemAndCharBlock = coreSystemParts.join('\n\n---\n\n');
  const systemAndCharTokens = estimateTokens(systemAndCharBlock);

  const triggeredEntries = selectTriggeredLorebooks(
    lorebooks,
    character.id,
    messagesForContext,
    settings.lorebookScanDepth
  );
  let lorebookBlock = '';
  if (triggeredEntries.length > 0) {
    lorebookBlock =
      `[세계관 / 로어북 정보]\n` +
      triggeredEntries.map((e) => `• ${e.title}: ${m(e.content)}`).join('\n');
  }
  const lorebookTokens = estimateTokens(lorebookBlock);

  const memoryParts: string[] = [];
  if (session.memory.pinnedNotes.trim()) {
    memoryParts.push(`[핵심 고정 기억]\n${m(session.memory.pinnedNotes.trim())}`);
  }
  if (session.memory.summary.trim()) {
    memoryParts.push(`[이전 대화 장기 기억 요약]\n${m(session.memory.summary.trim())}`);
  }
  const memoryBlock = memoryParts.join('\n\n');
  const memoryTokens = estimateTokens(memoryBlock);

  const trailingSystemParts: string[] = [];
  const styleInstr = buildWritingStyleInstruction(settings.writingPreset);
  if (styleInstr) trailingSystemParts.push(m(styleInstr));
  const lengthInstr = buildLengthInstruction(settings.responseLength);
  if (lengthInstr) trailingSystemParts.push(m(lengthInstr));
  for (const modText of bottomModuleTexts) {
    trailingSystemParts.push(modText);
  }
  if (settings.authorNote.trim()) {
    trailingSystemParts.push(`[작가 노트 / 연출 지침]\n${m(settings.authorNote.trim())}`);
  }
  if (directorNote?.trim()) {
    trailingSystemParts.push(
      `[이번 턴 답변 지시 (최우선 반영)]\n${m(directorNote.trim())}`
    );
  }
  if (cluesEnabled) {
    trailingSystemParts.push(m(buildCluesInstruction(session.storyClues || [])));
  }
  if (character.statusConfig?.enabled) {
    trailingSystemParts.push(m(buildStatusInstruction(character, session.status)));
  }
  const trailingBlock = trailingSystemParts.join('\n\n');
  const trailingTokens = estimateTokens(trailingBlock);
  const modulesTokens = estimateTokens([...topModuleTexts, ...bottomModuleTexts].join('\n\n'));

  const topSystemSegments = [systemAndCharBlock];
  if (topModuleTexts.length > 0) topSystemSegments.push(topModuleTexts.join('\n\n'));
  if (lorebookBlock) topSystemSegments.push(lorebookBlock);
  if (memoryBlock) topSystemSegments.push(memoryBlock);
  const topSystemContent = topSystemSegments.join('\n\n---\n\n');

  const fixedTokens =
    systemAndCharTokens +
    lorebookTokens +
    memoryTokens +
    trailingTokens +
    estimateTokens(topModuleTexts.join('\n\n')) +
    64;
  const budgetForMessages = Math.max(800, settings.contextLimit - settings.maxTokens - fixedTokens);

  const included: ChatMessage[] = [];
  let messageTokens = 0;

  for (let i = messagesForContext.length - 1; i >= 0; i--) {
    const msg = messagesForContext[i];
    const cost = estimateTokens(msg.content) + 6;
    if (included.length > 0 && messageTokens + cost > budgetForMessages) {
      break;
    }
    included.unshift(msg);
    messageTokens += cost;
  }

  const openAiMessages: OpenAiMessage[] = [{ role: 'system', content: topSystemContent }];

  for (const msg of included) {
    openAiMessages.push({
      role: msg.role,
      content: msg.content,
    });
  }

  if (trailingBlock) {
    openAiMessages.push({ role: 'system', content: trailingBlock });
  }

  if (mode === 'continue') {
    openAiMessages.push({
      role: 'user',
      content:
        '(시스템 지시: 직전 응답의 마지막 문장에서 바로 자연스럽게 이어서 장면을 계속 서술해 주세요. 이미 쓴 내용을 반복하지 마세요.)',
    });
  }

  const preview: ContextPreview = {
    estimatedPromptTokens:
      systemAndCharTokens +
      estimateTokens(topModuleTexts.join('\n\n')) +
      lorebookTokens +
      memoryTokens +
      trailingTokens +
      messageTokens,
    contextLimit: settings.contextLimit,
    maxTokens: settings.maxTokens,
    includedMessageCount: included.length,
    totalMessageCount: messagesForContext.length,
    triggeredLoreIds: triggeredEntries.map((e) => e.id),
    triggeredLoreTitles: triggeredEntries.map((e) => e.title),
    activeModuleTitles: activeModules.map((mod) => mod.title),
    breakdown: {
      systemAndCharacter: Math.max(
        0,
        systemAndCharTokens + trailingTokens - estimateTokens(bottomModuleTexts.join('\n\n'))
      ),
      modules: modulesTokens,
      lorebook: lorebookTokens,
      memory: memoryTokens,
      messages: messageTokens,
    },
  };

  return { openAiMessages, preview };
}

export function parseStatusBlock(
  rawText: string,
  prevStatus: StatusState
): { cleanText: string; status: StatusState | null } {
  const regex = /<status>([\s\S]*?)<\/status>/i;
  const match = rawText.match(regex);
  if (!match) {
    const partialIdx = rawText.toLowerCase().lastIndexOf('<status>');
    if (partialIdx !== -1) {
      return {
        cleanText: rawText.slice(0, partialIdx).trimEnd(),
        status: null,
      };
    }
    return { cleanText: rawText.trim(), status: null };
  }

  const body = match[1].trim();
  const cleanText = rawText.replace(regex, '').trim();

  const next: StatusState = {
    ...prevStatus,
    updatedAt: Date.now(),
  };

  const clampAffectionDelta = (target: number): number => {
    const clamped = Math.max(0, Math.min(100, Math.round(target)));
    const diff = clamped - prevStatus.affection;
    if (Math.abs(diff) > 8) {
      return Math.max(0, Math.min(100, prevStatus.affection + Math.sign(diff) * 8));
    }
    return clamped;
  };

  if (body.startsWith('{') && body.endsWith('}')) {
    try {
      const obj = JSON.parse(body) as Record<string, unknown>;
      const aff = obj.affection ?? obj['호감도'];
      if (typeof aff === 'number' && !Number.isNaN(aff)) {
        next.affection = clampAffectionDelta(aff);
      }
      if (typeof (obj.emotion ?? obj['감정']) === 'string') {
        next.emotion = String(obj.emotion ?? obj['감정']).trim();
      }
      if (typeof (obj.location ?? obj['장소']) === 'string') {
        next.location = String(obj.location ?? obj['장소']).trim();
      }
      if (typeof (obj.situation ?? obj['상황']) === 'string') {
        next.situation = String(obj.situation ?? obj['상황']).trim();
      }
      if (typeof (obj.thought ?? obj.innerThought ?? obj['속마음']) === 'string') {
        next.innerThought = String(obj.thought ?? obj.innerThought ?? obj['속마음']).trim();
      }
      return { cleanText, status: next };
    } catch {
      // Fall through to line-based parser
    }
  }

  const lines = body.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.replace(/^[-•*]\s*/, '').trim();
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();
    if (!value) continue;

    if (key.includes('affection') || key.includes('호감')) {
      const deltaMatch = value.match(/^([+-]\d+)/);
      const numMatch = value.match(/(\d+)/);
      if (deltaMatch && !value.includes('/')) {
        const delta = parseInt(deltaMatch[1], 10);
        next.affection = clampAffectionDelta(prevStatus.affection + delta);
      } else if (numMatch) {
        const parsed = parseInt(numMatch[1], 10);
        next.affection = clampAffectionDelta(parsed);
      }
    } else if (key.includes('emotion') || key.includes('mood') || key.includes('감정')) {
      next.emotion = value;
    } else if (key.includes('location') || key.includes('장소') || key.includes('위치')) {
      next.location = value;
    } else if (key.includes('situation') || key.includes('상황')) {
      next.situation = value;
    } else if (key.includes('thought') || key.includes('속마음') || key.includes('생각')) {
      next.innerThought = value;
    }
  }

  return { cleanText, status: next };
}

export function parseCluesBlock(rawText: string): { cleanText: string; clues: string[] | null } {
  const regex = /<clues>([\s\S]*?)<\/clues>/i;
  const match = rawText.match(regex);
  if (!match) {
    const partialIdx = rawText.toLowerCase().lastIndexOf('<clues>');
    if (partialIdx !== -1) {
      return { cleanText: rawText.slice(0, partialIdx).trimEnd(), clues: null };
    }
    return { cleanText: rawText, clues: null };
  }
  const cleanText = rawText.replace(regex, '').trim();
  const clues = match[1]
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, '').trim())
    .filter((line) => line.length > 0 && !line.includes('미해결 단서 없음'))
    .slice(0, 8);
  return { cleanText, clues };
}

export class StreamingStatusFilter {
  private buffer = '';
  private insideMetaTag = false;

  push(chunk: string): string {
    if (this.insideMetaTag) return '';
    this.buffer += chunk;

    const lower = this.buffer.toLowerCase();
    const statusIdx = lower.indexOf('<status');
    const cluesIdx = lower.indexOf('<clues');
    const openCandidates = [statusIdx, cluesIdx].filter((i) => i !== -1);
    if (openCandidates.length > 0) {
      const openIdx = Math.min(...openCandidates);
      const safePart = this.buffer.slice(0, openIdx);
      this.insideMetaTag = true;
      this.buffer = '';
      return safePart;
    }

    const targets = ['<status', '<clues'];
    const maxPrefix = Math.min(7, this.buffer.length);
    for (let len = maxPrefix; len >= 1; len--) {
      const tail = lower.slice(-len);
      if (targets.some((t) => t.startsWith(tail))) {
        const emit = this.buffer.slice(0, -len);
        this.buffer = this.buffer.slice(-len);
        return emit;
      }
    }

    const emit = this.buffer;
    this.buffer = '';
    return emit;
  }

  flush(): string {
    if (this.insideMetaTag) return '';
    const rest = this.buffer;
    this.buffer = '';
    return rest;
  }
}
