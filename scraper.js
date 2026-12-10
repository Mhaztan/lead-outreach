// Injected into the current tab with chrome.scripting.executeScript.
// It must stay self-contained: it cannot use anything defined outside this function.
async function scrapePage() {
  const emails = new Set();
  const whatsapp = new Set();
  const phones = new Set();

  const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const JUNK_EMAIL = /\.(png|jpe?g|gif|webp|svg)$|example\.|sentry|wixpress|yourdomain|domain\.com|@email\.com$/i;
  const PHONE_RE = /(?:\+\d{1,3}[\s.-]?|\b0)(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}\b/g;

  const addEmail = (value) => {
    const email = String(value || "").trim().replace(/\.$/, "").toLowerCase();
    if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) && !JUNK_EMAIL.test(email)) emails.add(email);
  };
  const addPhone = (set, value) => {
    const raw = String(value || "").trim();
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 15) set.add(raw);
  };
  const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

  function collectContacts(doc, text) {
    for (const a of doc.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href").trim();
      if (/^mailto:/i.test(href)) {
        decode(href.slice(7).split("?")[0]).split(",").forEach(addEmail);
      } else if (/^tel:/i.test(href)) {
        addPhone(phones, decode(href.slice(4)));
      } else if (/wa\.me\/|whatsapp\.com\/send|^whatsapp:/i.test(href)) {
        const m = decode(href).match(/(?:wa\.me\/|[?&]phone=)\+?([\d\s-]{8,20})/i);
        // Numbers in WhatsApp links are already international, so mark them with "+".
        if (m) addPhone(whatsapp, "+" + m[1].replace(/\D/g, ""));
      }
    }
    // Cloudflare "email protection" hides addresses as hex.
    for (const el of doc.querySelectorAll("[data-cfemail]")) {
      const hex = el.getAttribute("data-cfemail");
      const key = parseInt(hex.slice(0, 2), 16);
      let out = "";
      for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.substr(i, 2), 16) ^ key);
      addEmail(out);
    }
    (text.match(EMAIL_RE) || []).forEach(addEmail);
    (text.match(PHONE_RE) || []).forEach((p) => addPhone(phones, p));
  }

  const clean = (s) => String(s || "").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  const meta = (selector) => document.querySelector(selector)?.content?.trim() || "";

  const pageText = clean(document.body?.innerText);
  collectContacts(document, pageText);

  // Look at up to 2 same-site contact/about pages for more details.
  const links = [...document.querySelectorAll("a[href]")]
    .filter((a) => /contact|about|reach[-\s]?us|get[-\s]?in[-\s]?touch/i.test(a.getAttribute("href") + " " + a.textContent))
    .map((a) => { try { return new URL(a.href, location.href); } catch { return null; } })
    .filter((u) => u && u.origin === location.origin && u.pathname !== location.pathname);
  links.sort((a, b) => /contact/i.test(b.pathname) - /contact/i.test(a.pathname));
  const targets = [...new Set(links.map((u) => u.origin + u.pathname))].slice(0, 2);

  let extraText = "";
  const checked = [];
  await Promise.all(targets.map(async (url) => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!res.ok || !/html/i.test(res.headers.get("content-type") || "")) return;
      const doc = new DOMParser().parseFromString(await res.text(), "text/html");
      doc.querySelectorAll("script,style,noscript,svg,template").forEach((n) => n.remove());
      doc.querySelectorAll("p,div,li,h1,h2,h3,h4,br,tr,a,span").forEach((n) => n.append(" "));
      const text = clean(doc.body?.textContent);
      collectContacts(doc, text);
      checked.push(url);
      extraText += `\n--- ${new URL(url).pathname} ---\n${text.slice(0, 1200)}`;
    } catch { /* A contact page that fails to load is not fatal. */ }
  }));

  // Add inside scrapePage() and include `signals` in the returned object:
  const signals = {
    headings: [...document.querySelectorAll("h1, h2, h3")]
      .map((el) => el.innerText.trim())
      .filter(Boolean)
      .slice(0, 20),
    ctas: [...document.querySelectorAll("a, button")]
      .map((el) => el.innerText.trim())
      .filter((t) => t.length > 1 && t.length < 40)
      .slice(0, 15),
    pricingSnippets: [...document.querySelectorAll("*")]
      .filter((el) => el.children.length === 0 && /[$₦€£]\s?\d+|\/mo|\/month|pricing|free trial|enterprise/i.test(el.innerText))
      .map((el) => el.innerText.trim())
      .slice(0, 15)
  };

  return {
    url: location.href,
    host: location.hostname.replace(/^www\./, ""),
    title: document.title,
    description: meta('meta[name="description"]') || meta('meta[property="og:description"]'),
    text: pageText.slice(0, 3500),
    extraText: extraText.slice(0, 2400),
    checked,
    emails: [...emails].slice(0, 8),
    whatsapp: [...whatsapp].slice(0, 5),
    phones: [...phones].slice(0, 8),
    signals
  };
}
