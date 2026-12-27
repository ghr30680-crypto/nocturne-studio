import React, { useState } from 'react';
import { Download, Heart, Save, Sparkles, Trash2, Upload, UserCog, X } from 'lucide-react';
import type { Character } from '../../shared/types.ts';
import { api, readFileAsDataUrl } from '../api.ts';
import { Avatar } from './Avatar.tsx';

interface CharacterModalProps {
  character: Character | null; // null = create new
  onClose: () => void;
  onSave: (input: Partial<Character>, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const CharacterModal: React.FC<CharacterModalProps> = ({
  character,
  onClose,
  onSave,
  onDelete,
}) => {
  const [tab, setTab] = useState<'basic' | 'story' | 'status'>('basic');
  const [name, setName] = useState(character?.name || '');
  const [tagline, setTagline] = useState(character?.tagline || '');
  const [avatar, setAvatar] = useState(character?.avatar || '');
  const [tagsText, setTagsText] = useState((character?.tags || []).join(', '));
  const [description, setDescription] = useState(character?.description || '');
  const [personality, setPersonality] = useState(character?.personality || '');
  const [scenario, setScenario] = useState(character?.scenario || '');
  const [firstMessage, setFirstMessage] = useState(character?.firstMessage || '');
  const [exampleDialogue, setExampleDialogue] = useState(character?.exampleDialogue || '');
  const [systemPromptOverride, setSystemPromptOverride] = useState(
    character?.systemPromptOverride || ''
  );

  const [statusEnabled, setStatusEnabled] = useState(character?.statusConfig?.enabled ?? true);
  const [initialAffection, setInitialAffection] = useState(
    character?.statusConfig?.initialAffection ?? 30
  );
  const [initialEmotion, setInitialEmotion] = useState(
    character?.statusConfig?.initialEmotion || '평온함'
  );
  const [initialLocation, setInitialLocation] = useState(
    character?.statusConfig?.initialLocation || ''
  );
  const [initialSituation, setInitialSituation] = useState(
    character?.statusConfig?.initialSituation || ''
  );
  const [customInstruction, setCustomInstruction] = useState(
    character?.statusConfig?.customInstruction || ''
  );

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const { url } = await api.uploadImage(dataUrl);
      setAvatar(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : '이미지 업로드 실패');
    } finally {
      setUploading(false);
    }
  };

  const handleExport = async () => {
    if (!character) return;
    try {
      const card = await api.exportCharacter(character.id);
      const blob = new Blob([JSON.stringify(card, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${character.name.replace(/[^\w가-힣-]/g, '_')}_card_v2.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : '내보내기 실패');
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('캐릭터 이름을 입력해 주세요.');
      setTab('basic');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          name: name.trim(),
          tagline: tagline.trim(),
          avatar,
          tags: tagsText
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          description,
          personality,
          scenario,
          firstMessage,
          exampleDialogue,
          systemPromptOverride,
          statusConfig: {
            enabled: statusEnabled,
            initialAffection,
            initialEmotion: initialEmotion.trim() || '평온함',
            initialLocation: initialLocation.trim() || '미정',
            initialSituation: initialSituation.trim() || '대화가 시작되었다',
            customInstruction: customInstruction.trim(),
          },
        },
        character?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장 실패');
    } finally {
      setSaving(false);
    }
  };

  const applyBlNovelTemplate = () => {
    setName((prev) => prev || '서진우');
    setTagline((prev) => prev || '냉정한 겉모습 뒤에 집요한 시선을 숨긴 재벌가 후계자');
    setTagsText((prev) => prev || 'BL, 현대물, 혐관, 집착, 장문소설');
    setDescription(
      `[기본 정보] 29세, 남성. 키 188cm, 단정한 흑발과 서늘한 회색빛 눈매, 맞춤 수트가 잘 어울리는 탄탄한 체격.\n[배경 및 관계] 대형 로펌/그룹의 핵심 후계자. {{user}}(남성)와는 오래된 악연이자 서로의 약점을 쥔 아슬아슬한 관계다.\n[핵심 포인트] 평소에는 철저하게 이성적이고 여유로운 태도를 유지하지만, {{user}}가 시야에서 벗어나거나 다른 사람과 가까워질 때면 숨겨둔 소유욕과 낮은 목소리의 압박감이 드러난다.`
    );
    setPersonality(
      `- 말투: 나긋하고 정중한 존댓말을 기본으로 쓰다가, 감정이 흔들리거나 단둘이 있을 때는 낮고 느린 반말로 온도차가 확 바뀐다.\n- 감정 표현: 직접적으로 애정을 고백하기보다, 시선을 오래 머물게 하거나 거리를 좁히며 상대를 시험하고 반응을 살핀다.\n- 호칭: 평소에는 "{{user}} 씨", 단둘이 가까워졌을 때는 이름을 낮게 부른다.`
    );
    setScenario(
      `비가 쏟아지는 늦은 밤, 인적이 끊긴 호텔 라운지 바의 구석 테이블. 우연인 척 {{user}}의 맞은편에 앉은 {{char}}가 술잔을 내려놓으며 천천히 시선을 맞춘다.`
    );
    setFirstMessage(
      `*유리창 너머로 서울의 야경이 빗물에 번지고 있었다. 낮은 재즈 선율 사이로 얼음이 유리잔에 부딪히는 소리가 유난히 선명하게 울렸다. {{char}}는 테이블 위에 팔꿈치를 기댄 채, 맞은편에 앉은 {{user}}의 얼굴에서 한참 동안 시선을 떼지 않았다.*\n\n*평소와 다름없이 흐트러짐 없는 수트 차림이었지만, 느슨하게 풀린 넥타이와 살짝 가라앉은 눈빛은 그가 오늘 꽤 오래 {{user}}를 기다려 왔음을 말해주고 있었다. 그는 긴 손가락으로 위스키 잔의 테두리를 천천히 쓸어내리며 나지막이 입을 열었다.*\n\n"연락을 그렇게 피하더니, 결국 이런 곳에서 마주치네요. {{user}} 씨."\n\n*목소리는 여전히 차분하고 다정하기까지 했지만, 어딘가 도망칠 틈을 주지 않는 묘한 압박감이 묻어났다. 그가 상체를 살짝 앞으로 기울이자, 희미한 우디 향과 술기운이 섞인 공기가 두 사람 사이의 거리를 순식간에 좁혀 들었다.*\n\n"그동안 꽤 바쁘셨나 봐요. 내가 얼마나 기다렸는지는, 별로 궁금하지 않았던 모양이고."`
    );
    setExampleDialogue(
      `{{user}}: 할 말 없으면 그냥 갈게요.\n{{char}}: *{{user}}가 자리에서 일어서려는 찰나, {{char}}의 손이 망설임 없이 손목을 감싸 쥐었다. 아프지 않을 만큼의 힘이었지만 쉽게 뿌리칠 수도 없는 단단한 악력이었다. 그의 눈매가 가늘어지며 목소리가 한 톤 낮아졌다.*\n\n"벌써 가려고요? 이제 겨우 마주 앉았는데."\n\n*그가 엄지로 손목 안쪽의 맥박을 천천히 짚어내리며 씁쓸하게 웃었다. 평소와 달리 존댓말 끝이 미세하게 흔들렸다.*\n\n"도망치는 건 이제 그만할 때도 됐잖아, {{user}}. 오늘 밤은 내가 묻는 말에 대답하기 전까지 못 보내."`
    );
    setStatusEnabled(true);
    setInitialAffection(35);
    setInitialEmotion('억눌린 집요함');
    setInitialLocation('비 오는 밤 호텔 라운지 바');
    setInitialSituation('피해 다니던 {{user}}를 마침내 마주하고 대화를 붙잡아 두고 있다');
    setCustomInstruction(
      '호감도가 낮을 때는 차갑고 계산적인 존댓말과 팽팽한 신경전을 유지하고, 호감도가 높아질수록 숨겨둔 집착과 다정한 온도차가 서서히 드러난다.'
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <UserCog size={18} style={{ color: 'var(--accent)' }} />
            {character ? `${character.name} 편집` : '새 캐릭터 만들기'}
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            className={`modal-tab ${tab === 'basic' ? 'active' : ''}`}
            onClick={() => setTab('basic')}
          >
            기본 프로필
          </button>
          <button
            className={`modal-tab ${tab === 'story' ? 'active' : ''}`}
            onClick={() => setTab('story')}
          >
            시나리오 · 첫 인사 · 고급
          </button>
          <button
            className={`modal-tab ${tab === 'status' ? 'active' : ''}`}
            onClick={() => setTab('status')}
          >
            상태창 설정 ({statusEnabled ? 'ON' : 'OFF'})
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="error-banner" style={{ margin: 0, width: '100%' }}>
              <span>{error}</span>
            </div>
          )}

          {tab === 'basic' && (
            <>
              {!character && (
                <div
                  className="toggle-row"
                  style={{ borderColor: 'rgba(217, 138, 124, 0.35)', background: 'var(--accent-soft)' }}
                >
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                      장문 BL 웹소설 캐릭터 시트 템플릿
                    </div>
                    <div className="form-hint">
                      리디북스 BL 스타일의 5문단 첫 장면·말투 온도차·상태창 구성을 한 번에 채운 뒤
                      원하는 설정으로 수정할 수 있습니다.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={applyBlNovelTemplate}
                  >
                    <Sparkles size={13} /> 템플릿 채우기
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <Avatar src={avatar} name={name || '?'} size="xl" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={13} />
                      {uploading ? '업로드 중...' : '아바타 이미지 선택'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        style={{ display: 'none' }}
                        onChange={handleAvatarFile}
                      />
                    </label>
                    {avatar && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => setAvatar('')}
                      >
                        이미지 제거
                      </button>
                    )}
                  </div>
                  <div className="form-hint">
                    PNG, JPG, WEBP, GIF (최대 8MB) · 로컬 `data/uploads/` 폴더에 저장됩니다.
                  </div>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">캐릭터 이름 *</label>
                  <input
                    placeholder="예: 세라"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">한 줄 소개 (Tagline)</label>
                  <input
                    placeholder="예: 비 오는 밤에만 문을 여는 심야 서점의 주인"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  <span>외형 및 배경 설정 (Description)</span>
                  <span className="form-hint">{'{{char}}, {{user}} 치환 지원'}</span>
                </label>
                <textarea
                  rows={5}
                  placeholder="나이, 외모, 복장, 직업, 과거사, {{user}}와의 관계 등을 자유롭게 작성하세요."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">성격 · 말투 · 습관 (Personality)</label>
                <textarea
                  rows={4}
                  placeholder="성격 특징, 존댓말/반말 여부, 감정 표현 방식, 말버릇 등을 적으세요."
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">태그 (쉼표로 구분)</label>
                <input
                  placeholder="예: 로맨스, 현대판타지, 심야"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                />
              </div>
            </>
          )}

          {tab === 'story' && (
            <>
              <div className="form-group">
                <label className="form-label">초기 시나리오 (Scenario)</label>
                <textarea
                  rows={3}
                  placeholder="대화가 시작되는 시점의 장소, 분위기, 상황을 설명하세요."
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  <span>첫 인사말 (First Message)</span>
                  <span className="form-hint">*행동 묘사*와 &quot;대사&quot;를 섞어 작성</span>
                </label>
                <textarea
                  rows={5}
                  placeholder="새 대화를 시작할 때 캐릭터가 먼저 건네는 첫 장면입니다."
                  value={firstMessage}
                  onChange={(e) => setFirstMessage(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">말투 예시 대화 (Example Dialogue)</label>
                <textarea
                  rows={4}
                  placeholder={`{{user}}: 오늘 기분 어때?\n{{char}}: *살짝 미소를 지으며*\n"글쎄, {{user}} 얼굴 보니까 조금 나아진 것 같네."`}
                  value={exampleDialogue}
                  onChange={(e) => setExampleDialogue(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  <span>캐릭터 전용 시스템 프롬프트 (선택)</span>
                  <span className="form-hint">비워두면 전역 API 설정의 프롬프트 사용</span>
                </label>
                <textarea
                  rows={4}
                  placeholder="이 캐릭터에게만 별도의 연출 규칙이나 시점 지침을 적용하고 싶을 때 입력하세요."
                  value={systemPromptOverride}
                  onChange={(e) => setSystemPromptOverride(e.target.value)}
                />
              </div>
            </>
          )}

          {tab === 'status' && (
            <>
              <div className="toggle-row">
                <div>
                  <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Heart size={15} style={{ color: 'var(--accent)' }} />
                    호감도 · 감정 · 장소 상태창 활성화
                  </div>
                  <div className="form-hint" style={{ marginTop: 3 }}>
                    켜면 매 턴마다 AI가 호감도, 감정, 장소, 속마음을 갱신해 우측 패널에 표시합니다.
                    원치 않는 캐릭터는 꺼둘 수 있습니다.
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch ${statusEnabled ? 'on' : ''}`}
                  onClick={() => setStatusEnabled(!statusEnabled)}
                />
              </div>

              {statusEnabled && (
                <>
                  <div className="form-group">
                    <label className="form-label">
                      <span>초기 호감도</span>
                      <span style={{ color: 'var(--accent)' }}>{initialAffection} / 100</span>
                    </label>
                    <div className="range-row">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={initialAffection}
                        onChange={(e) => setInitialAffection(Number(e.target.value))}
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">초기 감정</label>
                      <input
                        placeholder="예: 차분한 호기심"
                        value={initialEmotion}
                        onChange={(e) => setInitialEmotion(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">초기 장소</label>
                      <input
                        placeholder="예: 월광 서점 카운터"
                        value={initialLocation}
                        onChange={(e) => setInitialLocation(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">초기 상황</label>
                    <input
                      placeholder="예: 막 들어온 상대방에게 말을 걸고 있다"
                      value={initialSituation}
                      onChange={(e) => setInitialSituation(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">상태 변화 추가 지침 (선택)</label>
                    <textarea
                      rows={3}
                      placeholder="예: 경계심이 강해서 호감도는 아주 천천히 오르며, 70 이상이 되어야 반말을 쓴다."
                      value={customInstruction}
                      onChange={(e) => setCustomInstruction(e.target.value)}
                    />
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="modal-footer">
          <div style={{ display: 'flex', gap: 8 }}>
            {character && (
              <>
                <button className="btn btn-secondary btn-sm" onClick={handleExport}>
                  <Download size={13} /> JSON 내보내기
                </button>
                {onDelete && (
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={async () => {
                      if (
                        window.confirm(
                          `"${character.name}" 캐릭터와 모든 대화 기록을 삭제할까요?`
                        )
                      ) {
                        await onDelete(character.id);
                        onClose();
                      }
                    }}
                  >
                    <Trash2 size={13} /> 삭제
                  </button>
                )}
              </>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary" onClick={onClose}>
              취소
            </button>
            <button className="btn btn-primary" disabled={saving} onClick={handleSubmit}>
              <Save size={14} /> {saving ? '저장 중...' : '저장'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
