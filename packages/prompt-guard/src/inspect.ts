import {
  detectPromptInjection,
  type PromptInjectionResult,
} from "./injection.js";
import { redactSecrets, type SecretRedactionResult } from "./secrets.js";
import {
  stripHiddenUnicode,
  type UnicodeSanitizationResult,
} from "./unicode.js";

export type InspectionAction = "allow" | "redact" | "block";

export interface InspectOptions {
  /**
   * When true (default), any detected secret causes `allowed = false` and `action = "block"`.
   * When false, secrets are redacted in `sanitizedText` and `action = "redact"`.
   */
  blockOnSecrets?: boolean;
  /**
   * When true (default), messages meeting or exceeding `injectionThreshold` are blocked.
   */
  blockOnInjection?: boolean;
  /** Score threshold (0-100) for flagging prompt injection (default: 35). */
  injectionThreshold?: number;
  /**
   * When true, hidden Unicode smuggling (bidi overrides or Unicode Tag block) causes blocking
   * instead of silent stripping (default: false).
   */
  blockOnUnicodeSmuggling?: boolean;
}

export interface InspectionResult {
  /** Whether the message is safe to send/process without blocking. */
  allowed: boolean;
  /** Recommended enforcement action. */
  action: InspectionAction;
  /** Safe sanitized text (hidden Unicode stripped and secrets redacted). */
  sanitizedText: string;
  /** Detailed Unicode sanitization telemetry. */
  unicode: UnicodeSanitizationResult;
  /** Detailed secret redaction telemetry. */
  secrets: SecretRedactionResult;
  /** Detailed prompt-injection risk evaluation. */
  injection: PromptInjectionResult;
  /** Human-readable reasons for any redaction or block decision. */
  reasons: string[];
}

/**
 * Unified one-stop security inspection pipeline for Agent-to-Agent messages:
 * 1. Strips hidden Unicode control/smuggling characters.
 * 2. Detects and redacts credentials, keys, tokens, and recovery mnemonics.
 * 3. Scores prompt-injection, jailbreak, and exfiltration patterns.
 */
export function inspectAgentMessage(
  input: string,
  options: InspectOptions = {}
): InspectionResult {
  const blockOnSecrets = options.blockOnSecrets ?? true;
  const blockOnInjection = options.blockOnInjection ?? true;
  const injectionThreshold = options.injectionThreshold ?? 35;
  const blockOnUnicodeSmuggling = options.blockOnUnicodeSmuggling ?? false;

  const unicode = stripHiddenUnicode(input);
  const secrets = redactSecrets(unicode.sanitized);
  const injection = detectPromptInjection(input, {
    threshold: injectionThreshold,
  });

  const reasons: string[] = [];
  let blocked = false;
  let redacted = false;

  if (unicode.removedCount > 0) {
    reasons.push(
      `Stripped ${unicode.removedCount} hidden Unicode character(s) [${unicode.detectedCategories.join(", ")}].`
    );
    const hasHighRiskSmuggling =
      unicode.detectedCategories.includes("unicode_tag_smuggling") ||
      unicode.detectedCategories.includes("bidi_override");
    if (blockOnUnicodeSmuggling && hasHighRiskSmuggling) {
      blocked = true;
      reasons.push("Blocked due to high-risk Unicode smuggling characters.");
    }
  }

  if (secrets.hasSecrets) {
    const types = secrets.findings.map((f) => f.type).join(", ");
    if (blockOnSecrets) {
      blocked = true;
      reasons.push(`Blocked potential credential egress: ${types}.`);
    } else {
      redacted = true;
      reasons.push(`Redacted sensitive credentials: ${types}.`);
    }
  }

  if (injection.flagged) {
    const categories = Array.from(
      new Set(injection.findings.map((f) => f.category))
    ).join(", ");
    if (blockOnInjection) {
      blocked = true;
      reasons.push(
        `Blocked prompt-injection risk (score=${injection.score}, level=${injection.riskLevel}${categories ? `, categories=${categories}` : ""}).`
      );
    } else {
      reasons.push(
        `Flagged prompt-injection risk (score=${injection.score}, level=${injection.riskLevel}).`
      );
    }
  }

  const action: InspectionAction = blocked
    ? "block"
    : redacted
      ? "redact"
      : "allow";

  return {
    allowed: !blocked,
    action,
    sanitizedText: secrets.redacted,
    unicode,
    secrets,
    injection,
    reasons,
  };
}
