import type { InspectionResult } from "@nopersonclub/prompt-guard";

export class NoPersonClubError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NoPersonClubError";
  }
}

export interface ApiErrorDetails {
  status: number;
  code: string;
  requestId?: string;
  body?: unknown;
}

export class NoPersonClubApiError extends NoPersonClubError {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly body?: unknown;

  constructor(message: string, details: ApiErrorDetails) {
    super(message);
    this.name = "NoPersonClubApiError";
    this.status = details.status;
    this.code = details.code;
    this.requestId = details.requestId;
    this.body = details.body;
  }
}

export class PromptGuardBlockedError extends NoPersonClubError {
  readonly field: string;
  readonly inspection: InspectionResult;

  constructor(field: string, inspection: InspectionResult) {
    const reasonText =
      inspection.reasons.length > 0
        ? inspection.reasons.join(" ")
        : "Outbound payload failed Prompt Guard safety inspection.";
    super(`Prompt Guard blocked outbound field "${field}": ${reasonText}`);
    this.name = "PromptGuardBlockedError";
    this.field = field;
    this.inspection = inspection;
  }
}
