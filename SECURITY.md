# Security Policy

## Supported Versions

Security patches are provided for the latest minor release line of `wxpay-nodejs-sdk`:

| Version | Supported |
| ------- | --------- |
| 0.2.x   | Yes       |
| < 0.2.0 | No        |

## Reporting a Vulnerability

Because `wxpay-nodejs-sdk` handles payment signing, webhook verification, and sensitive-field cryptography, please **do not** disclose security vulnerabilities in public GitHub issues.

Instead, report vulnerabilities privately through GitHub Security Advisories:

- https://github.com/broxiang/wxpay-nodejs-sdk/security/advisories/new

Please include:

- A description of the vulnerability and affected files or services
- Steps to reproduce or a minimal proof-of-concept
- Potential impact and any suggested remediation

You can expect an initial acknowledgement within **72 hours**, followed by coordinated triage and disclosure once a fix is verified.

## Security Best Practices for Users

- **Never commit credentials**: Keep `apiclient_key.pem`, `apiV3Key`, `mchid`, and certificates outside source control (use environment variables or a secret manager).
- **Keep response verification enabled**: Leave `enableResponseVerification` at its default (`true`) in production.
- **Prefer WeChat Pay Public Key mode**: Configure `wxpayPublicKeyId` and `wxpayPublicKey` (or hybrid mode during platform-certificate migration) for simpler, safer signature verification.
- **Pass the exact raw body for callbacks**: Always verify webhook signatures against the unmodified UTF-8 raw HTTP body (e.g., `express.raw({ type: 'application/json' })`), and enforce idempotency on `out_trade_no` / `out_refund_no`.
- **Encrypt sensitive fields**: Use `encryptSensitiveFields` / `oaepEncrypt` with the WeChat Pay public key whenever APIs require encrypted personal fields (such as real names or bank account numbers).
