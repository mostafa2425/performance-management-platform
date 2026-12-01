"use client";

import { Alert, Button, Form, Input, Typography } from "antd";
import { KeyRound, LockKeyhole, Mail } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ApiRequestError } from "@/lib/api/client";
import { authApi } from "@/lib/api/endpoints";
import { useAuthSession } from "@/lib/auth/session";
import { AuthScreen } from "./auth-screen";

const MIN_PASSWORD_LENGTH = 8;

type ResetValues = { password: string; password_confirmation: string };

/** The token is only read from the URL and sent once: never persist, log or cache it. */
export function ResetPasswordView() {
  const t = useTranslations("PasswordReset");
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const email = searchParams.get("email");

  return (
    <AuthScreen path="reset-password" query={searchParams.toString()}>
      <div className="login-welcome-icon">
        <KeyRound size={22} />
      </div>
      <Typography.Title level={2}>{t("resetTitle")}</Typography.Title>
      {token && email ? <ResetPasswordForm key={`${email}:${token}`} token={token} email={email} /> : <InvalidLink />}
    </AuthScreen>
  );
}

function InvalidLink() {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations("PasswordReset");

  return (
    <>
      <Alert type="error" showIcon title={t("invalidLink")} style={{ marginBlock: 20 }} />
      <Button
        type="primary"
        size="large"
        block
        className="login-submit"
        onClick={() => router.push(`/${locale}/forgot-password`)}
      >
        {t("requestNewLink")}
      </Button>
    </>
  );
}

function ResetPasswordForm({ token, email }: { token: string; email: string }) {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations("PasswordReset");
  const { clearSession } = useAuthSession();
  const [form] = Form.useForm<ResetValues>();
  const [loading, setLoading] = useState(false);
  const [linkRejected, setLinkRejected] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const onFinish = async (values: ResetValues) => {
    setLoading(true);
    setFormError(null);
    try {
      await authApi.resetPassword({ token, email, ...values });
      clearSession();
      router.replace(`/${locale}/login?notice=password-set`);
    } catch (error) {
      const { status, fields } = error as ApiRequestError;
      if (status === 422 && (fields?.token?.length || fields?.email?.length)) setLinkRejected(true);
      else if (status === 422 && fields?.password?.length) form.setFields([{ name: "password", errors: fields.password }]);
      else setFormError(t(status === 429 ? "tooManyAttempts" : "genericError"));
    } finally {
      setLoading(false);
    }
  };

  // The form stays mounted (hidden) so its instance is always connected.
  return (
    <>
      {linkRejected && <InvalidLink />}
      <div hidden={linkRejected}>
        <Typography.Paragraph>{t("resetDescription")}</Typography.Paragraph>
        {formError && <Alert type="error" showIcon title={formError} />}
        <Form form={form} layout="vertical" requiredMark={false} onFinish={onFinish}>
          <Form.Item label={t("email")} htmlFor="reset-email">
            <Input
              id="reset-email"
              size="large"
              value={email}
              readOnly
              prefix={<Mail size={17} className="input-prefix-icon" />}
              autoComplete="username"
            />
          </Form.Item>
          <Form.Item
            label={t("newPassword")}
            name="password"
            rules={[
              { required: true, message: t("passwordRequired") },
              { min: MIN_PASSWORD_LENGTH, message: t("passwordTooShort", { min: MIN_PASSWORD_LENGTH }) },
            ]}
          >
            <Input.Password
              size="large"
              prefix={<LockKeyhole size={17} className="input-prefix-icon" />}
              autoComplete="new-password"
            />
          </Form.Item>
          <Form.Item
            label={t("confirmPassword")}
            name="password_confirmation"
            dependencies={["password"]}
            rules={[
              { required: true, message: t("confirmRequired") },
              ({ getFieldValue }) => ({
                validator: (_, value) =>
                  !value || value === getFieldValue("password")
                    ? Promise.resolve()
                    : Promise.reject(new Error(t("passwordMismatch"))),
              }),
            ]}
          >
            <Input.Password
              size="large"
              prefix={<LockKeyhole size={17} className="input-prefix-icon" />}
              autoComplete="new-password"
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={loading} className="login-submit">
            {t("setPassword")}
          </Button>
        </Form>
        <Link href={`/${locale}/login`} className="auth-link">
          {t("backToLogin")}
        </Link>
      </div>
    </>
  );
}
