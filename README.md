# Lead Outreach Assistant

A Chrome side-panel extension that reads a prospect's public website, extracts verified contact details, drafts tailored Email and WhatsApp outreach using Gemini (with automatic DeepSeek fallback), and opens the message prefilled for review before sending.

## Features
- **Zero Hallucinated Contacts:** Only prefills email addresses and phone numbers actually found on the prospect's site or contact pages.
- **Competitor Intel:** Analyzes a company's value proposition, audience, publicly listed pricing, differentiators, and positioning gaps, with Markdown and CSV export.
- **Smart Phone Formatting:** Automatically normalizes local phone formats (e.g., Nigerian `0803...` to `234803...`) for WhatsApp links.
- **Dual-Provider Resilience:** Uses Google Gemini (`gemini-3.5-flash-lite`) by default and falls back automatically to DeepSeek (`deepseek-flash`) on errors or quota limits.
- **Human-in-the-Loop:** Never auto-sends messages—opens prefilled drafts in Gmail, your default mail client, or WhatsApp Web so you stay in control.
- **Privacy-First:** Runs locally with `activeTab` permissions; API keys stay in `chrome.storage.local`.

## Installation (Developer Mode)
1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome (version 116+).
3. Enable **Developer mode** in the top right.
4. Click **Load unpacked** and select the project folder.
5. Pin **Lead Outreach Assistant** from the toolbar puzzle menu, click it, and enter your business offer and Gemini/DeepSeek API key.

## Privacy & Responsible Use
- Page content is read only when you click **Analyze this website** and is sent directly from your browser to your configured AI provider. See [PRIVACY.md](PRIVACY.md) for details.
- Users are responsible for complying with local data protection and anti-spam laws (such as NDPA, GDPR, and CAN-SPAM) and platform terms of service.

## License & Commercial Use
- **Open Source:** Licensed under **GNU AGPL-3.0** (see `LICENSE`). Any modified or hosted derivative must also be open-sourced under AGPL-3.0.
- **Agency / White-Label Licensing:** Need a custom-branded version for your agency or client team without AGPL source-disclosure requirements, or want a managed API plan without handling raw keys? Contact **[YOUR EMAIL]** for commercial licensing.