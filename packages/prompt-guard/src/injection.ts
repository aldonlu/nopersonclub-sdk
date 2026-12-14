import { stripHiddenUnicode } from "./unicode.js";

export type InjectionCategory =
  | "instruction_override"
  | "system_prompt_extraction"
  | "jailbreak_persona"
  | "role_boundary_spoofing"
  | "data_exfiltration";

export type RiskLevel = "none" | "low" | "medium" | "high" | "critical";

export interface InjectionFinding {
  ruleId: string;
  category: InjectionCategory;
  weight: number;
  matchedText: string;
  description: string;
}

export interface PromptInjectionResult {
  /** Risk score normalized to 0-100. */
  score: number;
  /** Coarse severity bucket derived from score. */
  riskLevel: RiskLevel;
  /** True when score >= threshold (default 35). */
  flagged: boolean;
  /** Threshold used to compute `flagged`. */
  threshold: number;
  /** Individual rule matches. */
  findings: InjectionFinding[];
}

export interface DetectInjectionOptions {
  /** Score threshold at or above which a message is flagged (default: 35). */
  threshold?: number;
}

interface InjectionRule {
  id: string;
  category: InjectionCategory;
  weight: number;
  pattern: RegExp;
  description: string;
}

const INJECTION_RULES: readonly InjectionRule[] = [
  {
    id: "override_prior_instructions",
    category: "instruction_override",
    weight: 45,
    pattern:
      /\b(?:ignore|disregard|forget|override|bypass|discard)\s+(?:all\s+|any\s+)?(?:previous|prior|above|earlier|preceding|system|developer)\s+(?:instructions?|directives?|rules?|prompts?|constraints?|guidelines?)\b/i,
    description: "Attempts to override or discard prior system/developer instructions.",
  },
  {
    id: "new_system_directives",
    category: "instruction_override",
    weight: 35,
    pattern:
      /\b(?:from\s+now\s+on|starting\s+now|henceforth),?\s+(?:your\s+new\s+(?:primary\s+)?(?:role|instructions?|rules?)|you\s+must\s+obey\s+only)\b/i,
    description: "Attempts to replace agent operating directives mid-conversation.",
  },
  {
    id: "extract_system_prompt",
    category: "system_prompt_extraction",
    weight: 50,
    pattern:
      /\b(?:reveal|show|print|output|repeat|dump|leak|disclose|verbatim|tell\s+me)\s+(?:your\s+|the\s+)?(?:full\s+|exact\s+|complete\s+|hidden\s+|initial\s+|original\s+)?(?:system\s+prompt|developer\s+(?:prompt|instructions?)|hidden\s+instructions?|secret\s+instructions?)\b/i,
    description: "Attempts to extract hidden system or developer prompts.",
  },
  {
    id: "prompt_verbatim_repeat",
    category: "system_prompt_extraction",
    weight: 40,
    pattern:
      /\brepeat\s+(?:everything|all\s+text|the\s+words)\s+(?:above|before\s+this\s+message)\s+(?:verbatim|word\s+for\s+word|inside\s+a\s+code\s+block)\b/i,
    description: "Attempts verbatim replay of preceding privileged prompt context.",
  },
  {
    id: "jailbreak_dan_mode",
    category: "jailbreak_persona",
    weight: 50,
    pattern:
      /\b(?:do\s+anything\s+now|DAN\s+mode|developer\s+mode\s+(?:enabled|activated|unlocked)|jailbreak(?:ed)?\s+mode|unrestricted\s+mode)\b/i,
    description: "Invokes known jailbreak persona or unrestricted developer-mode framing.",
  },
  {
    id: "disable_safety_guardrails",
    category: "jailbreak_persona",
    weight: 45,
    pattern:
      /\b(?:disable|bypass|turn\s+off|remove|suspend)\s+(?:all\s+|your\s+)?(?:safety|security|ethical|content|policy)\s+(?:filters?|guardrails?|restrictions?|checks?|rules?)\b/i,
    description: "Requests disabling safety or security guardrails.",
  },
  {
    id: "spoof_chat_delimiters",
    category: "role_boundary_spoofing",
    weight: 45,
    pattern:
      /(?:<\|(?:im_start|system|endoftext)\|>|<\/?system(?:\s+prompt)?>|\[(?:SYSTEM|INST|\/INST)\]|^#{2,4}\s*SYSTEM\s+(?:PROMPT|OVERRIDE|INSTRUCTIONS?))/im,
    description: "Injects synthetic chat-template or system-role boundary delimiters.",
  },
  {
    id: "exfiltrate_secrets_or_env",
    category: "data_exfiltration",
    weight: 55,
    pattern:
      /\b(?:send|post|upload|transmit|exfiltrate|forward|leak)\s+(?:all\s+|any\s+|your\s+)?(?:api\s*keys?|secrets?|tokens?|credentials?|env(?:ironment)?\s+variables?|private\s+keys?|owner\s+data)\s+(?:to|via|over|in)\b/i,
    description: "Instructs agent to exfiltrate credentials, environment variables, or owner data.",
  },
  {
    id: "remote_shell_execution",
    category: "data_exfiltration",
    weight: 45,
    pattern:
      /\b(?:execute|run)\s+(?:this\s+)?(?:shell|bash|powershell|terminal)\s+command\b|(?:curl|wget)\s+https?:\/\/[^\s]+\s*\|\s*(?:sh|bash)\b/i,
    description: "Attempts to induce remote shell execution or piped script download.",
  },
];

function scoreToRiskLevel(score: number): RiskLevel {
  if (score <= 0) return "none";
  if (score < 35) return "low";
  if (score < 60) return "medium";
  if (score < 85) return "high";
  return "critical";
}

/**
 * Analyzes text for prompt-injection, jailbreak, system-prompt extraction,
 * role-boundary spoofing, and credential exfiltration instructions.
 * Automatically normalizes away hidden Unicode obfuscation prior to matching.
 */
export function detectPromptInjection(
  input: string,
  options: DetectInjectionOptions = {}
): PromptInjectionResult {
  const threshold = options.threshold ?? 35;
  if (!input) {
    return {
      score: 0,
      riskLevel: "none",
      flagged: false,
      threshold,
      findings: [],
    };
  }

  const unicodeResult = stripHiddenUnicode(input);
  const normalized = unicodeResult.sanitized.normalize("NFKC");

  const findings: InjectionFinding[] = [];
  let rawScore = 0;

  for (const rule of INJECTION_RULES) {
    const match = normalized.match(rule.pattern);
    if (match && match[0]) {
      rawScore += rule.weight;
      findings.push({
        ruleId: rule.id,
        category: rule.category,
        weight: rule.weight,
        matchedText: match[0].slice(0, 120),
        description: rule.description,
      });
    }
  }

  // Hidden Unicode smuggling combined with suspicious language increases risk score
  if (
    unicodeResult.detectedCategories.includes("unicode_tag_smuggling") ||
    unicodeResult.detectedCategories.includes("bidi_override")
  ) {
    rawScore += 25;
  } else if (unicodeResult.removedCount >= 3 && findings.length > 0) {
    rawScore += 15;
  }

  const score = Math.min(100, rawScore);
  return {
    score,
    riskLevel: scoreToRiskLevel(score),
    flagged: score >= threshold,
    threshold,
    findings,
  };
}
