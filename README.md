# Lead Outreach Assistant

Open a prospect's website, click **Analyze this website**, review the draft, then open it in Gmail, your email app, or WhatsApp. Nothing is sent until you press Send there.

## Install (about 2 minutes)

1. Unzip the folder somewhere permanent (Chrome loads it from there every time).
2. In Chrome, go to `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `lead-outreach` folder (the one containing `manifest.json`).
4. Pin the extension, then click its icon to open the side panel.

## First-time setup

In the panel's Settings, fill in what you offer and add your keys:

- Gemini: https://aistudio.google.com/apikey
- DeepSeek (optional fallback): https://platform.deepseek.com/api_keys

Then click **Save settings**.

## How it behaves

- Reads the current page plus up to two contact/about pages on the same site.
- Tries Gemini first. If it fails for any reason, it tries DeepSeek and tells you why.
- Only prefills emails and numbers found on the website. You can type your own.
- Local numbers such as `0803…` get your country code (default 234). Change it, or type the number with `+`, for businesses in other countries.
- A listed phone number is not always on WhatsApp. Numbers from WhatsApp links are more reliable.

## Models

Gemini 2.5 Flash was retired on 1 December 2026 and its requests are now routed to `gemini-3.5-flash-lite`, so that is the default. The fallback is `deepseek-flash`. Both can be changed under Settings → Model names (for example `gemini-3.8-flash` for stronger writing, at a higher price).

## Things to know

- Chrome will say the extension can read data on all websites. It reads a page only when you click Analyze.
- The page text and your business details are sent to Google, or to DeepSeek when the fallback runs.
- API keys are stored unencrypted in your Chrome profile. Fine for your own use; do not share a copy with keys saved, and put a backend in front before publishing it to others.
- Send relevant, individual messages and respect opt-outs. Bulk unsolicited WhatsApp messages can get your number banned.

## After editing the code

Click the reload arrow on the extension's card in `chrome://extensions`.
