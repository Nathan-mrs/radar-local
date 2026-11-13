import { useState } from 'react';
import ErrorBox from './ErrorBox.jsx';

/** Tela de login (só aparece quando APP_PASSWORD está definido no .env). */
export default function Login({ onLogin }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onLogin(password);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form className="modal" onSubmit={submit}>
        <div className="brand">
          <img src="/favicon.svg" alt="" /> Radar Local
        </div>
        <p className="muted small">Este Radar Local está protegido por senha.</p>
        <label className="field">
          <span>Senha</span>
          <input type="password" autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <ErrorBox error={error} />
        <button className="primary" disabled={busy || !password}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
