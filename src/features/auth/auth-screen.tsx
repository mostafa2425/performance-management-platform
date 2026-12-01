"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

type Props = {
  /** Route segment after the locale, used by the language switch. */
  path: string;
  /** Query string (without "?") the language switch must keep. */
  query?: string;
  children: React.ReactNode;
};

/** Shared frame for the public account pages: brand panel, language switch and legal footer. */
export function AuthScreen({ path, query, children }: Props) {
  const ar = useLocale() === "ar";
  const translate = useTranslations("Login");
  const suffix = query ? `?${query}` : "";

  return (
    <main className="login-screen" dir={ar ? "rtl" : "ltr"}>
      <section className="login-brand-panel">
        <div className="login-brand">
          <div className="login-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" width="27" height="27" fill="none">
              <path d="M7 29V19h6v10M17 29V12h6v17M27 29V6h6v23" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="m7 14 8-5 7 1 10-6" stroke="#b9fff0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="m27 4 5-1-1 5" stroke="#b9fff0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div className="login-brand-copy">
            <strong>Performance</strong>
            <small>Management Platform</small>
            <small className="login-brand-byline">BY MASTER WORKS</small>
          </div>
        </div>
        <div className="login-brand-content">
          <div className="login-eyebrow">{translate("text001")}</div>
          <h1>{translate("text002")}</h1>
          <p>{translate("text003")}</p>
        </div>
        <div className="login-brand-footer">
          <span>{ar ? "© 2026 ماستر وركس. جميع الحقوق محفوظة." : "© 2026 Master Works. All rights reserved."}</span>
          <span>{translate("text006")}</span>
        </div>
      </section>
      <section className="login-form-panel">
        <div className="login-locale">
          <Link href={`/en/${path}${suffix}`} prefetch={false} className={!ar ? "selected" : ""}>
            EN
          </Link>
          <Link href={`/ar/${path}${suffix}`} prefetch={false} className={ar ? "selected" : ""}>
            عربي
          </Link>
        </div>
        <div className="login-form-wrap">{children}</div>
        <div className="login-legal">
          <span>{translate("text021")}</span>
          <span>
            {translate("text022")} · {translate("text023")}
          </span>
        </div>
      </section>
    </main>
  );
}
