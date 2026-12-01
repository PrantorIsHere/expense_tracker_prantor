import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Check, Eye, EyeOff, LoaderCircle, WalletCards } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { getCurrentSession, loginUser, registerUser } from '@/lib/auth';
import type { Session } from '@/types/auth';
import './login.css';

const providers = [
  { id: 'google', label: 'Google' }, { id: 'azure', label: 'Microsoft' },
  { id: 'x', label: 'X' }, { id: 'facebook', label: 'Facebook' },
];
const verifierKey = 'expense-tracker:oauth-verifier';

function Brand() {
  return <div className="auth-brand"><span><WalletCards size={21} aria-hidden /></span>Expense Tracker</div>;
}

function Preview() {
  return <aside className="auth-aside">
    <Brand />
    <div className="auth-intro">
      <h2>Your money,<br /><em>in focus.</em></h2>
      <p>Track your spending, manage accounts, and see where your money goes.</p>
    </div>
    <div className="auth-demo" aria-label="Example monthly balance and spending chart">
      <div className="auth-balance">
        <div className="auth-demo-label"><span>Monthly overview</span><WalletCards size={16} aria-hidden /></div>
        <strong>৳48,650<span>.00</span></strong>
        <div className="auth-chart" aria-hidden>{[28, 40, 33, 53, 41, 62, 51, 73, 64, 82, 70, 96].map((height, i) =>
          <i key={i} style={{ height: height + '%' }} />)}</div>
        <div className="auth-demo-months"><span>Jan</span><span>Jun</span><span>Dec</span></div>
      </div>
      <div className="auth-receipt"><span className="auth-receipt-icon"><ArrowDownLeft size={20} /></span><div>Income received<small>Salary deposit</small></div><b>+৳12,000</b></div>
    </div>
    <span className="auth-sample">Illustrative account overview</span>
  </aside>;
}

function Password({ confirm = false, signingUp, onValue }: { confirm?: boolean; signingUp: boolean; onValue?: (value: string) => void }) {
  const [visible, setVisible] = useState(false);
  const id = confirm ? 'confirmation' : 'password';
  const label = confirm ? 'Confirm password' : 'Password';
  return <div className="auth-field">
    <label htmlFor={id}>{label}</label>
    <div className="auth-password">
      <input id={id} name={id} type={visible ? 'text' : 'password'} required minLength={signingUp ? 6 : undefined}
        autoComplete={signingUp ? 'new-password' : 'current-password'} placeholder={confirm ? 'Repeat password' : 'Enter password'}
        onChange={onValue ? e => onValue(e.target.value) : undefined} />
      <button type="button" onClick={() => setVisible(v => !v)} aria-pressed={visible} aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}>
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  </div>;
}

export default function LoginPage({ onAuthSuccess }: { onAuthSuccess: (session: Session) => void }) {
  const [signingUp, setSigningUp] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [enabled, setEnabled] = useState<string[] | null>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  useEffect(() => {
    const url = new URL(window.location.href);
    const callback = url.searchParams.get('social') === 'callback';
    if (callback) window.history.replaceState(null, '', url.pathname);
    apiClient.getSocialProviders().then(data => setEnabled(data.providers)).catch(() => setEnabled([]));
    if (!callback) return;
    const code = url.searchParams.get('code');
    const denied = url.searchParams.has('error') || new URLSearchParams(url.hash.slice(1)).has('error');
    const verifier = sessionStorage.getItem(verifierKey);
    sessionStorage.removeItem(verifierKey);
    if (denied || !code || !verifier) {
      setError('Social sign-in was interrupted. Choose a provider to try again.');
      return;
    }
    setBusy('callback');
    apiClient.finishSocial(code, verifier).then(() => onAuthSuccess(getCurrentSession()!))
      .catch(err => setError(err.message)).finally(() => setBusy(''));
  }, [onAuthSuccess]);

  async function social(provider: string) {
    setBusy(provider);
    setError('');
    try {
      const { url, verifier } = await apiClient.startSocial(provider);
      sessionStorage.setItem(verifierKey, verifier);
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start social sign-in.');
      setBusy('');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) ?? '');
    const username = value('username').trim();
    setError('');
    if (!username) return setError('Enter your username.');
    if (signingUp && value('password') !== value('confirmation')) return setError('The passwords do not match.');
    setBusy('password');
    try {
      if (signingUp) {
        await registerUser(username, value('email').trim(), value('password'), 'user', value('name').trim() || username);
        onAuthSuccess(getCurrentSession()!);
      } else {
        onAuthSuccess(await loginUser(username, value('password')));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to continue. Please try again.');
    } finally { setBusy(''); }
  }

  function switchMode() {
    setSigningUp(v => !v);
    setPassword(''); setConfirmation(''); setError('');
  }

  return <main className="auth-screen">
    <div className="auth-shell">
      <Preview />
      <section className="auth-main" aria-labelledby="auth-heading">
        <div className="auth-switch">{signingUp ? 'Already have an account?' : 'New to Expense Tracker?'}
          <button type="button" disabled={!!busy} onClick={switchMode}>{signingUp ? 'Sign in' : 'Create account'} <ArrowUpRight size={14} /></button>
        </div>
        <div className="auth-content">
          <h1 id="auth-heading">{signingUp ? 'Create your account' : 'Welcome back'}</h1>
          <p className="auth-subtitle">{signingUp ? 'Choose how you’d like to get started.' : 'Sign in to your expense tracker.'}</p>
          <div className="auth-providers">
            {providers.map(({ id, label }) => <button type="button" key={id} disabled={!!busy || !enabled?.includes(id)}
              aria-label={`Continue with ${id === 'azure' ? 'Microsoft or Outlook' : label}`} onClick={() => social(id)}>
              {busy === id ? <LoaderCircle size={16} className="animate-spin" /> :
                <span aria-hidden className={`auth-provider-mark mark-${id}`}>{({google: 'G', azure: '', x: '𝕏', facebook: 'f'})[id]}</span>}
              {label}
            </button>)}
          </div>
          {enabled?.length === 0 && <p className="auth-provider-note">Social sign-in is currently unavailable. You can continue with a password.</p>}
          <div className="auth-divider"><span>or use your password</span></div>
          <form key={String(signingUp)} onSubmit={submit} className="auth-form">
            <div className={signingUp ? 'auth-pair' : undefined}>
              {signingUp && <div className="auth-field"><label htmlFor="name">Name <small>(optional)</small></label><input id="name" name="name" autoComplete="name" placeholder="Your name" /></div>}
              <div className="auth-field"><label htmlFor="username">{signingUp ? 'Username' : 'Username or email'}</label>
                <input id="username" name="username" autoComplete="username" required placeholder={signingUp ? 'Choose a username' : 'Enter username or email'} /></div>
            </div>
            {signingUp && <div className="auth-field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></div>}
            <div className={signingUp ? 'auth-pair' : undefined}>
              <Password signingUp={signingUp} onValue={signingUp ? setPassword : undefined} />
              {signingUp && <Password signingUp confirm onValue={setConfirmation} />}
            </div>
            {signingUp && <div className="auth-checks">
              <span data-met={password.length >= 6}><Check size={13} />6 characters minimum</span>
              {confirmation && <span data-met={password === confirmation}><Check size={13} />{password === confirmation ? 'Passwords match' : 'Passwords must match'}</span>}
            </div>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" type="submit" disabled={!!busy}>
              {busy === 'callback' ? 'Completing sign-in…' : busy === 'password' ? 'Please wait…' : signingUp ? 'Create account' : 'Sign in'}
              <ArrowRight size={17} aria-hidden />
            </button>
          </form>
        </div>
      </section>
    </div>
  </main>;
}
