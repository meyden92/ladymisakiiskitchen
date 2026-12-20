import type React from 'react';
import styles from './AccountPanel.module.css';

/** The narrow centred panel every account page (sign-in, registration, password) renders in. */
export function AccountPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={styles.root}>
      <h1 className={styles.title}>{title}</h1>
      {children}
    </div>
  );
}

/** A status line in an account form; `role="alert"` so screen readers announce it. */
export function FormNotice({ tone, children }: { tone: 'error' | 'success'; children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className={tone === 'error' ? styles.error : styles.success}
    >
      {children}
    </p>
  );
}
