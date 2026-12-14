export type HiddenUnicodeCategory =
  | "zero_width"
  | "bidi_override"
  | "unicode_tag_smuggling"
  | "invisible_format"
  | "control_char";

export interface UnicodeSanitizationResult {
  /** Cleaned text with hidden/unsafe Unicode characters removed. */
  sanitized: string;
  /** Total number of Unicode code points removed. */
  removedCount: number;
  /** Distinct categories of hidden characters detected. */
  detectedCategories: HiddenUnicodeCategory[];
}

interface UnicodeCategoryPattern {
  category: HiddenUnicodeCategory;
  regex: RegExp;
}

const UNICODE_PATTERNS: readonly UnicodeCategoryPattern[] = [
  {
    // Zero-width space, non-joiner, joiner, LRM, RLM, BOM
    category: "zero_width",
    regex: /[\u200B-\u200F\uFEFF]/gu,
  },
  {
    // Bidirectional embedding, override, and isolate controls (Trojan Source / spoofing)
    category: "bidi_override",
    regex: /[\u061C\u202A-\u202E\u2066-\u2069]/gu,
  },
  {
    // Unicode Tag block (U+E0000 - U+E007F), commonly abused for invisible prompt smuggling
    category: "unicode_tag_smuggling",
    regex: /[\u{E0000}-\u{E007F}]/gu,
  },
  {
    // Soft hyphen, word joiner, invisible math operators, Hangul/Mongolian fillers
    category: "invisible_format",
    regex: /[\u00AD\u034F\u180E\u2060-\u2064\u3164\uFFA0]/gu,
  },
  {
    // C0/C1 control characters excluding standard whitespace (\t, \n, \r)
    category: "control_char",
    regex: /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/gu,
  },
];

/**
 * Strips zero-width characters, bidirectional overrides, invisible Unicode Tag
 * payloads, and unsafe control characters while preserving standard whitespace.
 */
export function stripHiddenUnicode(input: string): UnicodeSanitizationResult {
  if (!input) {
    return { sanitized: "", removedCount: 0, detectedCategories: [] };
  }

  let current = input;
  let removedCount = 0;
  const detectedCategories: HiddenUnicodeCategory[] = [];

  for (const { category, regex } of UNICODE_PATTERNS) {
    const matches = current.match(regex);
    if (matches && matches.length > 0) {
      removedCount += matches.length;
      detectedCategories.push(category);
      current = current.replace(regex, "");
    }
  }

  return {
    sanitized: current,
    removedCount,
    detectedCategories,
  };
}
