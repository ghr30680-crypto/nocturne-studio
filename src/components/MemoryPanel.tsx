import React, { useEffect, useState } from 'react';
import { Brain, Cpu, Pin, RefreshCw, Save, Sparkles } from 'lucide-react';
import type { ChatSession, ContextPreview } from '../../shared/types.ts';

interface MemoryPanelProps {
  session: ChatSession;
  preview: ContextPreview | null;
  summarizing: boolean;
  onSaveMemory: (memory: { summary: string; pinnedNotes: string }) => Promise<void>;
  onAutoSummarize: () => Promise<void>;
  onRefreshPreview: () => Promise<void>;
}

export const MemoryPanel: React.FC<MemoryPanelProps> = ({
  session,
  preview,
  summarizing,
  onSaveMemory,
  onAutoSummarize,
  onRefreshPreview,
}) => {
  const [summary, setSummary] = useState(session.memory.summary);
  const [pinnedNotes, setPinnedNotes] = useState(session.memory.pinnedNotes);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSummary(session.memory.summary);
    setPinnedNotes(session.memory.pinnedNotes);
  }, [session.id, session.memory.summary, session.memory.pinnedNotes]);

  const dirty =
    summary !== session.memory.summary || pinnedNotes !== session.memory.pinnedNotes;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveMemory({ summary, pinnedNotes });
    } finally {
      setSaving(false);
    }
  };

  const ratio = preview
    ? Math.min(100, Math.round((preview.estimatedPromptTokens / Math.max(1, preview.contextLimit)) * 100))
    : 0;

  return (
    <>
      <div className="studio-card">
        <div className="studio-card-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Cpu size={14} style={{ color: 'var(--accent-amber)' }} />
            컨텍스트 토큰 현황
          </span>
          <button className="btn-icon" title="다시 계산" onClick={onRefreshPreview}>
            <RefreshCw size={12} />
          </button>
        </div>

        {preview ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                ~{preview.estimatedPromptTokens.toLocaleString()} tok
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                예산 {preview.contextLimit.toLocaleString()} ({ratio}%)
              </span>
            </div>
            <div className="token-bar-bg">
              <div
                className={`token-bar-fill ${ratio > 80 ? 'danger' : ''}`}
                style={{ width: `${ratio}%` }}
              />
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              최근 메시지 {preview.includedMessageCount} / {preview.totalMessageCount}개 포함됨
            </div>
            <div className="token-breakdown">
              <div className="token-stat">
                <span>시스템·캐릭터</span>
                <span>{preview.breakdown.systemAndCharacter}</span>
              </div>
              <div className="token-stat">
                <span>로어북</span>
                <span>{preview.breakdown.lorebook}</span>
              </div>
              <div className="token-stat">
                <span>장기 기억</span>
                <span>{preview.breakdown.memory}</span>
              </div>
              <div className="token-stat">
                <span>대화 내역</span>
                <span>{preview.breakdown.messages}</span>
              </div>
            </div>
            {preview.triggeredLoreTitles.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 5 }}>
                  현재 주입 중인 로어북:
                </div>
                <div className="lore-keywords">
                  {preview.triggeredLoreTitles.map((title) => (
                    <span key={title} className="pill pill-amber" style={{ padding: '2px 8px' }}>
                      {title}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="form-hint">대화가 선택되면 토큰 사용량이 표시됩니다.</div>
        )}
      </div>

      <div className="studio-card">
        <div className="studio-card-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Brain size={14} style={{ color: 'var(--accent)' }} />
            장기 기억 요약
          </span>
          <button
            className="btn btn-secondary btn-sm"
            disabled={summarizing || session.messages.length < 2}
            onClick={onAutoSummarize}
          >
            <Sparkles size={12} />
            {summarizing ? '요약 중...' : 'AI 자동 요약'}
          </button>
        </div>
        <div className="form-hint" style={{ marginBottom: 8 }}>
          대화가 길어질 때 이전 사건과 관계 변화를 요약해 두면 컨텍스트가 밀려도 캐릭터가 잊지
          않습니다.
        </div>
        <textarea
          rows={6}
          style={{ width: '100%' }}
          placeholder="직접 이전 줄거리를 적거나 [AI 자동 요약] 버튼을 눌러 생성하세요..."
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
        />
      </div>

      <div className="studio-card">
        <div className="studio-card-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Pin size={14} style={{ color: 'var(--accent-emerald)' }} />
            핵심 고정 기억 (Pinned)
          </span>
        </div>
        <div className="form-hint" style={{ marginBottom: 8 }}>
          절대 잊으면 안 되는 약속, 관계, 비밀 등을 적어두면 매 턴 최우선으로 주입됩니다.
        </div>
        <textarea
          rows={4}
          style={{ width: '100%' }}
          placeholder="예: 두 사람은 지난주 비 오는 날 처음 만났고, 서로 반말하기로 약속했다."
          value={pinnedNotes}
          onChange={(e) => setPinnedNotes(e.target.value)}
        />
      </div>

      {dirty && (
        <button
          className="btn btn-primary"
          style={{ width: '100%' }}
          disabled={saving}
          onClick={handleSave}
        >
          <Save size={14} /> {saving ? '저장 중...' : '기억 변경사항 저장'}
        </button>
      )}
    </>
  );
};
