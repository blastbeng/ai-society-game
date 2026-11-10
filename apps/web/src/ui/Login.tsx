import { useState } from 'react';
import { api } from '../api';
import type { PublicWorld, Session } from '../types';
import { dict, type Lang } from '../i18n';
import { LogoMark } from './Icons';

interface Props {
  world: PublicWorld | null;
  serverOk: boolean;
  lang: Lang;
  onLang: (l: Lang) => void;
  onSession: (s: Session) => void;
}

type Step = 'login' | 'password' | 'offer' | 'totp' | 'recovery';

export function Login({ world, serverOk, lang, onLang, onSession }: Props) {
  const t = dict(lang);
  const [step, setStep] = useState<Step>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [totp, setTotp] = useState<{ secret: string; uri: string; qr: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [recovery, setRecovery] = useState<string[]>([]);

  const fail = (err: unknown): void => {
    const e = err as Error & { status?: number; body?: { code?: string } };
    if (e.body?.code === 'TOTP_REQUIRED') {
      setError(null);
      setStep('login');
      setCode('');
      setError(t.totpCode);
      return;
    }
    setError(e.message || t.loginError);
  };

  const login = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const s = await api.login(email, password, code || undefined);
      setSession(s);
      if (s.mustChangePassword) {
        setStep('password');
      } else if (!s.totpEnabled) {
        setStep('offer');
      } else {
        onSession(s);
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    if (newPw !== newPw2) {
      setError(t.passwordMismatch);
      return;
    }
    if (newPw.length < 10 || newPw === 'default' || newPw === email) {
      setError(t.passwordPolicy);
      return;
    }
    setBusy(true);
    try {
      const s = await api.changePassword(currentPw || password, newPw);
      setSession(s);
      setStep('offer');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const startTotp = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const setup = await api.totpSetup();
      setTotp(setup);
      setStep('totp');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const activateTotp = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.totpActivate(totpCode);
      setRecovery(res.recoveryCodes);
      setStep('recovery');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const skipTotp = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.totpSkip();
      if (session) onSession({ ...session, totpEnabled: false, mustChangePassword: false });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-veil">
      <div className="login-card">
        <div className="login-brand">
          <LogoMark size={54} />
          <div>
            <div className="login-title">A SOCIETY</div>
            <div className="login-sub">{t.about}</div>
          </div>
        </div>

        {world && (
          <div className="login-world">
            <span className="world-chip-dot" />
            {world.name}
            <span className="dot-sep">·</span>
            {serverOk ? t.live : t.serverUnreachable}
          </div>
        )}

        {step === 'login' && (
          <form onSubmit={login} className="login-form">
            <label>{t.email}<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <label>{t.password}<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
            <label className="totp-inline">{t.totpCode}
              <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" />
            </label>
            {error && <div className="form-error">{error}</div>}
            <button className="primary-btn wide" disabled={busy}>{busy ? t.authenticating : t.signIn}</button>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={changePassword} className="login-form">
            <div className="form-title">{t.onboardingTitle}</div>
            <p className="form-help">{t.onboardingBody}</p>
            <label>{t.currentPassword}<input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} required /></label>
            <label>{t.newPassword}<input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} required /></label>
            <label>{t.confirmPassword}<input type="password" value={newPw2} onChange={(e) => setNewPw2(e.target.value)} required /></label>
            <p className="form-help small">{t.passwordPolicy}</p>
            {error && <div className="form-error">{error}</div>}
            <button className="primary-btn wide" disabled={busy}>{t.savePassword}</button>
          </form>
        )}

        {step === 'offer' && (
          <div className="login-form">
            <div className="form-title">{t.totpTitle}</div>
            <p className="form-help">{t.totpBody}</p>
            {error && <div className="form-error">{error}</div>}
            <div className="offer-actions">
              <button className="primary-btn" onClick={startTotp} disabled={busy}>{t.totpActivate}</button>
              <button className="wide-btn ghost" onClick={skipTotp} disabled={busy}>{t.totpSkip}</button>
            </div>
          </div>
        )}

        {step === 'totp' && totp && (
          <form onSubmit={activateTotp} className="login-form">
            <div className="qr-wrap">
              <img src={totp.qr} alt="TOTP QR code" width={176} height={176} />
            </div>
            <div className="secret-row">{t.totpSecret}: <code>{totp.secret}</code></div>
            <label>{t.totpCode}<input inputMode="numeric" value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} required /></label>
            {error && <div className="form-error">{error}</div>}
            <button className="primary-btn wide" disabled={busy}>{t.totpActivate}</button>
            <button type="button" className="wide-btn ghost" onClick={skipTotp} disabled={busy}>{t.totpSkip}</button>
          </form>
        )}

        {step === 'recovery' && (
          <div className="login-form">
            <div className="form-title">{t.recoveryCodes}</div>
            <div className="recovery-grid">
              {recovery.map((c) => <code key={c}>{c}</code>)}
            </div>
            <button className="primary-btn wide" onClick={() => {
              if (session) onSession({ ...session, totpEnabled: true, mustChangePassword: false });
            }}>{t.continue}</button>
          </div>
        )}

        <div className="login-foot">
          <button className="link-btn" onClick={() => onLang(lang === 'en' ? 'it' : 'en')}>{lang === 'en' ? 'Italiano' : 'English'}</button>
          <span>{world ? `${world.name} · tick ${Math.round(world.tick)}` : ''}</span>
        </div>
      </div>
    </div>
  );
}
