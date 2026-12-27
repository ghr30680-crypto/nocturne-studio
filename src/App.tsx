import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileUp,
  Heart,
  Info,
  MapPin,
  MessageSquarePlus,
  Moon,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  User,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ApiSettings,
  Character,
  ChatSession,
  ChatSessionSummary,
  ContextPreview,
  LorebookEntry,
  Persona,
  PromptModule,
  ResponseLengthMode,
  StatusState,
  WritingStylePreset,
} from '../shared/types.ts';
import { api, streamChatTurn } from './api.ts';
import { Avatar } from './components/Avatar.tsx';
import { CharacterModal } from './components/CharacterModal.tsx';
import { LockScreen } from './components/LockScreen.tsx';
import { LorebookPanel } from './components/LorebookPanel.tsx';
import { MemoryPanel } from './components/MemoryPanel.tsx';
import { MessageRenderer } from './components/MessageRenderer.tsx';
import { ModulesPanel } from './components/ModulesPanel.tsx';
import { PersonaModal } from './components/PersonaModal.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { StatusPanel } from './components/StatusPanel.tsx';

type RightTab = 'modules' | 'status' | 'memory' | 'lorebook' | 'info';

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authLocked, setAuthLocked] = useState(false);
  const [settings, setSettings] = useState<ApiSettings | null>(null);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [lorebooks, setLorebooks] = useState<LorebookEntry[]>([]);
  const [modules, setModules] = useState<PromptModule[]>([]);
  const [chatSummaries, setChatSummaries] = useState<ChatSessionSummary[]>([]);

  const [selectedCharId, setSelectedCharId] = useState<string | null>(null);
  const [activeChat, setActiveChat] = useState<ChatSession | null>(null);
  const [contextPreview, setContextPreview] = useState<ContextPreview | null>(null);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 920 : false
  );
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 920 : true
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 1100 : true
  );
  const [rightTab, setRightTab] = useState<RightTab>('modules');

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth <= 920;
      setIsMobile(mobile);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const toggleLeftPanel = () => {
    setLeftOpen((prev) => {
      const next = !prev;
      if (next && isMobile) setRightOpen(false);
      return next;
    });
  };

  const toggleRightPanel = () => {
    setRightOpen((prev) => {
      const next = !prev;
      if (next && isMobile) setLeftOpen(false);
      return next;
    });
  };

  // Modals
  const [charModalTarget, setCharModalTarget] = useState<Character | 'new' | null>(null);
  const [personaModalOpen, setPersonaModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  // Composer & Streaming state
  const [inputText, setInputText] = useState('');
  const [directorNoteOpen, setDirectorNoteOpen] = useState(false);
  const [directorNote, setDirectorNote] = useState('');
  const [keepDirectorNote, setKeepDirectorNote] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamMode, setStreamMode] = useState<'send' | 'regenerate' | 'continue'>('send');
  const [streamingText, setStreamingText] = useState('');
  const [summarizing, setSummarizing] = useState(false);

  // Inline message editing
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');

  // Feedback
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const activeCharacter = useMemo(
    () => characters.find((c) => c.id === selectedCharId) || null,
    [characters, selectedCharId]
  );

  const activePersona = useMemo(() => {
    if (!personas.length) return null;
    if (activeChat?.personaId) {
      const found = personas.find((p) => p.id === activeChat.personaId);
      if (found) return found;
    }
    return personas.find((p) => p.isDefault) || personas[0];
  }, [personas, activeChat?.personaId]);

  const charChats = useMemo(
    () => chatSummaries.filter((c) => c.characterId === selectedCharId),
    [chatSummaries, selectedCharId]
  );

  const refreshContextPreview = useCallback(async (chatId: string) => {
    try {
      const preview = await api.getContextPreview(chatId);
      setContextPreview(preview);
    } catch {
      // ignore non-critical preview failure
    }
  }, []);

  const refreshChatsList = useCallback(async () => {
    const list = await api.listChats();
    setChatSummaries(list);
    return list;
  }, []);

  const openChatSession = useCallback(
    async (chatId: string) => {
      const chat = await api.getChat(chatId);
      setActiveChat(chat);
      setEditingMsgId(null);
      setErrorBanner(null);
      if (window.innerWidth <= 920) {
        setLeftOpen(false);
      }
      await refreshContextPreview(chat.id);
    },
    [refreshContextPreview]
  );

  const loadStudioData = useCallback(async () => {
    try {
      const [setData, charData, personaData, loreData, modData, chatList] = await Promise.all([
        api.getSettings(),
        api.getCharacters(),
        api.getPersonas(),
        api.getLorebooks(),
        api.getModules(),
        api.listChats(),
      ]);
      setSettings(setData);
      setCharacters(charData);
      setPersonas(personaData);
      setLorebooks(loreData);
      setModules(modData);
      setChatSummaries(chatList);

      if (charData.length > 0) {
        const firstChar = charData[0];
        setSelectedCharId(firstChar.id);
        const firstCharChats = chatList.filter((c) => c.characterId === firstChar.id);
        if (firstCharChats.length > 0) {
          const loaded = await api.getChat(firstCharChats[0].id);
          setActiveChat(loaded);
          refreshContextPreview(loaded.id);
        } else {
          const created = await api.createChat(firstChar.id);
          setActiveChat(created);
          setChatSummaries(await api.listChats());
          refreshContextPreview(created.id);
        }
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : '초기 데이터 로드 실패');
    }
  }, [refreshContextPreview]);

  // Initial Auth Check & Bootstrap
  useEffect(() => {
    (async () => {
      try {
        const status = await api.getAuthStatus();
        setAuthLocked(status.locked);
        setAuthChecked(true);
        if (!status.locked) {
          await loadStudioData();
        }
      } catch (err) {
        setAuthChecked(true);
        setErrorBanner(err instanceof Error ? err.message : '서버 연결 실패');
      }
    })();
  }, [loadStudioData]);

  // Keep right tab sensible when switching characters
  useEffect(() => {
    if (activeCharacter && !activeCharacter.statusConfig?.enabled && rightTab === 'status') {
      setRightTab('memory');
    }
  }, [activeCharacter, rightTab]);

  // Auto-scroll smoothly during streaming / new messages
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [activeChat?.messages.length, streamingText, isStreaming]);

  // Select Character
  const handleSelectCharacter = async (char: Character) => {
    if (isStreaming) return;
    setSelectedCharId(char.id);
    setErrorBanner(null);
    if (isMobile) setLeftOpen(false);
    const existing = chatSummaries.filter((c) => c.characterId === char.id);
    if (existing.length > 0) {
      await openChatSession(existing[0].id);
    } else {
      const created = await api.createChat(char.id, activePersona?.id);
      setActiveChat(created);
      await refreshChatsList();
      await refreshContextPreview(created.id);
    }
  };

  // New Chat for active character
  const handleNewChat = async () => {
    if (!activeCharacter || isStreaming) return;
    const created = await api.createChat(activeCharacter.id, activePersona?.id);
    setActiveChat(created);
    await refreshChatsList();
    await refreshContextPreview(created.id);
    showToast('새 대화가 시작되었습니다.');
  };

  const handleRenameChat = async (summary: ChatSessionSummary) => {
    const nextTitle = window.prompt('대화 제목을 입력하세요:', summary.title);
    if (!nextTitle || !nextTitle.trim()) return;
    const updated = await api.updateChat(summary.id, { title: nextTitle.trim() });
    if (activeChat?.id === updated.id) setActiveChat(updated);
    await refreshChatsList();
  };

  const handleDeleteChat = async (chatId: string) => {
    if (!window.confirm('이 대화를 삭제할까요?')) return;
    await api.deleteChat(chatId);
    const list = await refreshChatsList();
    if (activeChat?.id === chatId && selectedCharId) {
      const remaining = list.filter((c) => c.characterId === selectedCharId);
      if (remaining.length > 0) {
        await openChatSession(remaining[0].id);
      } else {
        const created = await api.createChat(selectedCharId, activePersona?.id);
        setActiveChat(created);
        await refreshChatsList();
        await refreshContextPreview(created.id);
      }
    }
  };

  // Character CRUD & Import
  const handleSaveCharacter = async (input: Partial<Character>, existingId?: string) => {
    if (existingId) {
      const updated = await api.updateCharacter(existingId, input);
      setCharacters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      if (activeChat && activeChat.characterId === updated.id) {
        await refreshContextPreview(activeChat.id);
      }
      showToast(`${updated.name} 설정을 저장했습니다.`);
    } else {
      const created = await api.createCharacter(input);
      setCharacters((prev) => [created, ...prev]);
      setSelectedCharId(created.id);
      const session = await api.createChat(created.id, activePersona?.id);
      setActiveChat(session);
      await refreshChatsList();
      await refreshContextPreview(session.id);
      showToast(`${created.name} 캐릭터가 생성되었습니다.`);
    }
  };

  const handleDeleteCharacter = async (id: string) => {
    await api.deleteCharacter(id);
    const nextChars = characters.filter((c) => c.id !== id);
    setCharacters(nextChars);
    const list = await refreshChatsList();
    if (selectedCharId === id) {
      if (nextChars.length > 0) {
        setSelectedCharId(nextChars[0].id);
        const cChats = list.filter((c) => c.characterId === nextChars[0].id);
        if (cChats.length > 0) {
          await openChatSession(cChats[0].id);
        } else {
          const created = await api.createChat(nextChars[0].id, activePersona?.id);
          setActiveChat(created);
          await refreshChatsList();
        }
      } else {
        setSelectedCharId(null);
        setActiveChat(null);
      }
    }
    showToast('캐릭터를 삭제했습니다.');
  };

  const handleImportCardFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const imported = await api.importCharacter(json);
      const [allChars, allLores] = await Promise.all([api.getCharacters(), api.getLorebooks()]);
      setCharacters(allChars);
      setLorebooks(allLores);
      setSelectedCharId(imported.id);
      const session = await api.createChat(imported.id, activePersona?.id);
      setActiveChat(session);
      await refreshChatsList();
      await refreshContextPreview(session.id);
      showToast(`"${imported.name}" 카드를 가져왔습니다!`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? `카드 가져오기 실패: ${err.message}` : '올바른 JSON 카드가 아닙니다.'
      );
    }
  };

  // Streaming execution (send / regenerate / continue)
  const runGeneration = async (mode: 'send' | 'regenerate' | 'continue', textOverride?: string) => {
    if (!activeChat || isStreaming) return;
    const textToSend = (textOverride ?? inputText).trim();
    if (mode === 'send' && !textToSend && activeChat.messages[activeChat.messages.length - 1]?.role !== 'user') {
      return;
    }

    setErrorBanner(null);
    setIsStreaming(true);
    setStreamMode(mode);
    setStreamingText('');
    const noteToSend = directorNote.trim();
    if (mode === 'send' && textToSend) {
      setInputText('');
      if (composerRef.current) {
        composerRef.current.style.height = '40px';
      }
      if (!keepDirectorNote && noteToSend) {
        setDirectorNote('');
      }
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamChatTurn(
        activeChat.id,
        {
          mode,
          userText: mode === 'send' ? textToSend : undefined,
          directorNote: noteToSend || undefined,
        },
        {
          onUserMessage: (updatedSession) => {
            setActiveChat(updatedSession);
          },
          onMeta: (preview) => {
            setContextPreview(preview);
          },
          onDelta: (delta) => {
            setStreamingText((prev) => prev + delta);
          },
          onDone: async ({ session, preview }) => {
            setActiveChat(session);
            setContextPreview(preview);
            setStreamingText('');
            setIsStreaming(false);
            await refreshChatsList();
          },
          onError: (errMsg) => {
            setErrorBanner(errMsg);
            setStreamingText('');
            setIsStreaming(false);
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setErrorBanner(err instanceof Error ? err.message : '스트리밍 연결 오류');
      }
      setStreamingText('');
      setIsStreaming(false);
    } finally {
      abortRef.current = null;
    }
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingText('');
    showToast('생성을 중단했습니다.');
  };

  // Message actions
  const handleStartEdit = (msgId: string, content: string) => {
    setEditingMsgId(msgId);
    setEditingContent(content);
  };

  const handleSaveEdit = async (msgId: string) => {
    if (!activeChat) return;
    const updated = await api.patchMessage(activeChat.id, msgId, { content: editingContent });
    setActiveChat(updated);
    setEditingMsgId(null);
    await refreshContextPreview(updated.id);
    await refreshChatsList();
  };

  const handleSwipe = async (msgId: string, nextIndex: number) => {
    if (!activeChat || isStreaming) return;
    const updated = await api.patchMessage(activeChat.id, msgId, { activeSwipeIndex: nextIndex });
    setActiveChat(updated);
    await refreshContextPreview(updated.id);
  };

  const handleDeleteMsg = async (msgId: string, truncate: boolean) => {
    if (!activeChat || isStreaming) return;
    const promptMsg = truncate
      ? '이 메시지와 그 아래의 모든 대화를 삭제하고 여기서부터 되감을까요?'
      : '이 메시지만 삭제할까요?';
    if (!window.confirm(promptMsg)) return;
    const updated = await api.deleteMessage(activeChat.id, msgId, truncate);
    setActiveChat(updated);
    await refreshContextPreview(updated.id);
    await refreshChatsList();
  };

  const handleCopy = (msgId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 1500);
  };

  // Quick RP syntax wrapper in composer
  const insertSyntax = (open: string, close: string) => {
    const el = composerRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = inputText.slice(start, end);
    const next = `${inputText.slice(0, start)}${open}${selected}${close}${inputText.slice(end)}`;
    setInputText(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = selected ? start + open.length + selected.length + close.length : start + open.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  // Right panel handlers
  const handleSaveStatus = async (next: Partial<StatusState>) => {
    if (!activeChat) return;
    const updated = await api.updateChat(activeChat.id, {
      status: { ...activeChat.status, ...next },
    });
    setActiveChat(updated);
    showToast('상태창을 업데이트했습니다.');
  };

  const handleToggleCharacterStatus = async (enabled: boolean) => {
    if (!activeCharacter) return;
    const updated = await api.updateCharacter(activeCharacter.id, {
      statusConfig: { ...activeCharacter.statusConfig, enabled },
    });
    setCharacters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    if (activeChat) await refreshContextPreview(activeChat.id);
    showToast(enabled ? '이 캐릭터의 상태창을 켰습니다.' : '이 캐릭터의 상태창을 껐습니다.');
  };

  const handleSaveMemory = async (memory: { summary: string; pinnedNotes: string }) => {
    if (!activeChat) return;
    const updated = await api.updateChat(activeChat.id, {
      memory: { ...activeChat.memory, ...memory },
    });
    setActiveChat(updated);
    await refreshContextPreview(updated.id);
    showToast('장기 기억을 저장했습니다.');
  };

  const handleAutoSummarize = async () => {
    if (!activeChat) return;
    setSummarizing(true);
    setErrorBanner(null);
    try {
      const updated = await api.summarizeChat(activeChat.id);
      setActiveChat(updated);
      await refreshContextPreview(updated.id);
      showToast('AI가 장기 기억 요약을 완료했습니다!');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : '요약 실패');
    } finally {
      setSummarizing(false);
    }
  };

  const handleExportChat = (format: 'md' | 'json') => {
    if (!activeChat || !activeCharacter) return;
    const userName = activePersona?.name || '당신';
    let blob: Blob;
    let filename: string;
    if (format === 'json') {
      blob = new Blob([JSON.stringify(activeChat, null, 2)], { type: 'application/json' });
      filename = `${activeCharacter.name}_${activeChat.title}.json`;
    } else {
      const md = [
        `# ${activeChat.title}`,
        `캐릭터: ${activeCharacter.name} | 페르소나: ${userName}`,
        '',
        ...activeChat.messages.map(
          (m) => `### ${m.role === 'user' ? userName : activeCharacter.name}\n\n${m.content}\n`
        ),
      ].join('\n');
      blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      filename = `${activeCharacter.name}_${activeChat.title}.md`;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.replace(/[\\/:*?"<>|]/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  };

  const isApiReady = useMemo(() => {
    if (!settings) return false;
    if (!settings.baseUrl.trim() || !settings.model.trim()) return false;
    if (settings.baseUrl.includes('openrouter.ai') && !settings.apiKey.trim()) return false;
    return true;
  }, [settings]);

  const proseClass = `prose-${settings?.uiFontStyle || 'serif'} font-${settings?.uiFontSize || 'md'}`;
  const lastMessage = activeChat?.messages[activeChat.messages.length - 1];

  if (!authChecked) {
    return <div className="lock-screen" />;
  }

  if (authLocked) {
    return (
      <LockScreen
        onUnlocked={async () => {
          setAuthLocked(false);
          await loadStudioData();
        }}
      />
    );
  }

  return (
    <div className="studio-shell">
      {/* Hidden file input for Character Card JSON Import */}
      <input
        ref={importFileRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleImportCardFile}
      />

      {/* Mobile drawer overlay backdrop */}
      {isMobile && (leftOpen || rightOpen) && (
        <div
          className="mobile-drawer-backdrop"
          onClick={() => {
            setLeftOpen(false);
            setRightOpen(false);
          }}
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside className={`left-sidebar ${leftOpen ? 'open' : 'collapsed'}`}>
        <div className="brand-header">
          <div className="brand-title">
            <div className="brand-mark">
              <Moon size={16} />
            </div>
            <div>
              <div className="brand-name">Nocturne Studio</div>
              <div className="brand-sub">Personal RP Workspace</div>
            </div>
          </div>
          <button
            className="btn-icon"
            title="사이드바 접기"
            onClick={() => setLeftOpen(false)}
          >
            <PanelLeft size={16} />
          </button>
        </div>

        {/* Characters Section */}
        <div className="sidebar-section chars">
          <div className="section-bar">
            <span className="section-label">캐릭터 ({characters.length})</span>
            <div className="section-actions">
              <button
                className="btn-icon"
                title="캐릭터 카드 JSON 가져오기 (SillyTavern V2 호환)"
                onClick={() => importFileRef.current?.click()}
              >
                <FileUp size={15} />
              </button>
              <button
                className="btn-icon"
                title="새 캐릭터 만들기"
                onClick={() => setCharModalTarget('new')}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="scroll-list">
            {characters.map((char) => (
              <div
                key={char.id}
                className={`char-item ${char.id === selectedCharId ? 'active' : ''}`}
                onClick={() => handleSelectCharacter(char)}
              >
                <Avatar src={char.avatar} name={char.name} size="md" />
                <div className="char-item-info">
                  <div className="char-item-name">
                    <span>{char.name}</span>
                    {char.statusConfig?.enabled && (
                      <Heart size={11} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    )}
                  </div>
                  <div className="char-item-tag">{char.tagline || '소개 없음'}</div>
                </div>
                <button
                  className="btn-icon char-item-edit"
                  title="캐릭터 편집"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCharModalTarget(char);
                  }}
                >
                  <Edit3 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Chats Section */}
        <div className="sidebar-section chats">
          <div className="section-bar">
            <span className="section-label">대화 세션 ({charChats.length})</span>
            <button
              className="btn btn-secondary btn-sm"
              style={{ padding: '3px 8px' }}
              disabled={!activeCharacter || isStreaming}
              onClick={handleNewChat}
            >
              <MessageSquarePlus size={13} /> 새 대화
            </button>
          </div>

          <div className="scroll-list">
            {charChats.map((c) => (
              <div
                key={c.id}
                className={`chat-item ${activeChat?.id === c.id ? 'active' : ''}`}
                onClick={() => !isStreaming && openChatSession(c.id)}
              >
                <div className="chat-item-body">
                  <div className="chat-item-title">{c.title}</div>
                  <div className="chat-item-preview">
                    {c.lastMessagePreview || `${c.messageCount}개의 메시지`}
                  </div>
                </div>
                <div className="chat-item-actions">
                  <button
                    className="btn-icon"
                    style={{ width: 24, height: 24 }}
                    title="이름 변경"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRenameChat(c);
                    }}
                  >
                    <Edit3 size={12} />
                  </button>
                  <button
                    className="btn-icon"
                    style={{ width: 24, height: 24 }}
                    title="대화 삭제"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteChat(c.id);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer: Persona & API */}
        <div className="sidebar-footer">
          <button className="footer-card-btn" onClick={() => setPersonaModalOpen(true)}>
            <Avatar src={activePersona?.avatar} name={activePersona?.name || '나'} size="sm" />
            <div className="footer-card-meta">
              <div className="footer-card-title">{activePersona?.name || '페르소나 선택'}</div>
              <div className="footer-card-sub">내 페르소나 관리 · 변경</div>
            </div>
            <User size={14} style={{ color: 'var(--text-muted)' }} />
          </button>

          <button className="footer-card-btn" onClick={() => setSettingsModalOpen(true)}>
            <span className={`status-dot ${isApiReady ? 'ok' : 'warn'}`} />
            <div className="footer-card-meta">
              <div className="footer-card-title">
                {settings?.preset ? settings.preset.toUpperCase() : 'API 설정'}
              </div>
              <div className="footer-card-sub">
                {settings?.model || '모델 미설정'}
              </div>
            </div>
            <Settings size={14} style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>
      </aside>

      {/* CENTER STAGE */}
      <main className="center-stage">
        <header className="chat-topbar">
          <div className="topbar-left">
            {(!leftOpen || isMobile) && (
              <button
                className="btn-icon"
                title="캐릭터 · 대화 목록"
                onClick={toggleLeftPanel}
              >
                <PanelLeft size={18} />
              </button>
            )}
            {activeCharacter ? (
              <>
                <Avatar src={activeCharacter.avatar} name={activeCharacter.name} size="sm" />
                <div className="topbar-char-info">
                  <div className="topbar-char-name">
                    <span>{activeCharacter.name}</span>
                    {activeCharacter.statusConfig?.enabled && activeChat && (
                      <button
                        className="pill pill-accent"
                        style={{ padding: '2px 8px', fontSize: 11 }}
                        title="상태창 열기"
                        onClick={() => {
                          setRightOpen(true);
                          setRightTab('status');
                        }}
                      >
                        <Heart size={10} /> {activeChat.status.affection} · {activeChat.status.emotion}
                      </button>
                    )}
                  </div>
                  <div className="topbar-char-sub">
                    {activeCharacter.statusConfig?.enabled && activeChat?.status.location ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={11} /> {activeChat.status.location}
                      </span>
                    ) : (
                      activeCharacter.tagline
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div style={{ fontWeight: 600 }}>캐릭터를 선택하거나 새로 만들어 주세요</div>
            )}
          </div>

          <div className="topbar-right">
            <button
              className="pill"
              title="AI 모델 / API 연결 설정"
              onClick={() => setSettingsModalOpen(true)}
            >
              <span className={`status-dot ${isApiReady ? 'ok' : 'warn'}`} />
              <span style={{ maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {settings?.model || 'API 설정 필요'}
              </span>
            </button>

            {activeCharacter && (
              <button
                className="btn-icon"
                title="캐릭터 설정 편집"
                onClick={() => setCharModalTarget(activeCharacter)}
              >
                <Edit3 size={16} />
              </button>
            )}

            <button
              className="btn-icon"
              title={rightOpen ? '우측 패널 접기' : '모듈 · 상태 · 로어북'}
              onClick={toggleRightPanel}
            >
              <PanelRight size={18} />
            </button>
          </div>
        </header>

        {/* Setup Reminder Banner */}
        {settings && !isApiReady && (
          <div className="setup-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={15} />
              <span>
                대화를 시작하려면 <strong>API 설정</strong>에서 OpenRouter 키를 입력하거나, 로컬
                서버(LM Studio / Ollama / KoboldCPP) 프리셋을 선택해 주세요.
              </span>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => setSettingsModalOpen(true)}
            >
              API 설정 열기
            </button>
          </div>
        )}

        {/* Error Banner */}
        {errorBanner && (
          <div className="error-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{errorBanner}</span>
            </div>
            <button className="btn-icon" onClick={() => setErrorBanner(null)}>
              <X size={14} />
            </button>
          </div>
        )}

        {/* Novel/RP Chat Feed */}
        <div className={`chat-canvas ${proseClass}`}>
          {!activeChat || !activeCharacter ? (
            <div className="empty-state">
              <Moon size={38} style={{ color: 'var(--accent)' }} />
              <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>
                Nocturne Studio에 오신 것을 환영합니다
              </div>
              <div style={{ maxWidth: 420, lineHeight: 1.6 }}>
                왼쪽에서 캐릭터를 선택하거나 새 캐릭터를 만들어 나만의 역할극 대화를 시작해 보세요.
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button className="btn btn-primary" onClick={() => setCharModalTarget('new')}>
                  <Plus size={15} /> 새 캐릭터 만들기
                </button>
                <button className="btn btn-secondary" onClick={() => setSettingsModalOpen(true)}>
                  <FileUp size={15} /> PC 백업 불러오기 / API 설정
                </button>
              </div>
            </div>
          ) : (
            <div className="chat-feed">
              {activeChat.messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLast = idx === activeChat.messages.length - 1;
                const isRegeneratingThis = isStreaming && streamMode === 'regenerate' && isLast && !isUser;
                const isContinuingThis = isStreaming && streamMode === 'continue' && isLast && !isUser;
                const isEditing = editingMsgId === msg.id;

                const displayedContent = isRegeneratingThis
                  ? streamingText
                  : isContinuingThis
                  ? `${msg.content}${msg.content.endsWith('\n') ? '' : '\n\n'}${streamingText}`
                  : msg.content;

                return (
                  <article
                    key={msg.id}
                    className={`msg-card ${isUser ? 'user' : 'assistant'}`}
                  >
                    <div className="msg-header">
                      <div className="msg-author">
                        <Avatar
                          src={isUser ? activePersona?.avatar : activeCharacter.avatar}
                          name={isUser ? activePersona?.name || '당신' : activeCharacter.name}
                          size="xs"
                        />
                        <span className="msg-author-name">
                          {isUser ? activePersona?.name || '당신' : activeCharacter.name}
                        </span>
                        <span className="msg-time">
                          {new Date(msg.createdAt).toLocaleTimeString('ko-KR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isRegeneratingThis && (
                          <span className="pill pill-amber" style={{ padding: '1px 7px', fontSize: 10.5 }}>
                            새 변형 생성 중...
                          </span>
                        )}
                      </div>

                      {!isStreaming && !isEditing && (
                        <div className="msg-tools">
                          <button
                            className="btn-icon"
                            title="복사"
                            onClick={() => handleCopy(msg.id, msg.content)}
                          >
                            {copiedId === msg.id ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                          <button
                            className="btn-icon"
                            title="메시지 수정"
                            onClick={() => handleStartEdit(msg.id, msg.content)}
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            className="btn-icon"
                            title="여기서부터 되감기 (이 메시지 포함 아래 전부 삭제)"
                            onClick={() => handleDeleteMsg(msg.id, true)}
                          >
                            <RotateCcw size={13} />
                          </button>
                          <button
                            className="btn-icon"
                            title="이 메시지만 삭제"
                            onClick={() => handleDeleteMsg(msg.id, false)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="inline-edit-box">
                        <textarea
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          autoFocus
                        />
                        <div className="inline-edit-actions">
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditingMsgId(null)}
                          >
                            취소
                          </button>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => handleSaveEdit(msg.id)}
                          >
                            <Check size={13} /> 수정 저장
                          </button>
                        </div>
                      </div>
                    ) : (
                      <MessageRenderer
                        content={displayedContent}
                        highlightDialogue={settings?.renderDialogueHighlight ?? true}
                        isStreaming={isRegeneratingThis || isContinuingThis}
                      />
                    )}

                    {/* Swipe bar & Quick RP actions on assistant messages */}
                    {!isUser && !isEditing && (msg.swipes.length > 1 || (isLast && !isStreaming)) && (
                      <div className="msg-footer">
                        <div>
                          {msg.swipes.length > 1 && (
                            <div className="swipe-bar">
                              <button
                                className="swipe-btn"
                                disabled={isStreaming || msg.activeSwipeIndex <= 0}
                                onClick={() => handleSwipe(msg.id, msg.activeSwipeIndex - 1)}
                                title="이전 변형"
                              >
                                <ChevronLeft size={13} />
                              </button>
                              <span style={{ padding: '0 4px' }}>
                                {msg.activeSwipeIndex + 1} / {msg.swipes.length}
                              </span>
                              <button
                                className="swipe-btn"
                                disabled={isStreaming || msg.activeSwipeIndex >= msg.swipes.length - 1}
                                onClick={() => handleSwipe(msg.id, msg.activeSwipeIndex + 1)}
                                title="다음 변형"
                              >
                                <ChevronRight size={13} />
                              </button>
                            </div>
                          )}
                        </div>

                        {isLast && !isStreaming && (
                          <div className="msg-quick-actions">
                            <button
                              className="btn btn-ghost btn-sm"
                              title="다른 답변으로 다시 생성 (스와이프에 추가됨)"
                              onClick={() => runGeneration('regenerate')}
                            >
                              <RefreshCw size={12} /> 재생성 (Reroll)
                            </button>
                            <button
                              className="btn btn-ghost btn-sm"
                              title="현재 응답 뒤에서 자연스럽게 이어 쓰기"
                              onClick={() => runGeneration('continue')}
                            >
                              <Wand2 size={12} /> 이어쓰기
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}

              {/* New Assistant Streaming Bubble (send mode) */}
              {isStreaming && streamMode === 'send' && (
                <article className="msg-card assistant">
                  <div className="msg-header">
                    <div className="msg-author">
                      <Avatar src={activeCharacter.avatar} name={activeCharacter.name} size="xs" />
                      <span className="msg-author-name">{activeCharacter.name}</span>
                      <span className="pill pill-accent" style={{ padding: '1px 7px', fontSize: 10.5 }}>
                        작성 중...
                      </span>
                    </div>
                  </div>
                  <MessageRenderer
                    content={streamingText}
                    highlightDialogue={settings?.renderDialogueHighlight ?? true}
                    isStreaming
                  />
                </article>
              )}

              <div ref={feedEndRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        {activeChat && activeCharacter && (
          <div className="composer-wrap">
            <div className="composer-inner">
              <div className="composer-toolbar">
                <div className="syntax-chips">
                  <button
                    type="button"
                    className={`syntax-chip ${directorNoteOpen || directorNote.trim() ? 'active-chip' : ''}`}
                    onClick={() => setDirectorNoteOpen(!directorNoteOpen)}
                    title="이번 턴에만 적용할 연출/답변 지시 입력"
                  >
                    <Sliders size={11} style={{ marginRight: 3, verticalAlign: -1 }} />
                    답변 지시{directorNote.trim() ? ' ●' : ''}
                  </button>
                  <button
                    type="button"
                    className="syntax-chip"
                    onClick={() => insertSyntax('*', '*')}
                    title="행동·심리 묘사 삽입"
                  >
                    *행동 묘사*
                  </button>
                  <button
                    type="button"
                    className="syntax-chip"
                    onClick={() => insertSyntax('"', '"')}
                    title="대사 따옴표 삽입"
                  >
                    &quot;대사&quot;
                  </button>

                  {settings && (
                    <>
                      <select
                        className="toolbar-select"
                        title="한 턴 응답 분량 조절"
                        value={settings.responseLength || 'long'}
                        disabled={isStreaming}
                        onChange={async (e) => {
                          const responseLength = e.target.value as ResponseLengthMode;
                          const maxTokens =
                            responseLength === 'novel'
                              ? Math.max(settings.maxTokens, 2000)
                              : responseLength === 'long'
                              ? Math.max(settings.maxTokens, 1400)
                              : settings.maxTokens;
                          const updated = await api.saveSettings({ responseLength, maxTokens });
                          setSettings(updated);
                          showToast('응답 분량 모드를 변경했습니다.');
                        }}
                      >
                        <option value="short">분량: 짧게 (1~2문단)</option>
                        <option value="medium">분량: 보통 (2~3문단)</option>
                        <option value="long">분량: 장문 (4~6문단)</option>
                        <option value="novel">분량: 연재 장문 (6~8문단)</option>
                      </select>

                      <select
                        className="toolbar-select"
                        title="웹소설 문체 프리셋"
                        value={settings.writingPreset || 'bl_tension'}
                        disabled={isStreaming}
                        onChange={async (e) => {
                          const writingPreset = e.target.value as WritingStylePreset;
                          const updated = await api.saveSettings({ writingPreset });
                          setSettings(updated);
                          showToast('웹소설 문체 프리셋을 변경했습니다.');
                        }}
                      >
                        <option value="bl_tension">문체: BL 웹소설</option>
                        <option value="romance_novel">문체: 감성 로맨스</option>
                        <option value="balanced">문체: 기본 RP</option>
                        <option value="custom">문체: 커스텀</option>
                      </select>
                    </>
                  )}
                </div>

                {!isStreaming && lastMessage?.role === 'user' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => runGeneration('send', '')}
                  >
                    <RefreshCw size={12} /> AI 답변 다시 받기
                  </button>
                )}
              </div>

              {directorNoteOpen && (
                <div className="director-note-bar">
                  <input
                    style={{ flex: 1, fontSize: 12.5, padding: '6px 10px' }}
                    placeholder="이번 턴 답변 지시 (예: 천천히 긴장감을 끌고, 강태산이 당황하며 목소리가 떨리게 묘사)"
                    value={directorNote}
                    onChange={(e) => setDirectorNote(e.target.value)}
                  />
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11.5,
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                    title="체크하면 전송 후에도 지시를 유지합니다"
                  >
                    <input
                      type="checkbox"
                      checked={keepDirectorNote}
                      onChange={(e) => setKeepDirectorNote(e.target.checked)}
                    />
                    유지
                  </label>
                  {directorNote && (
                    <button
                      type="button"
                      className="btn-icon"
                      style={{ width: 24, height: 24 }}
                      onClick={() => setDirectorNote('')}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              )}

              <div className="composer-box">
                <textarea
                  ref={composerRef}
                  className="composer-textarea"
                  rows={1}
                  placeholder={`${activeCharacter.name}에게 보낼 대사나 *행동*을 입력하세요... (Enter 전송 · Shift+Enter 줄바꿈)`}
                  value={inputText}
                  disabled={isStreaming}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (!isMobile && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (inputText.trim()) runGeneration('send');
                    }
                  }}
                />
                {isStreaming ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={handleStopStreaming}
                  >
                    <Square size={14} /> 중지
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!inputText.trim()}
                    onClick={() => runGeneration('send')}
                  >
                    <Send size={14} /> 전송
                  </button>
                )}
              </div>

              <div className="composer-hint">
                <span>페르소나: {activePersona?.name || '당신'}</span>
                <span>
                  {contextPreview
                    ? `컨텍스트 ~${contextPreview.estimatedPromptTokens.toLocaleString()} / ${contextPreview.contextLimit.toLocaleString()} tok`
                    : ''}
                </span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* RIGHT STUDIO PANEL */}
      {activeCharacter && activeChat && (
        <aside className={`right-panel ${rightOpen ? 'open' : 'collapsed'}`}>
          {isMobile && (
            <div className="mobile-panel-header">
              <span style={{ fontWeight: 700, fontSize: 13.5 }}>스튜디오 패널</span>
              <button className="btn-icon" onClick={() => setRightOpen(false)}>
                <X size={17} />
              </button>
            </div>
          )}
          <div className="panel-tabs five-tabs">
            <button
              className={`panel-tab ${rightTab === 'modules' ? 'active' : ''}`}
              onClick={() => setRightTab('modules')}
            >
              <Zap size={12} /> 모듈
            </button>
            <button
              className={`panel-tab ${rightTab === 'status' ? 'active' : ''}`}
              onClick={() => setRightTab('status')}
            >
              <Heart size={12} /> 상태
            </button>
            <button
              className={`panel-tab ${rightTab === 'memory' ? 'active' : ''}`}
              onClick={() => setRightTab('memory')}
            >
              <Brain size={12} /> 기억
            </button>
            <button
              className={`panel-tab ${rightTab === 'lorebook' ? 'active' : ''}`}
              onClick={() => setRightTab('lorebook')}
            >
              <BookOpen size={12} /> 로어북
            </button>
            <button
              className={`panel-tab ${rightTab === 'info' ? 'active' : ''}`}
              onClick={() => setRightTab('info')}
            >
              <Info size={12} /> 정보
            </button>
          </div>

          <div className="panel-content">
            {rightTab === 'modules' && (
              <ModulesPanel
                modules={modules}
                session={activeChat}
                onCreate={async (input) => {
                  const created = await api.createModule(input);
                  setModules((prev) => [...prev, created]);
                  await refreshContextPreview(activeChat.id);
                  showToast(`"${created.title}" 스위치를 추가했습니다.`);
                }}
                onUpdate={async (id, patch) => {
                  const updated = await api.updateModule(id, patch);
                  setModules((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
                  await refreshContextPreview(activeChat.id);
                }}
                onDelete={async (id) => {
                  await api.deleteModule(id);
                  setModules((prev) => prev.filter((m) => m.id !== id));
                  await refreshContextPreview(activeChat.id);
                  showToast('스위치를 삭제했습니다.');
                }}
                onSaveClues={async (storyClues) => {
                  const updated = await api.updateChat(activeChat.id, { storyClues });
                  setActiveChat(updated);
                  await refreshContextPreview(updated.id);
                }}
              />
            )}

            {rightTab === 'status' && (
              <StatusPanel
                character={activeCharacter}
                session={activeChat}
                onSaveStatus={handleSaveStatus}
                onToggleCharacterStatus={handleToggleCharacterStatus}
              />
            )}

            {rightTab === 'memory' && (
              <MemoryPanel
                session={activeChat}
                preview={contextPreview}
                summarizing={summarizing}
                onSaveMemory={handleSaveMemory}
                onAutoSummarize={handleAutoSummarize}
                onRefreshPreview={() => refreshContextPreview(activeChat.id)}
              />
            )}

            {rightTab === 'lorebook' && (
              <LorebookPanel
                character={activeCharacter}
                lorebooks={lorebooks}
                triggeredIds={contextPreview?.triggeredLoreIds || activeChat.lastTriggeredLoreIds || []}
                onCreate={async (input) => {
                  const created = await api.createLorebook(input);
                  setLorebooks((prev) => [created, ...prev]);
                  await refreshContextPreview(activeChat.id);
                  showToast('로어북 항목을 추가했습니다.');
                }}
                onUpdate={async (id, patch) => {
                  const updated = await api.updateLorebook(id, patch);
                  setLorebooks((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
                  await refreshContextPreview(activeChat.id);
                }}
                onDelete={async (id) => {
                  await api.deleteLorebook(id);
                  setLorebooks((prev) => prev.filter((e) => e.id !== id));
                  await refreshContextPreview(activeChat.id);
                  showToast('로어북 항목을 삭제했습니다.');
                }}
              />
            )}

            {rightTab === 'info' && (
              <>
                <div className="studio-card" style={{ textAlign: 'center' }}>
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
                    <Avatar src={activeCharacter.avatar} name={activeCharacter.name} size="xl" />
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{activeCharacter.name}</div>
                  <div className="form-hint" style={{ marginTop: 4 }}>
                    {activeCharacter.tagline || '소개 없음'}
                  </div>
                  {activeCharacter.tags.length > 0 && (
                    <div
                      className="lore-keywords"
                      style={{ justifyContent: 'center', marginTop: 10 }}
                    >
                      {activeCharacter.tags.map((t) => (
                        <span key={t} className="kw-chip">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                  <button
                    className="btn btn-secondary btn-sm"
                    style={{ marginTop: 12, width: '100%' }}
                    onClick={() => setCharModalTarget(activeCharacter)}
                  >
                    <Edit3 size={13} /> 캐릭터 프로필 편집
                  </button>
                </div>

                <div className="studio-card">
                  <div className="studio-card-title">
                    <span>이 대화방의 페르소나</span>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPersonaModalOpen(true)}
                    >
                      관리
                    </button>
                  </div>
                  <select
                    style={{ width: '100%' }}
                    value={activePersona?.id || ''}
                    onChange={async (e) => {
                      const updated = await api.updateChat(activeChat.id, {
                        personaId: e.target.value,
                      });
                      setActiveChat(updated);
                      await refreshContextPreview(updated.id);
                      showToast('페르소나를 변경했습니다.');
                    }}
                  >
                    {personas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="studio-card">
                  <div className="studio-card-title">
                    <span>대화 백업 · 내보내기</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleExportChat('md')}
                    >
                      <Download size={13} /> Markdown
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => handleExportChat('json')}
                    >
                      <Download size={13} /> JSON
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>
      )}

      {/* MODALS */}
      {charModalTarget && (
        <CharacterModal
          character={charModalTarget === 'new' ? null : charModalTarget}
          onClose={() => setCharModalTarget(null)}
          onSave={handleSaveCharacter}
          onDelete={handleDeleteCharacter}
        />
      )}

      {personaModalOpen && (
        <PersonaModal
          personas={personas}
          activePersonaId={activePersona?.id || null}
          onClose={() => setPersonaModalOpen(false)}
          onSelectForChat={async (personaId) => {
            if (activeChat) {
              const updated = await api.updateChat(activeChat.id, { personaId });
              setActiveChat(updated);
              await refreshContextPreview(updated.id);
            }
            showToast('페르소나가 적용되었습니다.');
          }}
          onCreate={async (input) => {
            const created = await api.createPersona(input);
            setPersonas(await api.getPersonas());
            return created;
          }}
          onUpdate={async (id, patch) => {
            await api.updatePersona(id, patch);
            setPersonas(await api.getPersonas());
            showToast('페르소나를 저장했습니다.');
          }}
          onDelete={async (id) => {
            await api.deletePersona(id);
            setPersonas(await api.getPersonas());
            showToast('페르소나를 삭제했습니다.');
          }}
        />
      )}

      {settingsModalOpen && settings && (
        <SettingsModal
          settings={settings}
          onClose={() => setSettingsModalOpen(false)}
          onBackupRestored={async () => {
            await loadStudioData();
            showToast('백업 데이터를 모두 불러왔습니다!');
          }}
          onSave={async (patch) => {
            const updated = await api.saveSettings(patch);
            setSettings(updated);
            if (activeChat) await refreshContextPreview(activeChat.id);
            showToast('설정을 저장했습니다.');
          }}
        />
      )}

      {toast && <div className="toast-notice">{toast}</div>}
    </div>
  );
}
