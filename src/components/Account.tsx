import { useState } from 'react';
import type { Sync } from '../store';
import { signIn, signOut, signUp } from '../cloud';
import { SYNC_LABEL } from '../sync';

export function Account({ sync }: { sync: Sync }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  if (sync.session) {
    return (
      <section className="card settings">
        <h3 className="section-title">☁️ Sync</h3>
        <p className="small">
          Signed in as <b>{sync.session.user.email}</b>. {SYNC_LABEL[sync.status]}
        </p>
        {sync.error && sync.status === 'error' && <p className="small err">{sync.error}</p>}
        <div className="row">
          <button className="btn ghost" onClick={() => signOut()}>
            Sign out
          </button>
        </div>
      </section>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const { data, error } = mode === 'in' ? await signIn(email, password) : await signUp(email, password);
    setBusy(false);
    if (error) setMsg(error.message);
    else if (mode === 'up' && !data.session) setMsg('Check your email to confirm your account, then sign in here.');
  };

  return (
    <section className="card settings">
      <h3 className="section-title">☁️ Sync between devices</h3>
      <p className="muted small">Sign in with the same account on your laptop and phone to share your quests and progress.</p>
      <form className="settings" onSubmit={submit}>
        <input id="acct-email" type="email" autoComplete="email" placeholder="Email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <input
          type="password"
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          placeholder="Password (6+ characters)"
          minLength={6}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div className="row between">
          <button type="button" className="link" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
            {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? '…' : mode === 'in' ? 'Sign in' : 'Create account'}
          </button>
        </div>
      </form>
      {msg && <p className="small">{msg}</p>}
    </section>
  );
}
