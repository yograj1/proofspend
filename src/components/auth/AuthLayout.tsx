import React from 'react';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  title,
  subtitle,
  children,
  footer,
}) => {
  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface grid grid-cols-1 lg:grid-cols-12">
      {/* Editorial Brand & Trust Column (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-5 bg-light-primary text-light-on-primary p-section xl:p-12 flex-col justify-between border-r border-light-primary-container">
        <div className="flex flex-col gap-section">
          {/* Brand Header */}
          <div className="flex items-center gap-gutter-md">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-on-primary/15 border border-light-on-primary/25 text-light-on-primary">
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                receipt_long
              </span>
            </span>
            <div className="flex flex-col">
              <span className="font-headline text-headline-md tracking-tight text-light-on-primary">
                ProofSpend
              </span>
              <span className="font-label text-label-sm uppercase tracking-wider text-light-on-primary-container">
                Receipt Intelligence &amp; Audit
              </span>
            </div>
          </div>

          {/* Core Value Statement */}
          <div className="flex flex-col gap-gutter-md max-w-[40ch]">
            <h2 className="font-headline text-[28px] leading-[34px] tracking-tight text-light-on-primary">
              Turn scattered receipts into verified, reconciled expense reports.
            </h2>
            <p className="text-body-md text-light-on-primary/80 leading-relaxed">
              Every uploaded receipt, historical currency conversion, and export log is isolated to
              your verified account so your team&apos;s financial records stay private and
              audit-ready.
            </p>
          </div>

          {/* Three Verification Pillars */}
          <ul className="flex flex-col gap-gutter-lg pt-gutter-md border-t border-light-on-primary/15">
            <li className="flex items-start gap-gutter-md">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-on-primary/10 text-light-on-primary-container shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  document_scanner
                </span>
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md text-light-on-primary">
                  Two-pass AI extraction with confidence scores
                </span>
                <span className="text-body-sm text-light-on-primary/75">
                  Line items, tax, and currency symbols are verified against source text instead of
                  guessed.
                </span>
              </div>
            </li>

            <li className="flex items-start gap-gutter-md">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-on-primary/10 text-light-on-primary-container shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  currency_exchange
                </span>
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md text-light-on-primary">
                  Historical ECB exchange rates &amp; decimal math
                </span>
                <span className="text-body-sm text-light-on-primary/75">
                  Deterministic duplicate checks, policy alerts, and date-matched FX conversions.
                </span>
              </div>
            </li>

            <li className="flex items-start gap-gutter-md">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-on-primary/10 text-light-on-primary-container shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  verified_user
                </span>
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md text-light-on-primary">
                  Strict account-level data isolation
                </span>
                <span className="text-body-sm text-light-on-primary/75">
                  Protected by Firebase Authentication, email verification, and user-scoped database
                  rules.
                </span>
              </div>
            </li>
          </ul>
        </div>

        {/* Footer Security Strip */}
        <div className="pt-gutter-lg border-t border-light-on-primary/15 flex items-center justify-between text-label-sm text-light-on-primary-container">
          <span>Encrypted transit · Verified sessions</span>
          <span className="font-mono">v1.0</span>
        </div>
      </aside>

      {/* Main Form Column */}
      <main className="lg:col-span-7 xl:col-span-7 flex flex-col items-center justify-center px-gutter-lg py-section sm:px-section">
        <div className="w-full max-w-[440px] flex flex-col gap-gutter-lg">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center justify-center gap-gutter-sm mb-gutter-xs">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-primary text-light-on-primary">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                receipt_long
              </span>
            </span>
            <span className="font-headline text-headline-md text-light-on-surface tracking-tight">
              ProofSpend
            </span>
          </div>

          {/* Auth Card */}
          <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl sm:p-section flex flex-col gap-gutter-lg">
            <header className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-lg text-light-on-surface">{title}</h1>
              <p className="text-body-md text-light-on-surface-variant">{subtitle}</p>
            </header>

            {children}
          </section>

          {footer && (
            <div className="text-center text-body-md text-light-on-surface-variant">{footer}</div>
          )}
        </div>
      </main>
    </div>
  );
};

export const GoogleLogoIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0">
    <path
      fill="#4285F4"
      d="M17.64 9.2045c0-.6381-.0573-1.2518-.1636-1.8409H9v3.4814h4.8436c-.2086 1.125-.8427 2.0782-1.7959 2.7164v2.2581h2.9087c1.7018-1.5668 2.6836-3.874 2.6836-6.615z"
    />
    <path
      fill="#34A853"
      d="M9 18c2.43 0 4.4673-.806 5.9564-2.1805l-2.9087-2.2581c-.8059.54-1.8368.859-3.0477.859-2.344 0-4.3282-1.5831-5.036-3.7104H.9574v2.3318C2.4382 15.9832 5.4818 18 9 18z"
    />
    <path
      fill="#FBBC05"
      d="M3.964 10.71c-.18-.54-.2822-1.1168-.2822-1.71s.1023-1.17.2823-1.71V4.9582H.9573A8.9965 8.9965 0 000 9c0 1.4523.3477 2.8268.9573 4.0418L3.964 10.71z"
    />
    <path
      fill="#EA4335"
      d="M9 3.5795c1.3214 0 2.5077.4541 3.4405 1.346l2.5813-2.5814C13.4632.8918 11.426 0 9 0 5.4818 0 2.4382 2.0168.9573 4.9582L3.964 7.29C4.6718 5.1627 6.656 3.5795 9 3.5795z"
    />
  </svg>
);
