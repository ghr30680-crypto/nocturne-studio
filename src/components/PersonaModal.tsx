import React, { useState } from 'react';
import { Check, Plus, Save, Star, Trash2, Upload, User, X } from 'lucide-react';
import type { Persona } from '../../shared/types.ts';
import { api, readFileAsDataUrl } from '../api.ts';
import { Avatar } from './Avatar.tsx';

interface PersonaModalProps {
  personas: Persona[];
  activePersonaId: string | null;
  onClose: () => void;
  onSelectForChat: (personaId: string) => Promise<void>;
  onCreate: (input: Partial<Persona>) => Promise<Persona>;
  onUpdate: (id: string, patch: Partial<Persona>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const PersonaModal: React.FC<PersonaModalProps> = ({
  personas,
  activePersonaId,
  onClose,
  onSelectForChat,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [description, setDescription] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);

  const startNew = () => {
    setEditingId('new');
    setName('');
    setAvatar('');
    setDescription('');
    setIsDefault(personas.length === 0);
  };

  const startEdit = (p: Persona) => {
    setEditingId(p.id);
    setName(p.name);
    setAvatar(p.avatar);
    setDescription(p.description);
    setIsDefault(p.isDefault);
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    const { url } = await api.uploadImage(dataUrl);
    setAvatar(url);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (editingId === 'new') {
        const created = await onCreate({
          name: name.trim(),
          avatar,
          description: description.trim(),
          isDefault,
        });
        await onSelectForChat(created.id);
      } else if (editingId) {
        await onUpdate(editingId, {
          name: name.trim(),
          avatar,
          description: description.trim(),
          isDefault,
        });
      }
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <User size={18} style={{ color: 'var(--accent)' }} />
            유저 페르소나 관리
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="form-hint">
              대화방마다 다른 내 역할(페르소나)을 적용할 수 있습니다. {'{{user}}'} 자리에 이름이
              자동 반영됩니다.
            </div>
            {!editingId && (
              <button className="btn btn-primary btn-sm" onClick={startNew}>
                <Plus size={13} /> 새 페르소나
              </button>
            )}
          </div>

          {editingId && (
            <div className="studio-card" style={{ borderColor: 'var(--accent)' }}>
              <div className="studio-card-title">
                <span>{editingId === 'new' ? '새 페르소나 만들기' : '페르소나 편집'}</span>
                <button className="btn-icon" onClick={() => setEditingId(null)}>
                  <X size={14} />
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Avatar src={avatar} name={name || '?'} size="lg" />
                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={13} /> 아바타 선택
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      style={{ display: 'none' }}
                      onChange={handleAvatarFile}
                    />
                  </label>
                  {avatar && (
                    <button className="btn btn-ghost btn-sm" onClick={() => setAvatar('')}>
                      제거
                    </button>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">이름</label>
                  <input
                    placeholder="예: 민준 / 여행자 / 나"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">페르소나 설정 (외모 · 성격 · 배경)</label>
                  <textarea
                    rows={4}
                    placeholder="캐릭터가 나를 어떻게 인식하고 대할지 참고할 정보를 적으세요."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div className="toggle-row" style={{ padding: '8px 10px' }}>
                  <span style={{ fontSize: 12.5 }}>새 대화 생성 시 기본 페르소나로 사용</span>
                  <button
                    type="button"
                    className={`switch ${isDefault ? 'on' : ''}`}
                    onClick={() => setIsDefault(!isDefault)}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditingId(null)}>
                    취소
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={saving || !name.trim()}
                    onClick={handleSave}
                  >
                    <Save size={13} /> 저장
                  </button>
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {personas.map((p) => {
              const isCurrent = p.id === activePersonaId;
              return (
                <div
                  key={p.id}
                  className="studio-card"
                  style={{
                    borderColor: isCurrent ? 'var(--accent)' : undefined,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <Avatar src={p.avatar} name={p.name} size="md" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 14 }}>{p.name}</strong>
                      {p.isDefault && (
                        <span className="pill pill-amber" style={{ padding: '1px 7px', fontSize: 10.5 }}>
                          <Star size={10} /> 기본
                        </span>
                      )}
                      {isCurrent && (
                        <span className="pill pill-emerald" style={{ padding: '1px 7px', fontSize: 10.5 }}>
                          <Check size={10} /> 현재 적용 중
                        </span>
                      )}
                    </div>
                    <div className="form-hint" style={{ marginTop: 3 }}>
                      {p.description || '설정 없음'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {!isCurrent && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => onSelectForChat(p.id)}
                      >
                        적용
                      </button>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={() => startEdit(p)}>
                      수정
                    </button>
                    {personas.length > 1 && (
                      <button
                        className="btn-icon"
                        title="삭제"
                        onClick={() => {
                          if (window.confirm(`"${p.name}" 페르소나를 삭제할까요?`)) {
                            onDelete(p.id);
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="modal-footer">
          <div />
          <button className="btn btn-secondary" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};
