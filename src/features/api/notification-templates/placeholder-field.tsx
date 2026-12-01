"use client";
import { useRef } from "react";
import { Button, Dropdown, Input } from "antd";
import type { TextAreaRef } from "antd/es/input/TextArea";
import { PlusOutlined } from "@ant-design/icons";
import { useTranslations } from "next-intl";
import { insertLabel, type TemplatePlaceholder, type TextLanguage } from "./placeholder-tokens";

type Props = {
  /** Language of the text, not of the interface: it decides direction and placeholder labels. */
  lang: TextLanguage;
  fieldLabel: string;
  placeholders: TemplatePlaceholder[];
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
};

/** Form.Item control: a text area with a menu that inserts an allowed placeholder at the caret. */
export function PlaceholderField({ lang, fieldLabel, placeholders, id, value = "", onChange }: Props) {
  const t = useTranslations("notificationTemplates");
  const textAreaRef = useRef<TextAreaRef>(null);
  // The last caret position; opening the menu moves focus away. Null until the field is first used.
  const selection = useRef<{ start: number; end: number } | null>(null);

  const element = () => textAreaRef.current?.resizableTextArea?.textArea ?? null;

  const rememberSelection = () => {
    const el = element();
    if (el) selection.current = { start: el.selectionStart ?? el.value.length, end: el.selectionEnd ?? el.value.length };
  };

  const insert = (key: string) => {
    const placeholder = placeholders.find((item) => item.key === key);
    if (!placeholder) return;
    const result = insertLabel(value, placeholder.label[lang], selection.current);
    selection.current = { start: result.caret, end: result.caret };
    onChange?.(result.text);
    // After the new value is rendered and the menu has closed.
    requestAnimationFrame(() => {
      const el = element();
      el?.focus();
      el?.setSelectionRange(result.caret, result.caret);
    });
  };

  const dir: "rtl" | "ltr" = lang === "ar" ? "rtl" : "ltr";

  return (
    <div>
      <Input.TextArea
        ref={textAreaRef}
        id={id}
        value={value}
        lang={lang}
        dir={dir}
        style={{ direction: dir }}
        rows={6}
        onSelect={rememberSelection}
        onBlur={rememberSelection}
        onChange={(e) => onChange?.(e.target.value)}
      />
      <Dropdown
        trigger={["click"]}
        disabled={placeholders.length === 0}
        menu={{
          items: placeholders.map(({ key, label }) => ({ key, label: <bdi lang={lang} dir={dir}>{label[lang]}</bdi> })),
          onClick: ({ key }) => insert(key),
          style: { maxHeight: 280, overflowY: "auto" },
        }}
      >
        <Button type="link" size="small" icon={<PlusOutlined />} style={{ paddingInline: 0, marginBlockStart: 4, color: placeholders.length ? "#163366" : undefined }} aria-label={t("insertPlaceholderInto", { field: fieldLabel })}>
          {placeholders.length ? t("insertPlaceholder") : t("noPlaceholders")}
        </Button>
      </Dropdown>
    </div>
  );
}
