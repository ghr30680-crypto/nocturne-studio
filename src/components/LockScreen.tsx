import React, { useState } from 'react';
import { Lock, Moon } from 'lucide-react';
import { api } from '../api.ts';

interface LockScreenProps {
  onUnlocked: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ onUnlocked }) => {
  const [passcode, setPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim() || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await api.login(passcode.trim());
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : '비밀번호가 올바르지 않습니다.');
      setPasscode('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="lock-screen">
      <form className="lock-card" onSubmit={handleSubmit}>
        <div className="lock-icon-wrap">
          <Moon size={24} />
        </div>
        <div className="lock-title">Personal Studio</div>
        <div className="lock-sub">접속 비밀번호를 입력해 주세요. (로그인 후 30일간 유지)</div>

        <div className="form-group" style={{ width: '100%', marginTop: 8 }}>
          <input
            type="password"
            autoComplete="current-password"
            placeholder="비밀번호 입력"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            autoFocus
            style={{
              width: '100%',
              textAlign: 'center',
              fontSize: 18,
              letterSpacing: '0.18em',
              padding: '12px 14px',
            }}
          />
        </div>

        {error && (
          <div style={{ color: 'var(--danger)', fontSize: 12.5, textAlign: 'center' }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitting || !passcode.trim()}
          style={{ width: '100%', padding: '11px 16px', marginTop: 4 }}
        >
          <Lock size={15} /> {submitting ? '확인 중...' : '잠금 해제'}
        </button>
      </form>
    </div>
  );
};
