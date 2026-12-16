# Security Policy

## Reporting a Vulnerability
If you discover a security vulnerability in TradeForge (including licensing bypasses, authentication flaws, XSS, or data exposure), please report it privately rather than opening a public issue:

- **Email**: `dhanorkarankit04@gmail.com`

Please include a clear description of the issue, reproduction steps, and potential impact. You will receive an acknowledgement as soon as possible.

## Secret & Key Hygiene
- **Never commit `.env` files, API keys (`GEMINI_API_KEY`), or private signing keys (`TRADEFORGE_PRIVATE_KEY`)** to GitHub.
- Store all secrets exclusively in local `.env` files (ignored by `.gitignore`), GitHub Actions encrypted secrets, or your hosting provider's secret manager.
- `server/licensePublicKey.ts` is intentionally designed to hold only a **public** verification key (which can verify license signatures offline and cannot create or forge licenses). Never paste a private key into `server/licensePublicKey.ts` or any frontend file.
- Automated CI (`.github/workflows/ci.yml`) scans pushes and pull requests to block accidental commits containing PEM private key headers.
