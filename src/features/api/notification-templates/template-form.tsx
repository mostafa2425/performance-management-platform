"use client";
import { Alert, App, Button, Form, Input } from "antd";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ApiRequestError } from "@/lib/api/client";
import { adminApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/api/query-hooks";
import { PlaceholderField } from "./placeholder-field";
import {
  codePoints, hasLineBreak, hasStrayBraces, keysToLabels, plainBrackets, textToSend, unknownTokens,
  type TemplatePlaceholder, type TextLanguage,
} from "./placeholder-tokens";

type TextField = "subject" | "body";
type Texts = Record<TextField, Record<TextLanguage, string>>;
export type NotificationTemplate = Texts & {
  code: string;
  name: Record<TextLanguage, string>;
  recipient: string;
  trigger?: string;
  placeholders: TemplatePlaceholder[];
};

const FIELDS: { field: TextField; lang: TextLanguage; max: number; label: Record<TextLanguage, string> }[] = [
  { field: "subject", lang: "ar", max: 255, label: { ar: "عنوان الرسالة (عربي)", en: "Arabic subject" } },
  { field: "subject", lang: "en", max: 255, label: { ar: "عنوان الرسالة (إنجليزي)", en: "English subject" } },
  { field: "body", lang: "ar", max: 5000, label: { ar: "محتوى الرسالة (عربي)", en: "Arabic body" } },
  { field: "body", lang: "en", max: 5000, label: { ar: "محتوى الرسالة (إنجليزي)", en: "English body" } },
];

/** Edits one template. Mount it with `key={template.code}`, so each template starts from its own texts. */
export function TemplateForm({ template }: { template: NotificationTemplate }) {
  const ar = useLocale() === "ar";
  const t = useTranslations("notificationTemplates");
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<Texts>();
  const placeholders = Array.isArray(template.placeholders) ? template.placeholders : [];
  const list = (items: string[]) => items.join(ar ? "، " : ", ");

  const convert = (convertText: (field: TextField, lang: TextLanguage) => string): Texts => ({
    subject: { ar: convertText("subject", "ar"), en: convertText("subject", "en") },
    body: { ar: convertText("body", "ar"), en: convertText("body", "en") },
  });
  const toSend = (field: TextField, lang: TextLanguage, value: string) => textToSend(value, template[field][lang], placeholders, lang);

  const save = useMutation({
    mutationFn: (values: Texts) => adminApi.updateNotificationTemplate(template.code, convert((field, lang) => toSend(field, lang, values[field][lang]))),
    onSuccess: async () => {
      message.success(ar ? "تم حفظ القالب بنجاح" : "Template saved successfully");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
        queryClient.invalidateQueries({ queryKey: ["admin", "notification-template", template.code] }),
      ]);
    },
    onError: (error) => {
      const fields = error instanceof ApiRequestError ? error.fields : undefined;
      const shown = FIELDS.filter(({ field, lang }) => fields?.[`${field}.${lang}`]?.length);
      form.setFields(shown.map(({ field, lang }) => ({ name: [field, lang], errors: fields?.[`${field}.${lang}`] })));
      if (shown.length) form.scrollToField([shown[0].field, shown[0].lang], { block: "center" });
      else message.error(error.message);
    },
  });

  const rules = (field: TextField, lang: TextLanguage, max: number) => [
    { required: true, whitespace: true, message: t("required") },
    {
      // The server checks the stored text, with tokens in place of labels.
      validator: async (_: unknown, value: string = "") => {
        const stored = toSend(field, lang, value);
        const unknown = unknownTokens(stored, placeholders);
        const errors = [
          unknown.length > 0 && t("unknownPlaceholders", { tokens: list(unknown) }),
          hasStrayBraces(stored) && t("strayBraces"),
          field === "subject" && hasLineBreak(stored.trim()) && t("subjectOneLine"),
          codePoints(stored) > max && t("textTooLong", { max }),
        ].filter(Boolean);
        if (errors.length) throw new Error(errors.join(" "));
      },
    },
    {
      warningOnly: true,
      validator: async (_: unknown, value: string = "") => {
        const plain = plainBrackets(value, placeholders, lang);
        if (plain.length) throw new Error(t("plainBrackets", { texts: list(plain) }));
      },
    },
  ];

  return (
    <Form
      form={form}
      layout="vertical"
      scrollToFirstError
      initialValues={convert((field, lang) => keysToLabels(template[field][lang], placeholders, lang))}
      onFinish={(values) => save.mutate(values)}
    >
      <Alert type="info" showIcon title={t("hint")} style={{ marginBlockEnd: 16 }} />
      {FIELDS.map(({ field, lang, max, label }) => {
        const fieldLabel = label[ar ? "ar" : "en"];
        return (
          <Form.Item key={`${field}.${lang}`} label={fieldLabel} name={[field, lang]} rules={rules(field, lang, max)}>
            {field === "body" ? (
              <PlaceholderField lang={lang} fieldLabel={fieldLabel} placeholders={placeholders} />
            ) : (
              // The style too: Ant Design's RTL class overrides the attribute on inputs.
              <Input lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} style={{ direction: lang === "ar" ? "rtl" : "ltr" }} />
            )}
          </Form.Item>
        );
      })}
      <Button type="primary" htmlType="submit" loading={save.isPending}>{ar ? "حفظ التغييرات" : "Save changes"}</Button>
    </Form>
  );
}
