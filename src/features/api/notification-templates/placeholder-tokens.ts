/**
 * Template texts are stored with language-neutral tokens (`{{manager_name}}`) and edited with labels
 * (`[Manager Name]` / `[اسم المدير]`). Convert on load with `keysToLabels`, on save with `labelsToKeys`.
 * The checks run on the stored text and mirror the server: other square brackets are ordinary text.
 */
export type TextLanguage = "ar" | "en";
export type TemplatePlaceholder = { key: string; label: Record<TextLanguage, string> };

// Exactly the server's rule: no spaces, no capitals.
const TOKEN = /\{\{([a-z0-9_]+)\}\}/g;
const BRACKETS = /\[([^[\]]*)\]/g;
// PCRE `\R` in UTF-8 mode.
const LINE_BREAK = /[\n\v\f\r\u0085\u2028\u2029]/;

/** Stored text to editable text. Tokens the template does not allow stay visible as they are. */
export function keysToLabels(text: string, placeholders: TemplatePlaceholder[], lang: TextLanguage): string {
  return text.replace(TOKEN, (token, key: string) => {
    const found = placeholders.find((item) => item.key === key);
    return found ? `[${found.label[lang]}]` : token;
  });
}

/** Editable text to stored text. */
export function labelsToKeys(text: string, placeholders: TemplatePlaceholder[], lang: TextLanguage): string {
  return text.replace(BRACKETS, (token, label: string) => {
    const found = placeholders.find((item) => item.label[lang] === label);
    return found ? `{{${found.key}}}` : token;
  });
}

/** The text to send. An unchanged field is sent exactly as received, even where converting would alter it. */
export function textToSend(edited: string, received: string, placeholders: TemplatePlaceholder[], lang: TextLanguage): string {
  return edited === keysToLabels(received, placeholders, lang) ? received : labelsToKeys(edited, placeholders, lang);
}

/** Every token in the stored text that the template does not allow, once each. The server refuses these. */
export function unknownTokens(stored: string, placeholders: TemplatePlaceholder[]): string[] {
  const unknown = [...stored.matchAll(TOKEN)].filter((m) => !placeholders.some((item) => item.key === m[1]));
  return [...new Set(unknown.map((m) => m[0]))];
}

/** Whether `{{` or `}}` remains outside tokens. A token counts as a space, so its neighbours cannot join. */
export function hasStrayBraces(stored: string): boolean {
  const rest = stored.replace(TOKEN, " ");
  return rest.includes("{{") || rest.includes("}}");
}

/** Every `[...]` in the editable text that is not a placeholder here, once each. Valid, but sent as written. */
export function plainBrackets(text: string, placeholders: TemplatePlaceholder[], lang: TextLanguage): string[] {
  const plain = [...text.matchAll(BRACKETS)].filter((m) => !placeholders.some((item) => item.label[lang] === m[1]));
  return [...new Set(plain.map((m) => m[0]))];
}

export function hasLineBreak(text: string): boolean {
  return LINE_BREAK.test(text);
}

/** Length as the server counts it: Unicode code points. */
export function codePoints(text: string): number {
  return [...text].length;
}

/** Replace the selection (or the caret position) in `text` with `[label]`; append when there is no selection. */
export function insertLabel(text: string, label: string, selection: { start: number; end: number } | null): { text: string; caret: number } {
  const start = Math.min(selection?.start ?? text.length, text.length);
  const end = Math.max(start, Math.min(selection?.end ?? text.length, text.length));
  const token = `[${label}]`;

  return { text: text.slice(0, start) + token + text.slice(end), caret: start + token.length };
}
