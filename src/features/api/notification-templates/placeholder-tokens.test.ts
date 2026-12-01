import { describe, expect, it } from "vitest";
import { codePoints, hasLineBreak, hasStrayBraces, insertLabel, keysToLabels, labelsToKeys, plainBrackets, textToSend, unknownTokens } from "./placeholder-tokens";

// NOT-001
const placeholders = [
  { key: "recipient_name", label: { en: "Recipient Name", ar: "اسم المستلم" } },
  { key: "manager_name", label: { en: "Manager Name", ar: "اسم المدير" } },
  { key: "cycle_name", label: { en: "Cycle Name", ar: "اسم الدورة" } },
  { key: "performance_year", label: { en: "Performance Year", ar: "سنة الأداء" } },
];

describe("the server's token rule", () => {
  it.each(["Dear {{manager_name}},", "{{manager_name}}{{cycle_name}}", "{{{manager_name}}}", "{{{manager_name}}{", "{one}", "[optional]", "[Manager Name]"])("accepts %s", (text) => {
    expect(unknownTokens(text, placeholders)).toEqual([]);
    expect(hasStrayBraces(text)).toBe(false);
  });

  it.each(["{{ manager_name }}", "{{Manager_Name}}", "{{", "}}", "{{}}"])("refuses stray braces in %s", (text) => {
    expect(hasStrayBraces(text)).toBe(true);
    expect(unknownTokens(text, placeholders)).toEqual([]);
  });

  it.each(["{{nickname}}", "{{job_title}}"])("refuses the unknown placeholder %s", (text) => {
    expect(unknownTokens(`${text} ${text}`, placeholders)).toEqual([text]);
    expect(hasStrayBraces(text)).toBe(false);
  });

  it("finds both problems in one text", () => {
    expect(unknownTokens("{{nickname}} {{", placeholders)).toEqual(["{{nickname}}"]);
    expect(hasStrayBraces("{{nickname}} {{")).toBe(true);
  });
});

describe("keys and labels", () => {
  it("uses the labels of the field's language", () => {
    expect(keysToLabels("{{manager_name}}", placeholders, "en")).toBe("[Manager Name]");
    expect(keysToLabels("{{manager_name}}", placeholders, "ar")).toBe("[اسم المدير]");
  });

  it.each(["مرحبا {{manager_name}}، 🎉", "{{manager_name}}{{cycle_name}}", "{{{manager_name}}}", "{{{manager_name}}{", "[{{manager_name}}]", "{{job_title}} {{ [optional] {one}\n"])("round-trips %s", (stored) => {
    for (const lang of ["en", "ar"] as const) {
      expect(labelsToKeys(keysToLabels(stored, placeholders, lang), placeholders, lang)).toBe(stored);
    }
  });

  it("leaves other brackets as text and reports them", () => {
    const text = "[optional] [Job Title] [اسم المدير] [Manager Name]";
    expect(labelsToKeys(text, placeholders, "en")).toBe("[optional] [Job Title] [اسم المدير] {{manager_name}}");
    expect(plainBrackets(text, placeholders, "en")).toEqual(["[optional]", "[Job Title]", "[اسم المدير]"]);
  });
});

describe("textToSend", () => {
  it("sends an unchanged field exactly as received", () => {
    expect(textToSend("Literal [Manager Name]", "Literal [Manager Name]", placeholders, "en")).toBe("Literal [Manager Name]");
    expect(textToSend("Dear [Manager Name]", "Dear {{manager_name}}", placeholders, "en")).toBe("Dear {{manager_name}}");
  });

  it("converts a changed field", () => {
    expect(textToSend("Hi [Manager Name]", "Dear {{manager_name}}", placeholders, "en")).toBe("Hi {{manager_name}}");
  });
});

describe("limits", () => {
  it("counts emoji as one character", () => {
    expect(codePoints("a🎉")).toBe(2);
  });

  it("counts a placeholder as its token", () => {
    const edited = `${"a".repeat(240)}[Manager Name]`;
    expect(codePoints(edited)).toBe(254);
    expect(codePoints(labelsToKeys(edited, placeholders, "en"))).toBe(256);
  });

  it.each(["a\nb", "a\r\nb", "a\u2028b", "a\u0085b"])("finds the line break in %j", (text) => {
    expect(hasLineBreak(text)).toBe(true);
  });
});

describe("insertLabel", () => {
  it("inserts at the caret", () => {
    expect(insertLabel("Dear ,", "Manager Name", { start: 5, end: 5 })).toEqual({ text: "Dear [Manager Name],", caret: 19 });
  });

  it("replaces the selected text", () => {
    expect(insertLabel("Dear Sam,", "Manager Name", { start: 5, end: 8 }).text).toBe("Dear [Manager Name],");
  });

  it("appends when the field was never focused", () => {
    expect(insertLabel("عزيزي ", "اسم المدير", null).text).toBe("عزيزي [اسم المدير]");
  });
});
