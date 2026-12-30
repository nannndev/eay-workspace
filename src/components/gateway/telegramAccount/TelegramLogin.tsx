import React, { useState } from 'react';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import {
  cancelTelegramLogin,
  startTelegramLogin,
  submitTelegramCode,
  submitTelegramPassword,
  TelegramAccountStatus,
} from '../../../lib/gateway';
import { CARD, INPUT, PRIMARY, SECONDARY, TEXT } from './styles';

interface TelegramLoginProps {
  status: TelegramAccountStatus;
  busy: boolean;
  /** Runs one change and shows the status it returns; false when it failed. */
  apply: (change: () => Promise<TelegramAccountStatus>, done?: string) => Promise<boolean>;
}

/** Phone number, then the code, then the two-step password if the account has one. */
export const TelegramLogin: React.FC<TelegramLoginProps> = ({ status, busy, apply }) => {
  const { config } = useGateway();
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const [phone, setPhone] = useState('');
  const [secret, setSecret] = useState('');
  const step = status.login_step;

  if (step) {
    const isCode = step === 'code';
    return (
      <form
        key={step}
        className={`${CARD} grid gap-3`}
        onSubmit={(e) => {
          e.preventDefault();
          const submit = isCode ? submitTelegramCode : submitTelegramPassword;
          void apply(() => submit(config, secret)).then((ok) => ok && setSecret(''));
        }}
      >
        <p className={TEXT}>
          {isCode
            ? 'Telegram sent a code to the Telegram app on your other devices, or by SMS.'
            : `This account has a two-step password.${status.password_hint ? ` Your hint: ${status.password_hint}` : ''}`}
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            autoFocus
            type={isCode ? 'text' : 'password'}
            inputMode={isCode ? 'numeric' : undefined}
            autoComplete={isCode ? 'one-time-code' : 'off'}
            aria-label={isCode ? 'Code from Telegram' : 'Two-step password'}
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            className={`${INPUT} flex-1`}
          />
          <button type="submit" disabled={busy || !secret} className={PRIMARY}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSecret('');
              void apply(() => cancelTelegramLogin(config));
            }}
            className={SECONDARY}
          >
            Start over
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className={`${CARD} grid gap-3`}
      onSubmit={(e) => {
        e.preventDefault();
        void apply(() => startTelegramLogin(config, { api_id: Number(apiId), api_hash: apiHash.trim(), phone }));
      }}
    >
      <ol className={`${TEXT} pl-4 list-decimal`}>
        <li>
          Sign in at{' '}
          <a href="https://my.telegram.org/apps" target="_blank" rel="noreferrer" className="text-[var(--accent)]">
            my.telegram.org
          </a>{' '}
          and create an app. Any name works.
        </li>
        <li>Copy its API ID and API hash here, and enter your phone number.</li>
      </ol>
      <div className="grid gap-2 sm:grid-cols-3">
        <input
          aria-label="API ID"
          placeholder="API ID"
          inputMode="numeric"
          autoComplete="off"
          value={apiId}
          onChange={(e) => setApiId(e.target.value.replace(/\D/g, ''))}
          className={INPUT}
        />
        <input
          type="password"
          aria-label="API hash"
          placeholder="API hash"
          autoComplete="off"
          value={apiHash}
          onChange={(e) => setApiHash(e.target.value)}
          className={INPUT}
        />
        <input
          type="tel"
          aria-label="Phone number"
          placeholder="+62 812 3456 789"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={INPUT}
        />
      </div>
      <p className="text-[11px] text-[var(--text-muted)] m-0">
        The sign-in is stored encrypted on this computer and gives full access to your Telegram account, so do this only on a
        computer you trust. You can end it here, or in Telegram under Settings → Devices.
      </p>
      <button type="submit" disabled={busy || !apiId || !apiHash.trim() || !phone.trim()} className={`${PRIMARY} justify-self-start`}>
        {busy ? 'Sending code…' : 'Send code'}
      </button>
    </form>
  );
};
