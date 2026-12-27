import React, { useState } from 'react';
import { BookOpen, Edit3, Globe, Plus, Sparkles, Trash2, User, X } from 'lucide-react';
import type { Character, LorebookEntry } from '../../shared/types.ts';

interface LorebookPanelProps {
  character: Character;
  lorebooks: LorebookEntry[];
  triggeredIds: string[];
  onCreate: (entry: Partial<LorebookEntry>) => Promise<void>;
  onUpdate: (id: string, patch: Partial<LorebookEntry>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

interface DraftLore {
  id?: string;
  title: string;
  keywordsText: string;
  content: string;
  scope: string;
  alwaysOn: boolean;
  priority: number;
  scanDepth: number;
  enabled: boolean;
}

export const LorebookPanel: React.FC<LorebookPanelProps> = ({
  character,
  lorebooks,
  triggeredIds,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const [filter, setFilter] = useState<'activeChar' | 'all'>('activeChar');
  const [draft, setDraft] = useState<DraftLore | null>(null);
  const [saving, setSaving] = useState(false);

  const visibleEntries = lorebooks.filter((e) => {
    if (filter === 'all') return true;
    return e.scope === 'global' || e.scope === character.id;
  });

  const openNew = () => {
    setDraft({
      title: '',
      keywordsText: '',
      content: '',
      scope: character.id,
      alwaysOn: false,
      priority: 60,
      scanDepth: 6,
      enabled: true,
    });
  };

  const openEdit = (entry: LorebookEntry) => {
    setDraft({
      id: entry.id,
      title: entry.title,
      keywordsText: entry.keywords.join(', '),
      content: entry.content,
      scope: entry.scope,
      alwaysOn: entry.alwaysOn,
      priority: entry.priority,
      scanDepth: entry.scanDepth || 6,
      enabled: entry.enabled,
    });
  };

  const handleSave = async () => {
    if (!draft || !draft.title.trim()) return;
    setSaving(true);
    try {
      const payload: Partial<LorebookEntry> = {
        title: draft.title.trim(),
        keywords: draft.keywordsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        content: draft.content.trim(),
        scope: draft.scope,
        alwaysOn: draft.alwaysOn,
        priority: draft.priority,
        scanDepth: draft.scanDepth,
        enabled: draft.enabled,
      };
      if (draft.id) {
        await onUpdate(draft.id, payload);
      } else {
        await onCreate(payload);
      }
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            className={`btn btn-sm ${filter === 'activeChar' ? 'btn-secondary' : 'btn-ghost'}`}
            onClick={() => setFilter('activeChar')}
          >
            현재 캐릭터
          </button>
          <button
            className={`btn btn-sm ${filter === 'all' ? 'btn-secondary' : 'btn-ghost'}`}
            onClick={() => setFilter('all')}
          >
            전체 ({lorebooks.length})
          </button>
        </div>
        <button className="btn btn-primary btn-sm" onClick={openNew}>
          <Plus size={13} /> 항목 추가
        </button>
      </div>

      {draft && (
        <div className="studio-card" style={{ borderColor: 'var(--accent)' }}>
          <div className="studio-card-title">
            <span>{draft.id ? '로어북 항목 수정' : '새 로어북 항목'}</span>
            <button className="btn-icon" onClick={() => setDraft(null)}>
              <X size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">제목</label>
              <input
                placeholder="예: 월광 서점, 은빛 책갈피"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">적용 범위</label>
              <select
                value={draft.scope}
                onChange={(e) => setDraft({ ...draft, scope: e.target.value })}
              >
                <option value={character.id}>{character.name} 전용</option>
                <option value="global">모든 캐릭터 (전역)</option>
              </select>
            </div>

            <div className="toggle-row" style={{ padding: '7px 10px' }}>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>상시 활성화 (Always On)</div>
                <div className="form-hint">키워드 등장 여부와 무관하게 항상 주입</div>
              </div>
              <button
                type="button"
                className={`switch ${draft.alwaysOn ? 'on' : ''}`}
                onClick={() => setDraft({ ...draft, alwaysOn: !draft.alwaysOn })}
              />
            </div>

            {!draft.alwaysOn && (
              <div className="form-group">
                <label className="form-label">트리거 키워드 (쉼표로 구분)</label>
                <input
                  placeholder="예: 책갈피, 은빛, 비밀"
                  value={draft.keywordsText}
                  onChange={(e) => setDraft({ ...draft, keywordsText: e.target.value })}
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">세계관 / 설정 내용</label>
              <textarea
                rows={4}
                placeholder="키워드가 대화에 등장했을 때 AI에게 주입할 설정을 적으세요. ({{char}}, {{user}} 사용 가능)"
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                <span>우선순위</span>
                <span>{draft.priority}</span>
              </label>
              <div className="range-row">
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={draft.priority}
                  onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setDraft(null)}>
                취소
              </button>
              <button
                className="btn btn-primary btn-sm"
                disabled={saving || !draft.title.trim()}
                onClick={handleSave}
              >
                {saving ? '저장 중...' : '저장'}
              </button>
            </div>
          </div>
        </div>
      )}

      {visibleEntries.length === 0 ? (
        <div className="studio-card" style={{ textAlign: 'center', padding: '24px 14px' }}>
          <BookOpen size={24} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
          <div className="form-hint">
            등록된 로어북 항목이 없습니다. 세계관 설정이나 특정 장소·물건 키워드를 추가해 보세요.
          </div>
        </div>
      ) : (
        visibleEntries.map((entry) => {
          const isTriggered = triggeredIds.includes(entry.id);
          return (
            <div
              key={entry.id}
              className={`lore-item ${isTriggered ? 'triggered' : ''} ${
                !entry.enabled ? 'disabled' : ''
              }`}
            >
              <div className="lore-top">
                <div className="lore-title">
                  {isTriggered && (
                    <Sparkles size={13} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />
                  )}
                  <span>{entry.title}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <button
                    className={`switch ${entry.enabled ? 'on' : ''}`}
                    style={{ transform: 'scale(0.8)' }}
                    title={entry.enabled ? '비활성화' : '활성화'}
                    onClick={() => onUpdate(entry.id, { enabled: !entry.enabled })}
                  />
                  <button className="btn-icon" title="수정" onClick={() => openEdit(entry)}>
                    <Edit3 size={12} />
                  </button>
                  <button
                    className="btn-icon"
                    title="삭제"
                    onClick={() => {
                      if (window.confirm(`"${entry.title}" 항목을 삭제할까요?`)) {
                        onDelete(entry.id);
                      }
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              <div className="lore-keywords">
                <span className="kw-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  {entry.scope === 'global' ? <Globe size={10} /> : <User size={10} />}
                  {entry.scope === 'global' ? '전역' : '전용'}
                </span>
                {entry.alwaysOn ? (
                  <span className="pill pill-emerald" style={{ padding: '1px 7px', fontSize: 10.5 }}>
                    상시 주입
                  </span>
                ) : (
                  entry.keywords.map((kw) => (
                    <span key={kw} className="kw-chip">
                      #{kw}
                    </span>
                  ))
                )}
              </div>

              <div className="lore-preview">{entry.content}</div>
            </div>
          );
        })
      )}
    </>
  );
};
