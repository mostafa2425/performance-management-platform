"use client";

import { Alert, Button, Form, Input, Typography } from "antd";
import { KeyRound, Mail } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { authApi } from "@/lib/api/endpoints";
import { AuthScreen } from "./auth-screen";

const RESEND_COOLDOWN_SECONDS = 60;

export function ForgotPasswordView() {
  const locale = useLocale();
  const t = useTranslations("PasswordReset");
  const [form] = Form.useForm<{ email: string }>();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Count against a deadline: browsers throttle timers in background tabs.
  useEffect(() => {
    if (cooldownEndsAt === null) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((cooldownEndsAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setCooldownEndsAt(null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownEndsAt]);

  const onFinish = async ({ email }: { email: string }) => {
    if (loading || secondsLeft > 0) return;
    setLoading(true);
    setFormError(null);
    setSent(false);
    try {
      await authApi.forgotPassword({ email });
      setSent(true);
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      setCooldownEndsAt(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    } catch (error) {
      const { status, fields } = error as ApiRequestError;
      if (status === 422 && fields?.email?.length) form.setFields([{ name: "email", errors: fields.email }]);
      else setFormError(t(status === 429 ? "tooManyAttempts" : "genericError"));
    } finally {
      setLoading(false);
    }
  };

  const submitLabel = secondsLeft > 0 ? t("resendIn", { seconds: secondsLeft }) : t(sent ? "resend" : "sendLink");

  return (
    <AuthScreen path="forgot-password">
      <div className="login-welcome-icon">
        <KeyRound size={22} />
      </div>
      <Typography.Title level={2}>{t("forgotTitle")}</Typography.Title>
      <Typography.Paragraph>{t("forgotDescription")}</Typography.Paragraph>
      {sent && <Alert type="success" showIcon title={t("linkSent")} />}
      {formError && <Alert type="error" showIcon title={formError} />}
      <Form form={form} layout="vertical" requiredMark={false} onFinish={onFinish} initialValues={{ email: "" }}>
        <Form.Item
          label={t("email")}
          name="email"
          rules={[
            { required: true, message: t("emailRequired") },
            { type: "email", message: t("emailInvalid") },
          ]}
        >
          <Input
            size="large"
            prefix={<Mail size={17} className="input-prefix-icon" />}
            placeholder="name@company.com"
            autoComplete="username"
          />
        </Form.Item>
        <Button
          type="primary"
          htmlType="submit"
          size="large"
          block
          loading={loading}
          disabled={secondsLeft > 0}
          className="login-submit"
        >
          {submitLabel}
        </Button>
      </Form>
      <Link href={`/${locale}/login`} className="auth-link">
        {t("backToLogin")}
      </Link>
    </AuthScreen>
  );
}
