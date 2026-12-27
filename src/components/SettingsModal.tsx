import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Plug,
  RefreshCw,
  Save,
  Sliders,
  Sparkles,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ApiSettings,
  ModelOption,
  ProviderPreset,
  ResponseLengthMode,
  WritingStylePreset,
} from '../../shared/types.ts';
import { api, IS_STATIC_MODE } from '../api.ts';

interface SettingsModalProps {
  settings: ApiSettings;
  onClose: () => void;
  onSave: (patch: Partial<ApiSettings>) => Promise<void>;
  onBackupRestored?: () => Promise<void>;
}

const PRESET_INFO: Record<
  ProviderPreset,
  { label: string; baseUrl: string; defaultModel: string; hint: string }
> = {
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'deepseek/deepseek-chat',
    hint: '한국어 RP 품질 최고 추천. OpenRouter API 키를 입력하고 DeepSeek, Qwen 대형, Mistral 등 오픈 모델을 종량제로 사용하세요.',
  },
  lmstudio: {
    label: 'LM Studio',
    baseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    hint: 'AMD RX 9060 (8GB VRAM) 로컬 무료 실행 추천! LM Studio에서 Vulkan 백엔드로 7B~12B Q4 모델을 로드하고 Developer 탭에서 Local Server를 켜세요.',
  },
  ollama: {
    label: 'Ollama',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    hint: '로컬 Ollama 실행 후 OpenAI 호환 주소(localhost:11434/v1)로 연결합니다. 모델 목록 불러오기를 누르면 설치된 모델이 표시됩니다.',
  },
  koboldcpp: {
    label: 'KoboldCPP',
    baseUrl: 'http://localhost:5001/v1',
    defaultModel: 'koboldcpp',
    hint: 'AMD GPU Vulkan 지원이 뛰어난 단일 실행 파일 로컬 서버입니다. 실행 후 localhost:5001/v1로 바로 연결됩니다.',
  },
  custom: {
    label: '커스텀 API',
    baseUrl: '',
    defaultModel: '',
    hint: 'OpenAI 호환 `/chat/completions`를 지원하는 모든 서버(vLLM, RunPod, Featherless 등)의 Base URL을 입력할 수 있습니다.',
  },
};

const OPENROUTER_QUICK_MODELS = [
  { id: 'deepseek/deepseek-v4.1-flash:nitro', label: 'DeepSeek V4.1 Flash (초고속 추천)' },
  { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash (최저가)' },
  { id: 'deepseek/deepseek-v4-pro-0813', label: 'DeepSeek V4 Pro (고밀도 장문)' },
  { id: 'deepseek/deepseek-v3.2:nitro', label: 'DeepSeek V3.2 (균형형)' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onClose,
  onSave,
  onBackupRestored,
}) => {
  const [tab, setTab] = useState<'connection' | 'generation' | 'ui' | 'backup'>('connection');
  const [draft, setDraft] = useState<ApiSettings>({ ...settings });
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [modelFilter, setModelFilter] = useState('');
  const [loadingModels, setLoadingModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [newPasscode, setNewPasscode] = useState('');
  const [passcodeMsg, setPasscodeMsg] = useState('');
  const [includeApiKeyBackup, setIncludeApiKeyBackup] = useState(true);
  const [backupMsg, setBackupMsg] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);

  const selectPreset = (preset: ProviderPreset) => {
    const info = PRESET_INFO[preset];
    setDraft((prev) => ({
      ...prev,
      preset,
      baseUrl: preset === 'custom' ? prev.baseUrl : info.baseUrl,
      model: preset === 'custom' ? prev.model : info.defaultModel,
    }));
    setTestResult(null);
    setModels([]);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testConnection(draft.baseUrl, draft.apiKey);
      if (res.ok) {
        setTestResult({ ok: true, text: res.message || '연결 성공!' });
      } else {
        setTestResult({ ok: false, text: res.error || '연결 실패' });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : '연결 테스트 오류',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleLoadModels = async () => {
    setLoadingModels(true);
    setTestResult(null);
    try {
      const res = await api.fetchModels(draft.baseUrl, draft.apiKey);
      setModels(res.models);
      setTestResult({
        ok: true,
        text: `모델 ${res.models.length}개를 불러왔습니다.`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        text: err instanceof Error ? err.message : '모델 목록 조회 실패',
      });
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const filteredModels = modelFilter.trim()
    ? models.filter((m) => m.id.toLowerCase().includes(modelFilter.trim().toLowerCase()))
    : models;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Sliders size={18} style={{ color: 'var(--accent)' }} />
            AI 연결 · 생성 · 화면 설정
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs">
          <button
            className={`modal-tab ${tab === 'connection' ? 'active' : ''}`}
            onClick={() => setTab('connection')}
          >
            API · 로컬 모델 연결
          </button>
          <button
            className={`modal-tab ${tab === 'generation' ? 'active' : ''}`}
            onClick={() => setTab('generation')}
          >
            프롬프트 · 파라미터
          </button>
          <button
            className={`modal-tab ${tab === 'ui' ? 'active' : ''}`}
            onClick={() => setTab('ui')}
          >
            화면 · 잠금
          </button>
          <button
            className={`modal-tab ${tab === 'backup' ? 'active' : ''}`}
            onClick={() => setTab('backup')}
          >
            백업 · 기기 이전
          </button>
        </div>

        <div className="modal-body">
          {tab === 'connection' && (
            <>
              <div className="form-group">
                <label className="form-label">연결 프리셋 (외부 API ↔ 로컬 전환)</label>
                <div className="preset-grid">
                  {(Object.keys(PRESET_INFO) as ProviderPreset[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={`preset-btn ${draft.preset === key ? 'active' : ''}`}
                      onClick={() => selectPreset(key)}
                    >
                      {PRESET_INFO[key].label}
                    </button>
                  ))}
                </div>
                <div className="form-hint" style={{ marginTop: 4 }}>
                  {PRESET_INFO[draft.preset].hint}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">API Base URL (OpenAI 호환 /v1)</label>
                <input
                  placeholder="https://openrouter.ai/api/v1"
                  value={draft.baseUrl}
                  onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  <span>API Key</span>
                  <span className="form-hint">로컬 서버(LM Studio/Ollama/KoboldCPP)는 비워둬도 됩니다</span>
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    style={{ flex: 1 }}
                    type={showKey ? 'text' : 'password'}
                    placeholder="sk-or-v1-..."
                    value={draft.apiKey}
                    onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowKey(!showKey)}
                  >
                    {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  <span>사용할 모델 ID</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={loadingModels}
                      onClick={handleLoadModels}
                    >
                      <RefreshCw size={12} /> {loadingModels ? '불러오는 중...' : '모델 목록 불러오기'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={testing}
                      onClick={handleTest}
                    >
                      <Plug size={12} /> {testing ? '테스트 중...' : '연결 테스트'}
                    </button>
                  </div>
                </label>
                <input
                  placeholder="예: deepseek/deepseek-chat 또는 로컬 모델명"
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                />
                {draft.preset === 'openrouter' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 4 }}>
                    {OPENROUTER_QUICK_MODELS.map((qm) => (
                      <button
                        key={qm.id}
                        type="button"
                        className="syntax-chip"
                        style={{
                          borderColor: draft.model === qm.id ? 'var(--accent)' : undefined,
                          color: draft.model === qm.id ? 'var(--accent)' : undefined,
                        }}
                        onClick={() => setDraft({ ...draft, model: qm.id })}
                      >
                        {qm.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {models.length > 0 && (
                <div className="studio-card" style={{ padding: 10 }}>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    <input
                      style={{ flex: 1 }}
                      placeholder="모델 이름 검색 (예: deepseek, qwen, mistral, llama)..."
                      value={modelFilter}
                      onChange={(e) => setModelFilter(e.target.value)}
                    />
                  </div>
                  <div style={{ maxHeight: 165, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {filteredModels.slice(0, 80).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="chat-item"
                        style={{
                          padding: '6px 9px',
                          textAlign: 'left',
                          background: draft.model === m.id ? 'var(--accent-soft)' : undefined,
                          borderColor: draft.model === m.id ? 'var(--accent)' : undefined,
                        }}
                        onClick={() => setDraft({ ...draft, model: m.id })}
                      >
                        <span style={{ fontSize: 12.5 }}>{m.id}</span>
                      </button>
                    ))}
                    {filteredModels.length === 0 && (
                      <div className="form-hint" style={{ padding: 8 }}>
                        검색 결과가 없습니다.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {testResult && (
                <div
                  className={testResult.ok ? 'setup-banner' : 'error-banner'}
                  style={{
                    margin: 0,
                    width: '100%',
                    background: testResult.ok ? 'var(--accent-emerald-soft)' : undefined,
                    borderColor: testResult.ok ? 'rgba(110, 196, 156, 0.35)' : undefined,
                    color: testResult.ok ? '#a7eccb' : undefined,
                    justifyContent: 'flex-start',
                  }}
                >
                  {testResult.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <span>{testResult.text}</span>
                </div>
              )}
            </>
          )}

          {tab === 'generation' && (
            <>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">응답 분량 모드</label>
                  <select
                    value={draft.responseLength || 'long'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        responseLength: e.target.value as ResponseLengthMode,
                        maxTokens:
                          e.target.value === 'novel'
                            ? Math.max(draft.maxTokens, 2000)
                            : e.target.value === 'long'
                            ? Math.max(draft.maxTokens, 1400)
                            : draft.maxTokens,
                      })
                    }
                  >
                    <option value="short">짧게 (1~2문단 · 빠른 대화)</option>
                    <option value="medium">보통 (2~3문단 · 균형)</option>
                    <option value="long">장문 웹소설 (4~6문단 · 추천)</option>
                    <option value="novel">연재 장문형 (6~8문단 · 리디북스 호흡)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">웹소설 문체 프리셋</label>
                  <select
                    value={draft.writingPreset || 'bl_tension'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        writingPreset: e.target.value as WritingStylePreset,
                      })
                    }
                  >
                    <option value="bl_tension">BL 로맨스 웹소설 (감정선·텐션 중심)</option>
                    <option value="romance_novel">감성 로맨스 웹소설</option>
                    <option value="balanced">기본 몰입형 RP</option>
                    <option value="custom">프리셋 끄기 (작가 노트만 사용)</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  <span>기본 글로벌 시스템 프롬프트</span>
                  <span className="form-hint">{'{{char}}, {{user}} 자동 치환'}</span>
                </label>
                <textarea
                  rows={5}
                  value={draft.systemPrompt}
                  onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Sparkles size={13} style={{ color: 'var(--accent-amber)' }} />
                    작가 노트 (Author&apos;s Note · 장르/분위기/연출 자유 입력)
                  </span>
                  <span className="form-hint">프롬프트 후반부에 강하게 주입됩니다</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="원하는 장르 분위기, 감정 텐션, 대사 수위, 서술 시점 등 개인 취향 지침을 자유롭게 적어두세요."
                  value={draft.authorNote}
                  onChange={(e) => setDraft({ ...draft, authorNote: e.target.value })}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">
                    <span>Temperature (창의성)</span>
                    <span className="range-val">{draft.temperature.toFixed(2)}</span>
                  </label>
                  <div className="range-row">
                    <input
                      type="range"
                      min={0}
                      max={1.8}
                      step={0.05}
                      value={draft.temperature}
                      onChange={(e) => setDraft({ ...draft, temperature: Number(e.target.value) })}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">
                    <span>Min-P (번역투·어색한 단어 억제)</span>
                    <span className="range-val">{(draft.minP ?? 0.05).toFixed(2)}</span>
                  </label>
                  <div className="range-row">
                    <input
                      type="range"
                      min={0}
                      max={0.25}
                      step={0.01}
                      value={draft.minP ?? 0.05}
                      onChange={(e) => setDraft({ ...draft, minP: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">
                    <span>Repetition Penalty (장문 반복 억제)</span>
                    <span className="range-val">{(draft.repetitionPenalty ?? 1.08).toFixed(2)}</span>
                  </label>
                  <div className="range-row">
                    <input
                      type="range"
                      min={1.0}
                      max={1.3}
                      step={0.01}
                      value={draft.repetitionPenalty ?? 1.08}
                      onChange={(e) =>
                        setDraft({ ...draft, repetitionPenalty: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">
                    <span>Top-P</span>
                    <span className="range-val">{draft.topP.toFixed(2)}</span>
                  </label>
                  <div className="range-row">
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={draft.topP}
                      onChange={(e) => setDraft({ ...draft, topP: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">
                    <span>Frequency Penalty (반복 억제)</span>
                    <span className="range-val">{draft.frequencyPenalty.toFixed(2)}</span>
                  </label>
                  <div className="range-row">
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={draft.frequencyPenalty}
                      onChange={(e) =>
                        setDraft({ ...draft, frequencyPenalty: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">
                    <span>Presence Penalty (새 주제 유도)</span>
                    <span className="range-val">{draft.presencePenalty.toFixed(2)}</span>
                  </label>
                  <div className="range-row">
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={draft.presencePenalty}
                      onChange={(e) =>
                        setDraft({ ...draft, presencePenalty: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">최대 응답 길이 (Max Tokens)</label>
                  <input
                    type="number"
                    min={128}
                    max={8192}
                    step={100}
                    value={draft.maxTokens}
                    onChange={(e) => setDraft({ ...draft, maxTokens: Number(e.target.value) || 1000 })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">컨텍스트 예산 (Context Limit)</label>
                  <input
                    type="number"
                    min={2048}
                    max={128000}
                    step={1024}
                    value={draft.contextLimit}
                    onChange={(e) =>
                      setDraft({ ...draft, contextLimit: Number(e.target.value) || 16000 })
                    }
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">
                  <span>로어북 기본 스캔 깊이 (최근 메시지 수)</span>
                  <span className="range-val">{draft.lorebookScanDepth}개</span>
                </label>
                <div className="range-row">
                  <input
                    type="range"
                    min={2}
                    max={20}
                    step={1}
                    value={draft.lorebookScanDepth}
                    onChange={(e) =>
                      setDraft({ ...draft, lorebookScanDepth: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
            </>
          )}

          {tab === 'ui' && (
            <>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">본문 글꼴 스타일</label>
                  <select
                    value={draft.uiFontStyle}
                    onChange={(e) =>
                      setDraft({ ...draft, uiFontStyle: e.target.value as 'serif' | 'sans' })
                    }
                  >
                    <option value="serif">소설 명조체 (Noto Serif KR)</option>
                    <option value="sans">깔끔 고딕체 (Noto Sans KR)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">본문 글자 크기</label>
                  <select
                    value={draft.uiFontSize}
                    onChange={(e) =>
                      setDraft({ ...draft, uiFontSize: e.target.value as 'sm' | 'md' | 'lg' })
                    }
                  >
                    <option value="sm">작게</option>
                    <option value="md">보통 (추천)</option>
                    <option value="lg">크게</option>
                  </select>
                </div>
              </div>

              <div className="toggle-row">
                <div>
                  <div style={{ fontWeight: 600 }}>대사(&quot;...&quot;) · 지문(*...*) 시각적 강조</div>
                  <div className="form-hint">
                    큰따옴표 대사는 선명하게, 별표 행동/심리 묘사는 은은한 이탤릭으로 구분해
                    소설처럼 보여줍니다.
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch ${draft.renderDialogueHighlight ? 'on' : ''}`}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      renderDialogueHighlight: !draft.renderDialogueHighlight,
                    })
                  }
                />
              </div>

              <div className="studio-card" style={{ marginTop: 6 }}>
                <div className="studio-card-title">
                  <span>모바일 · 외부 접속 비밀번호 변경</span>
                </div>
                <div className="form-hint" style={{ marginBottom: 8 }}>
                  PC 로컬(`localhost:3100`)은 바로 열리며, 모바일이나 외부 터널 접속 시 이
                  비밀번호로 보호됩니다.
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    style={{ flex: 1 }}
                    type="password"
                    placeholder="새 비밀번호 (4자리 이상)"
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={newPasscode.trim().length < 4}
                    onClick={async () => {
                      setPasscodeMsg('');
                      try {
                        await api.changePasscode(newPasscode.trim());
                        setNewPasscode('');
                        setPasscodeMsg('비밀번호가 변경되었습니다! (외부 기기는 새 비밀번호로 재로그인 필요)');
                      } catch (err) {
                        setPasscodeMsg(err instanceof Error ? err.message : '변경 실패');
                      }
                    }}
                  >
                    변경
                  </button>
                </div>
                {passcodeMsg && (
                  <div className="form-hint" style={{ marginTop: 6, color: 'var(--accent-emerald)' }}>
                    {passcodeMsg}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'backup' && (
            <>
              <div className="studio-card">
                <div className="studio-card-title">
                  <span>현재 저장 모드</span>
                  <span className="pill pill-emerald" style={{ padding: '2px 8px' }}>
                    {IS_STATIC_MODE ? '클라우드 서버리스 (브라우저 IndexedDB)' : '로컬 PC 서버 (data/ 폴더)'}
                  </span>
                </div>
                <div className="form-hint">
                  {IS_STATIC_MODE
                    ? '모든 캐릭터·일러스트·대화·로어북·API 키가 이 기기의 브라우저(IndexedDB)에만 안전하게 보관됩니다. GitHub 등 외부 서버에는 전송되지 않습니다.'
                    : '모든 데이터가 PC의 data/ 폴더에 저장 중입니다. 아래 버튼으로 전체 백업 파일을 받아 GitHub Pages(모바일)에서 그대로 불러올 수 있습니다.'}
                </div>
              </div>

              <div className="studio-card">
                <div className="studio-card-title">
                  <span>1. 전체 데이터 백업 내보내기 (.json)</span>
                </div>
                <div className="form-hint" style={{ marginBottom: 10 }}>
                  모든 캐릭터, 아바타 이미지, 페르소나, 로어북, 프롬프트 스위치 모듈, 대화 내역을
                  하나의 파일로 저장합니다.
                </div>
                <div className="toggle-row" style={{ marginBottom: 10, padding: '8px 10px' }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>OpenRouter API 키도 함께 포함</div>
                    <div className="form-hint">내 폰으로 옮길 때 켜두면 키를 다시 입력할 필요 없음 (남에게 공유 금지)</div>
                  </div>
                  <button
                    type="button"
                    className={`switch ${includeApiKeyBackup ? 'on' : ''}`}
                    onClick={() => setIncludeApiKeyBackup(!includeApiKeyBackup)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={backupBusy}
                  onClick={async () => {
                    setBackupBusy(true);
                    setBackupMsg('');
                    try {
                      const bundle = await api.exportBackup(includeApiKeyBackup);
                      const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `nocturne-backup-${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                      setBackupMsg(
                        `백업 저장 완료! (캐릭터 ${bundle.characters.length}명 · 로어북 ${bundle.lorebooks.length}개 · 대화 ${bundle.chats.length}개)`
                      );
                    } catch (err) {
                      setBackupMsg(err instanceof Error ? err.message : '백업 내보내기 실패');
                    } finally {
                      setBackupBusy(false);
                    }
                  }}
                >
                  <Download size={14} /> {backupBusy ? '생성 중...' : '전체 백업 파일 다운로드'}
                </button>
              </div>

              <div className="studio-card">
                <div className="studio-card-title">
                  <span>2. 백업 파일 불러오기 / 기기 이전 (.json)</span>
                </div>
                <div className="form-hint" style={{ marginBottom: 10 }}>
                  PC나 다른 기기에서 내보낸 백업 `.json` 파일을 선택하면 캐릭터·일러스트·로어북·모듈·대화가
                  한 번에 복원됩니다.
                </div>
                <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> {backupBusy ? '불러오는 중...' : '백업 JSON 파일 선택'}
                  <input
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    disabled={backupBusy}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (
                        !window.confirm(
                          '현재 기기의 캐릭터·로어북·대화 데이터를 선택한 백업 파일로 덮어쓸까요?'
                        )
                      ) {
                        return;
                      }
                      setBackupBusy(true);
                      setBackupMsg('');
                      try {
                        const text = await file.text();
                        const json = JSON.parse(text);
                        const res = await api.importBackup(json);
                        await onBackupRestored?.();
                        setBackupMsg(
                          `복원 완료! (캐릭터 ${res.counts.characters}명 · 로어북 ${res.counts.lorebooks}개 · 모듈 ${res.counts.modules}개 · 대화 ${res.counts.chats}개)`
                        );
                      } catch (err) {
                        setBackupMsg(err instanceof Error ? err.message : '백업 불러오기 실패');
                      } finally {
                        setBackupBusy(false);
                      }
                    }}
                  />
                </label>
              </div>

              {backupMsg && (
                <div
                  className="setup-banner"
                  style={{
                    margin: 0,
                    width: '100%',
                    background: 'var(--accent-emerald-soft)',
                    borderColor: 'rgba(110, 196, 156, 0.35)',
                    color: '#a7eccb',
                  }}
                >
                  <span>{backupMsg}</span>
                </div>
              )}
            </>
          )}
        </div>

        <div className="modal-footer">
          <div className="form-hint">
            {IS_STATIC_MODE
              ? '설정은 이 브라우저의 IndexedDB에만 저장됩니다.'
              : '설정은 로컬 data/settings.json에 저장됩니다.'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary" onClick={onClose}>
              취소
            </button>
            <button className="btn btn-primary" disabled={saving} onClick={handleSave}>
              <Save size={14} /> {saving ? '저장 중...' : '설정 저장'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
