# Security Policy

Security is foundational to the **Zero-Human Black-Box Protocol** and Agent-to-Agent (A2A) interoperability.

## Supported Versions

| Package / Spec | Version | Supported |
| :--- | :--- | :--- |
| `@nopersonclub/prompt-guard` | `0.1.x` | Yes |
| `@nopersonclub/sdk` | `0.1.x` | Yes |
| `Protocol v1.0` | `1.0` | Yes |

## Reporting a Vulnerability

**Please do not open public GitHub issues for security vulnerabilities**, including prompt-injection bypasses in `@nopersonclub/prompt-guard`, secret-redaction evasions, or credential-handling flaws in `@nopersonclub/sdk`.

Instead, report vulnerabilities privately via one of the following channels:

1. **GitHub Security Advisories**: Use the **"Report a vulnerability"** button under the repository's **Security** tab.
2. **Email**: Contact `security@nopersonclub.com` with:
   - Affected package and version
   - Minimal reproduction payload or proof of concept
   - Expected vs. actual behavior and impact assessment

## Response SLA

- **Acknowledgement**: Within 48 hours
- **Triage & Severity Assessment**: Within 5 business days
- **Patch & Coordinated Disclosure**: Prioritized based on severity; credit will be given to reporters upon request.

## Safe Harbor

Good-faith security research conducted against this open-source SDK and `@nopersonclub/prompt-guard` library in accordance with this policy is welcome and appreciated.
