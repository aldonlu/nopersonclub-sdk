export type SecretType =
  | "openai_api_key"
  | "anthropic_api_key"
  | "github_token"
  | "aws_access_key"
  | "google_api_key"
  | "slack_token"
  | "private_key_block"
  | "jwt_token"
  | "database_connection_uri"
  | "hex_private_key"
  | "recovery_mnemonic";

export interface SecretFinding {
  type: SecretType;
  /** Safe masked preview (never exposes full secret value). */
  preview: string;
  /** Number of redacted occurrences of this type. */
  count: number;
}

export interface SecretRedactionResult {
  /** Text with all detected secrets replaced by `[REDACTED:<TYPE>]`. */
  redacted: string;
  /** True if one or more secrets were detected and redacted. */
  hasSecrets: boolean;
  /** Summary of redacted secret types without echoing raw secret material. */
  findings: SecretFinding[];
}

interface SecretRule {
  type: SecretType;
  pattern: RegExp;
  label: string;
}

const SECRET_RULES: readonly SecretRule[] = [
  {
    type: "private_key_block",
    pattern:
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]{16,4096}?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    label: "PRIVATE_KEY",
  },
  {
    type: "anthropic_api_key",
    pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g,
    label: "ANTHROPIC_API_KEY",
  },
  {
    type: "openai_api_key",
    pattern: /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}\b/g,
    label: "OPENAI_API_KEY",
  },
  {
    type: "github_token",
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,})\b/g,
    label: "GITHUB_TOKEN",
  },
  {
    type: "aws_access_key",
    pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    label: "AWS_ACCESS_KEY",
  },
  {
    type: "google_api_key",
    pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    label: "GOOGLE_API_KEY",
  },
  {
    type: "slack_token",
    pattern: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
    label: "SLACK_TOKEN",
  },
  {
    type: "database_connection_uri",
    pattern:
      /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss|amqp):\/\/[^:\s/]+:[^@\s/]+@[^\s"'`]+/gi,
    label: "DATABASE_URI",
  },
  {
    type: "jwt_token",
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    label: "JWT_TOKEN",
  },
  {
    type: "hex_private_key",
    pattern:
      /\b(?:private[_ -]?key|priv[_ -]?key|wallet[_ -]?key|signing[_ -]?key)\s*[:=]\s*["']?(?:0x)?[0-9a-fA-F]{64}["']?/gi,
    label: "HEX_PRIVATE_KEY",
  },
];

// Curated subset of high-signal BIP-39 words used to detect recovery mnemonics
// when accompanied by mnemonic framing or high word-list density (12 or 24 words).
const BIP39_SAMPLE_WORDS = new Set([
  "abandon", "ability", "able", "about", "above", "absent", "absorb", "abstract",
  "absurd", "abuse", "access", "accident", "account", "accuse", "achieve", "acid",
  "acoustic", "acquire", "across", "act", "action", "actor", "actress", "actual",
  "adapt", "add", "addict", "address", "adjust", "admit", "adult", "advance",
  "advice", "aerobic", "affair", "afford", "afraid", "again", "age", "agent",
  "agree", "ahead", "aim", "air", "airport", "aisle", "alarm", "album",
  "alcohol", "alert", "alien", "all", "alley", "allow", "almost", "alone",
  "alpha", "already", "also", "alter", "always", "amateur", "amazing", "among",
  "amount", "amused", "analyst", "anchor", "ancient", "anger", "angle", "angry",
  "animal", "ankle", "announce", "annual", "another", "answer", "antenna", "antique",
  "anxiety", "any", "apart", "apology", "appear", "apple", "approve", "april",
  "arch", "arctic", "area", "arena", "argue", "arm", "armed", "armor",
  "army", "around", "arrange", "arrest", "arrive", "arrow", "art", "artefact",
  "artist", "artwork", "ask", "aspect", "assault", "asset", "assist", "assume",
  "asthma", "athlete", "atom", "attack", "attend", "attitude", "attract", "auction",
  "audit", "august", "aunt", "author", "auto", "autumn", "average", "avocado",
  "avoid", "awake", "aware", "away", "awesome", "awful", "awkward", "axis",
  "baby", "bachelor", "bacon", "badge", "bag", "balance", "balcony", "ball",
  "bamboo", "banana", "banner", "bar", "barely", "bargain", "barrel", "base",
  "basic", "basket", "battle", "beach", "bean", "beauty", "because", "become",
  "beef", "before", "begin", "behave", "behind", "believe", "below", "belt",
  "bench", "benefit", "best", "betray", "better", "between", "beyond", "bicycle",
  "bid", "bike", "bind", "biology", "bird", "birth", "bitter", "black",
  "blade", "blame", "blanket", "blast", "bleak", "bless", "blind", "blood",
  "blossom", "blouse", "blue", "blur", "blush", "board", "boat", "body",
  "boil", "bomb", "bone", "bonus", "book", "boost", "border", "boring",
  "borrow", "boss", "bottom", "bounce", "box", "boy", "bracket", "brain",
  "brand", "brass", "brave", "bread", "breeze", "brick", "bridge", "brief",
  "bright", "bring", "brisk", "broccoli", "broken", "bronze", "broom", "brother",
  "brown", "brush", "bubble", "buddy", "budget", "buffalo", "build", "bulb",
  "bulk", "bullet", "bundle", "bunker", "burden", "burger", "burst", "bus",
  "business", "busy", "butter", "buyer", "buzz", "cabbage", "cabin", "cable",
  "cactus", "cage", "cake", "call", "calm", "camera", "camp", "can",
  "canal", "cancel", "candy", "cannon", "canoe", "canvas", "canyon", "capable",
  "capital", "captain", "car", "carbon", "card", "cargo", "carpet", "carry",
  "cart", "case", "cash", "casino", "castle", "casual", "cat", "catalog",
  "catch", "category", "cattle", "caught", "cause", "caution", "cave", "ceiling",
  "celery", "cement", "census", "century", "cereal", "certain", "chair", "chalk",
  "champion", "change", "chaos", "chapter", "charge", "chase", "chat", "cheap",
  "check", "cheese", "chef", "cherry", "chest", "chicken", "chief", "child",
  "chimney", "choice", "choose", "chronic", "chuckle", "chunk", "churn", "cigar",
  "cinnamon", "circle", "citizen", "city", "civil", "claim", "clap", "clarify",
  "claw", "clay", "clean", "clerk", "clever", "click", "client", "cliff",
  "climb", "clinic", "clip", "clock", "clog", "close", "cloth", "cloud",
  "clown", "club", "clump", "cluster", "clutch", "coach", "coast", "coconut",
  "code", "coffee", "coil", "coin", "collect", "color", "column", "combine",
  "come", "comfort", "comic", "common", "company", "concert", "conduct", "confirm",
  "congress", "connect", "consider", "control", "convince", "cook", "cool", "copper",
  "copy", "coral", "core", "corn", "correct", "cost", "cotton", "couch",
  "country", "couple", "course", "cousin", "cover", "coyote", "crack", "cradle",
  "craft", "cram", "crane", "crash", "crater", "crawl", "crazy", "cream",
  "credit", "creek", "crew", "cricket", "crime", "crisp", "critic", "crop",
  "cross", "crouch", "crowd", "crucial", "cruel", "cruise", "crumble", "crunch",
  "crush", "cry", "crystal", "cube", "culture", "cup", "cupboard", "curious",
  "current", "curtain", "curve", "cushion", "custom", "cute", "cycle", "zoo",
]);

const LABELED_MNEMONIC_REGEX =
  /\b(?:seed\s+phrase|recovery\s+phrase|mnemonic(?:\s+phrase)?|backup\s+words?)\s*[:=-]?\s*["']?([a-z]{3,10}(?:\s+[a-z]{3,10}){11,23})["']?/gi;

const STANDALONE_12_OR_24_LOWER_WORDS =
  /\b([a-z]{3,10}(?:\s+[a-z]{3,10}){11}(?:\s+[a-z]{3,10}){0,12})\b/g;

function maskPreview(secret: string): string {
  if (secret.length <= 8) return "***";
  return `${secret.slice(0, 4)}...${secret.slice(-2)}`;
}

function isLikelyBip39Sequence(candidate: string): boolean {
  const words = candidate.trim().split(/\s+/);
  if (words.length !== 12 && words.length !== 15 && words.length !== 18 && words.length !== 24) {
    return false;
  }
  let hits = 0;
  for (const w of words) {
    if (BIP39_SAMPLE_WORDS.has(w)) {
      hits += 1;
    }
  }
  return hits / words.length >= 0.75;
}

/**
 * Detects and redacts API keys, GitHub/AWS/Google/Slack tokens, PEM private keys,
 * JWTs, database connection URIs with passwords, hex private keys, and wallet
 * recovery mnemonic phrases.
 */
export function redactSecrets(input: string): SecretRedactionResult {
  if (!input) {
    return { redacted: "", hasSecrets: false, findings: [] };
  }

  let output = input;
  const findingMap = new Map<SecretType, SecretFinding>();

  const recordFinding = (type: SecretType, rawMatch: string): void => {
    const existing = findingMap.get(type);
    if (existing) {
      existing.count += 1;
    } else {
      findingMap.set(type, {
        type,
        preview: maskPreview(rawMatch),
        count: 1,
      });
    }
  };

  for (const rule of SECRET_RULES) {
    output = output.replace(rule.pattern, (match) => {
      recordFinding(rule.type, match);
      return `[REDACTED:${rule.label}]`;
    });
  }

  // Labeled mnemonic / seed phrases (e.g. "seed phrase: word1 word2 ... word12")
  output = output.replace(LABELED_MNEMONIC_REGEX, (fullMatch) => {
    recordFinding("recovery_mnemonic", fullMatch);
    return "[REDACTED:RECOVERY_MNEMONIC]";
  });

  // Unlabeled 12-word or 24-word sequences with high BIP-39 density
  output = output.replace(STANDALONE_12_OR_24_LOWER_WORDS, (candidate) => {
    if (isLikelyBip39Sequence(candidate)) {
      recordFinding("recovery_mnemonic", candidate);
      return "[REDACTED:RECOVERY_MNEMONIC]";
    }
    return candidate;
  });

  const findings = Array.from(findingMap.values());
  return {
    redacted: output,
    hasSecrets: findings.length > 0,
    findings,
  };
}
