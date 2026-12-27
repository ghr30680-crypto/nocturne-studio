import React, { useEffect, useState } from 'react';
import {
  Edit3,
  Heart,
  History,
  MapPin,
  MessageCircleHeart,
  Save,
  Sparkles,
  Smile,
  X,
} from 'lucide-react';
import type { Character, ChatSession, StatusState } from '../../shared/types.ts';

interface StatusPanelProps {
  character: Character;
  session: ChatSession;
  onSaveStatus: (next: Partial<StatusState>) => Promise<void>;
  onToggleCharacterStatus: (enabled: boolean) => Promise<void>;
}

export function getAffectionStage(score: number): { label: string; gradient: string } {
  if (score < 15) {
    return { label: '경계 · 거리감', gradient: 'linear-gradient(90deg, #5c6b8a, #7d8da8)' };
  }
  if (score < 30) {
    return { label: '낯섦 · 탐색', gradient: 'linear-gradient(90deg, #687fa3, #8fa2bd)' };
  }
  if (score < 50) {
    return { label: '호기심 · 관심', gradient: 'linear-gradient(90deg, #8b80b5, #c89f78)' };
  }
  if (score < 70) {
    return { label: '친밀 · 호감', gradient: 'linear-gradient(90deg, #d19b72, #df897b)' };
  }
  if (score < 85) {
    return { label: '깊은 신뢰', gradient: 'linear-gradient(90deg, #df897b, #d86e82)' };
  }
  return { label: '특별한 애정', gradient: 'linear-gradient(90deg, #e07685, #e65b78)' };
}

export const StatusPanel: React.FC<StatusPanelProps> = ({
  character,
  session,
  onSaveStatus,
  onToggleCharacterStatus,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<StatusState>(session.status);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(session.status);
    setEditing(false);
  }, [session.id, session.status]);

  const enabled = character.statusConfig?.enabled ?? false;
  const stage = getAffectionStage(session.status.affection);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveStatus(draft);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  if (!enabled) {
    return (
      <div className="studio-card" style={{ textAlign: 'center', padding: '24px 16px' }}>
        <Heart size={28} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
        <div style={{ fontWeight: 600, marginBottom: 6 }}>상태창이 꺼져 있습니다</div>
        <div className="form-hint" style={{ marginBottom: 14 }}>
          이 캐릭터의 상태창을 켜면 대화 흐름에 따라 호감도, 감정, 현재 장소, 속마음이 자동으로
          업데이트됩니다.
        </div>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => onToggleCharacterStatus(true)}
        >
          <Sparkles size={14} /> 이 캐릭터 상태창 켜기
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="studio-card">
        <div className="studio-card-title">
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Heart size={14} style={{ color: 'var(--accent)' }} />
            실시간 상태창
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {!editing ? (
              <button
                className="btn-icon"
                title="상태 수동 편집"
                onClick={() => setEditing(true)}
              >
                <Edit3 size={13} />
              </button>
            ) : (
              <button
                className="btn-icon"
                title="취소"
                onClick={() => {
                  setDraft(session.status);
                  setEditing(false);
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {!editing ? (
          <>
            <div className="affection-header">
              <div>
                <span className="affection-score">{session.status.affection}</span>
                <span className="affection-max">/ 100</span>
              </div>
              <span className="pill pill-accent">{stage.label}</span>
            </div>

            <div className="affection-bar-bg">
              <div
                className="affection-bar-fill"
                style={{
                  width: `${Math.max(0, Math.min(100, session.status.affection))}%`,
                  background: stage.gradient,
                }}
              />
            </div>

            <div className="status-grid">
              <div className="status-field">
                <div className="status-field-label">
                  <Smile size={12} /> 현재 감정
                </div>
                <div className="status-field-value">{session.status.emotion || '—'}</div>
              </div>

              <div className="status-field">
                <div className="status-field-label">
                  <MapPin size={12} /> 현재 장소
                </div>
                <div className="status-field-value">{session.status.location || '—'}</div>
              </div>

              <div className="status-field">
                <div className="status-field-label">
                  <Sparkles size={12} /> 현재 상황
                </div>
                <div className="status-field-value">{session.status.situation || '—'}</div>
              </div>

              {session.status.innerThought && (
                <div className="status-field">
                  <div className="status-field-label">
                    <MessageCircleHeart size={12} /> 속마음
                  </div>
                  <div className="status-thought">“{session.status.innerThought}”</div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">
                <span>호감도</span>
                <span>{draft.affection}</span>
              </label>
              <div className="range-row">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={draft.affection}
                  onChange={(e) => setDraft({ ...draft, affection: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">현재 감정</label>
              <input
                value={draft.emotion}
                onChange={(e) => setDraft({ ...draft, emotion: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">현재 장소</label>
              <input
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">현재 상황</label>
              <textarea
                rows={2}
                value={draft.situation}
                onChange={(e) => setDraft({ ...draft, situation: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">속마음</label>
              <textarea
                rows={2}
                value={draft.innerThought}
                onChange={(e) => setDraft({ ...draft, innerThought: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setDraft(session.status);
                  setEditing(false);
                }}
              >
                취소
              </button>
              <button className="btn btn-primary btn-sm" disabled={saving} onClick={handleSave}>
                <Save size={13} /> 저장
              </button>
            </div>
          </div>
        )}
      </div>

      {session.statusHistory.length > 0 && (
        <div className="studio-card">
          <div className="studio-card-title">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <History size={13} /> 상태 변화 기록
            </span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              최근 {Math.min(8, session.statusHistory.length)}건
            </span>
          </div>
          <div className="history-list">
            {[...session.statusHistory]
              .slice(-8)
              .reverse()
              .map((pt, idx, arr) => {
                const prev = arr[idx + 1];
                const diff = prev ? pt.affection - prev.affection : 0;
                return (
                  <div key={`${pt.messageId}-${idx}`} className="history-row">
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: 165,
                      }}
                    >
                      {pt.emotion} · {pt.location}
                    </span>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      ♥ {pt.affection}
                      {diff !== 0 && (
                        <span
                          style={{
                            marginLeft: 4,
                            fontSize: 11,
                            color: diff > 0 ? 'var(--accent-emerald)' : 'var(--danger)',
                          }}
                        >
                          ({diff > 0 ? `+${diff}` : diff})
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          className="btn btn-ghost btn-sm"
          style={{ fontSize: 11.5 }}
          onClick={() => onToggleCharacterStatus(false)}
        >
          이 캐릭터 상태창 끄기
        </button>
      </div>
    </>
  );
};
