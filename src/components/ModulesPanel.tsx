import React, { useState } from 'react';
import {
  Bookmark,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { ChatSession, PromptModule } from '../../shared/types.ts';

interface ModulesPanelProps {
  modules: PromptModule[];
  session: ChatSession;
  onCreate: (input: Partial<PromptModule>) => Promise<void>;
  onUpdate: (id: string, patch: Partial<PromptModule>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSaveClues: (clues: string[]) => Promise<void>;
}

const CATEGORY_LABEL: Record<PromptModule['category'], { label: string; cls: string }> = {
  style: { label: '문체', cls: 'pill-accent' },
  memory: { label: '기억', cls: 'pill-amber' },
  custom: { label: '커스텀', cls: 'pill-emerald' },
};

function roughTokens(text: string): number {
  if (!text.trim()) return 0;
  return Math.max(1, Math.ceil(text.length * 0.55));
}

export const ModulesPanel: React.FC<ModulesPanelProps> = ({
  modules,
  session,
  onCreate,
  onUpdate,
  onDelete,
  onSaveClues,
}) => {
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState<PromptModule['category']>('custom');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftPosition, setDraftPosition] = useState<'top' | 'bottom'>('bottom');
  const [saving, setSaving] = useState(false);

  const [newClue, setNewClue] = useState('');

  const activeCount = modules.filter((m) => m.enabled).length;

  const openNew = () => {
    setEditingId('new');
    setDraftTitle('');
    setDraftCategory('custom');
    setDraftDesc('');
    setDraftPrompt('');
    setDraftPosition('bottom');
  };

  const openEdit = (mod: PromptModule) => {
    setEditingId(mod.id);
    setDraftTitle(mod.title);
    setDraftCategory(mod.category);
    setDraftDesc(mod.description);
    setDraftPrompt(mod.prompt);
    setDraftPosition(mod.position);
  };

  const handleSaveModule = async () => {
    if (!draftTitle.trim()) return;
    setSaving(true);
    try {
      const payload: Partial<PromptModule> = {
        title: draftTitle.trim(),
        category: draftCategory,
        description: draftDesc.trim(),
        prompt: draftPrompt,
        position: draftPosition,
      };
      if (editingId === 'new') {
        await onCreate({ ...payload, enabled: true });
      } else if (editingId) {
        await onUpdate(editingId, payload);
      }
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleAddClue = async () => {
    const trimmed = newClue.trim();
    if (!trimmed) return;
    const next = [...(session.storyClues || []), trimmed];
    setNewClue('');
    await onSaveClues(next);
  };

  const handleRemoveClue = async (idx: number) => {
    const next = (session.storyClues || []).filter((_, i) => i !== idx);
    await onSaveClues(next);
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
          <Zap size={13} style={{ color: 'var(--accent)' }} />
          활성 스위치 <strong>{activeCount}</strong> / {modules.length}
        </span>
        <button className="btn btn-primary btn-sm" onClick={openNew}>
          <Plus size={13} /> 새 스위치
        </button>
      </div>

      {editingId === 'new' && (
        <div className="studio-card" style={{ borderColor: 'var(--accent)' }}>
          <div className="studio-card-title">
            <span>새 프롬프트 스위치 추가</span>
            <button className="btn-icon" onClick={() => setEditingId(null)}>
              <X size={14} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div className="form-group">
              <label className="form-label">스위치 이름 *</label>
              <input
                placeholder="예: 세부 묘사 스위치, 대사 스타일 등"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">분류</label>
                <select
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value as PromptModule['category'])}
                >
                  <option value="custom">커스텀</option>
                  <option value="style">문체</option>
                  <option value="memory">기억</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">주입 위치</label>
                <select
                  value={draftPosition}
                  onChange={(e) => setDraftPosition(e.target.value as 'top' | 'bottom')}
                >
                  <option value="bottom">프롬프트 하단 (강한 반영)</option>
                  <option value="top">시스템 상단 (배경 지침)</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">간단 설명</label>
              <input
                placeholder="카드에 표시될 한 줄 설명"
                value={draftDesc}
                onChange={(e) => setDraftDesc(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">
                <span>프롬프트 내용</span>
                <span className="form-hint">{'{{char}}, {{user}} 지원'}</span>
              </label>
              <textarea
                rows={5}
                placeholder="이 스위치가 ON일 때 AI에게 주입할 한글 또는 영문 프롬프트를 붙여넣으세요..."
                value={draftPrompt}
                onChange={(e) => setDraftPrompt(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>
                취소
              </button>
              <button
                className="btn btn-primary btn-sm"
                disabled={saving || !draftTitle.trim()}
                onClick={handleSaveModule}
              >
                <Save size={13} /> 추가
              </button>
            </div>
          </div>
        </div>
      )}

      {modules.map((mod) => {
        const cat = CATEGORY_LABEL[mod.category] || CATEGORY_LABEL.custom;
        const isEditing = editingId === mod.id;
        const isStoryClues = mod.builtInKey === 'story_clues';
        const tokens = isStoryClues ? 75 : roughTokens(mod.prompt);

        return (
          <div
            key={mod.id}
            className={`module-card ${mod.enabled ? 'enabled' : 'disabled'}`}
          >
            <div className="module-card-head">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="module-card-title">
                  <span>{mod.title}</span>
                  <span className={`pill ${cat.cls}`} style={{ padding: '1px 7px', fontSize: 10 }}>
                    {cat.label}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className={`switch ${mod.enabled ? 'on' : ''}`}
                title={mod.enabled ? '끄기' : '켜기'}
                onClick={() => onUpdate(mod.id, { enabled: !mod.enabled })}
              />
            </div>

            {mod.description && <div className="module-card-desc">{mod.description}</div>}

            {!isStoryClues && !mod.prompt.trim() && !isEditing && (
              <div className="module-empty-hint">
                아직 프롬프트가 비어 있습니다. 아래 <strong>[구성]</strong>을 눌러 원하시는 프롬프트를
                붙여넣으세요.
              </div>
            )}

            {/* Live Story Clues list inside Story Clues built-in card */}
            {isStoryClues && (
              <div className="clues-box">
                <div className="clues-head">
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Bookmark size={11} style={{ color: 'var(--accent-amber)' }} />
                    기록된 미해결 단서 ({(session.storyClues || []).length})
                  </span>
                </div>
                {(session.storyClues || []).length === 0 ? (
                  <div className="form-hint" style={{ fontSize: 11 }}>
                    대화가 진행되면 약속·복선·목표가 자동으로 기록됩니다.
                  </div>
                ) : (
                  <ul className="clues-list">
                    {(session.storyClues || []).map((clue, idx) => (
                      <li key={idx} className="clue-row">
                        <span>{clue}</span>
                        <button
                          className="btn-icon"
                          style={{ width: 20, height: 20 }}
                          title="단서 완료/삭제"
                          onClick={() => handleRemoveClue(idx)}
                        >
                          <X size={11} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                  <input
                    style={{ flex: 1, padding: '5px 8px', fontSize: 12 }}
                    placeholder="직접 단서·약속 추가..."
                    value={newClue}
                    onChange={(e) => setNewClue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        handleAddClue();
                      }
                    }}
                  />
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={!newClue.trim()}
                    onClick={handleAddClue}
                  >
                    추가
                  </button>
                </div>
              </div>
            )}

            {/* Inline Editor when "구성" clicked */}
            {isEditing && (
              <div
                style={{
                  marginTop: 8,
                  paddingTop: 10,
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div className="form-group">
                  <label className="form-label">이름</label>
                  <input
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">설명</label>
                  <input
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                  />
                </div>
                {!isStoryClues && (
                  <>
                    <div className="form-group">
                      <label className="form-label">주입 위치</label>
                      <select
                        value={draftPosition}
                        onChange={(e) => setDraftPosition(e.target.value as 'top' | 'bottom')}
                      >
                        <option value="bottom">프롬프트 하단 (강한 반영)</option>
                        <option value="top">시스템 상단 (배경 지침)</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">
                        <span>프롬프트 내용</span>
                        <span className="form-hint">{'{{char}}, {{user}} 자동 치환'}</span>
                      </label>
                      <textarea
                        rows={6}
                        placeholder="한글 또는 영문 프롬프트를 입력하세요..."
                        value={draftPrompt}
                        onChange={(e) => setDraftPrompt(e.target.value)}
                      />
                    </div>
                  </>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>
                    취소
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={saving || !draftTitle.trim()}
                    onClick={handleSaveModule}
                  >
                    <Save size={12} /> 저장
                  </button>
                </div>
              </div>
            )}

            <div className="module-card-foot">
              <span className="form-hint" style={{ fontSize: 11 }}>
                <Sparkles size={10} style={{ verticalAlign: -1, marginRight: 3 }} />
                {tokens > 0 ? `약 ${tokens} tok/턴` : '미설정'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '3px 7px', fontSize: 11.5 }}
                  onClick={() => (isEditing ? setEditingId(null) : openEdit(mod))}
                >
                  <Settings2 size={12} /> {isEditing ? '닫기' : '구성'}
                </button>
                {!isStoryClues && (
                  <button
                    className="btn-icon"
                    style={{ width: 24, height: 24 }}
                    title="삭제"
                    onClick={() => {
                      if (window.confirm(`"${mod.title}" 스위치를 삭제할까요?`)) {
                        onDelete(mod.id);
                      }
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
};
