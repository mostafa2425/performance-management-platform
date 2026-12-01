import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordView } from "@/features/auth/forgot-password-view";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "PasswordReset" });
  return { title: t("forgotTitle") };
}

export default function ForgotPasswordPage() {
  return <ForgotPasswordView />;
}
