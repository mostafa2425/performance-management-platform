"use client";

import { Alert, Button, Form, Input, Typography } from "antd";
import Link from "next/link";
import { ArrowRight, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { useAuthSession } from "@/lib/auth/session";
import { homePathForUser } from "@/lib/auth/home-path";
import { AuthScreen } from "@/features/auth/auth-screen";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@pmp-demo.test", password: "password" },
  { label: "Manager", email: "faisal.placeholder@pmp-demo.test", password: "password" },
  { label: "Employee", email: "yousef.demo@pmp-demo.test", password: "password" },
] as const;

function PasswordSetNotice() {
  const t = useTranslations("PasswordReset");
  if (useSearchParams().get("notice") !== "password-set") return null;
  return <Alert type="success" showIcon title={t("passwordSet")} style={{ marginBottom: 16 }} />;
}

export default function LoginPage() {
  const locale = useLocale();
  const router = useRouter();
  const ar = locale === "ar";
  const translate = useTranslations("Login");
  const t = useTranslations("PasswordReset");
  const { login, isReady, isAuthenticated, user, activeRole } = useAuthSession();
  const [form] = Form.useForm<{ email: string; password: string }>();
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    document.title = translate("pageTitle");
  }, [translate]);

  useEffect(() => {
    if (isReady && isAuthenticated) {
      router.replace(homePathForUser(user, locale, activeRole));
    }
  }, [isReady, isAuthenticated, user, activeRole, locale, router]);

  const onFinish = async (values: { email: string; password: string }) => {
    setLoading(true);
    setFormError(null);
    try {
      const nextUser = await login(values);
      router.replace(homePathForUser(nextUser, locale));
    } catch (error) {
      const apiError = error as ApiRequestError;
      if (apiError.status === 403) setFormError(t("accountInactive"));
      else if (apiError.status === 429) setFormError(t("loginTooManyAttempts"));
      else {
        const fieldMessage = apiError.fields?.email?.[0] || apiError.message;
        setFormError(fieldMessage || (ar ? "تعذر تسجيل الدخول" : "Unable to sign in"));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen path="login">
      <div className="login-welcome-icon">
        <LockKeyhole size={22} />
      </div>
      <span className="form-overline">{translate("text007")}</span>
      <Typography.Title level={2}>{translate("text008")}</Typography.Title>
      <Typography.Paragraph>{translate("text009")}</Typography.Paragraph>
      {!formError && (
        <Suspense fallback={null}>
          <PasswordSetNotice />
        </Suspense>
      )}
      {formError && <Alert type="error" showIcon title={formError} style={{ marginBottom: 16 }} />}
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        onFinish={onFinish}
        initialValues={{ email: DEMO_ACCOUNTS[0].email, password: DEMO_ACCOUNTS[0].password }}
      >
        <Form.Item
          label={translate("text010")}
          name="email"
          rules={[
            { required: true, message: translate("text011") },
            { type: "email", message: translate("text012") },
          ]}
        >
          <Input
            size="large"
            prefix={<Mail size={17} className="input-prefix-icon" />}
            placeholder="name@company.com"
            autoComplete="username"
          />
        </Form.Item>
        <Form.Item
          label={translate("text013")}
          name="password"
          rules={[{ required: true, message: translate("text014") }]}
        >
          <Input.Password
            size="large"
            prefix={<LockKeyhole size={17} className="input-prefix-icon" />}
            placeholder="••••••••••"
            autoComplete="current-password"
          />
        </Form.Item>
        <Button type="primary" htmlType="submit" size="large" block loading={loading} className="login-submit">
          {translate("text017")} <ArrowRight size={17} />
        </Button>
      </Form>
      <Link href={`/${locale}/forgot-password`} className="auth-link">
        {t("loginLink")}
      </Link>
      {/* <div className="demo-hint" style={{ marginTop: 18, flexDirection: "column", alignItems: "stretch", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ShieldCheck size={16} />
          <span>{translate("text020")}</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {DEMO_ACCOUNTS.map((account) => (
            <Button
              key={account.email}
              size="small"
              onClick={() => {
                setFormError(null);
                form.setFieldsValue({ email: account.email, password: account.password });
              }}
            >
              {account.label}
            </Button>
          ))}
        </div>
      </div> */}
    </AuthScreen>
  );
}
