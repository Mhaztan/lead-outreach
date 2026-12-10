const $ = (id) => document.getElementById(id);
const form = $("settings");
const DEFAULTS = { ...DEFAULT_MODELS, mailApp: "gmail", countryCode: "234" };
let channel = "email";
let mode = "outreach";
let lastIntel = null;

const getSettings = async () => ({ ...DEFAULTS, ...(await chrome.storage.local.get("settings")).settings });

function setStatus(message, isError = false) {
  $("status").textContent = message;
  $("status").className = isError ? "error" : "";
}

async function loadSettings() {
  const settings = await getSettings();
  for (const field of form.elements) {
    if (field.name) field.value = settings[field.name] ?? "";
  }
  const { userConsent } = await chrome.storage.local.get("userConsent");
  if ($("consent-check")) $("consent-check").checked = Boolean(userConsent);
  form.hidden = Boolean(settings.offer && (settings.geminiKey || settings.deepseekKey));
}

if ($("consent-check")) {
  $("consent-check").addEventListener("change", (e) => {
    chrome.storage.local.set({ userConsent: e.target.checked });
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const settings = {};
  for (const [name, value] of new FormData(form)) settings[name] = value.trim();
  await chrome.storage.local.set({ settings: { ...DEFAULTS, ...settings } });
  form.hidden = true;
  setStatus("Settings saved.");
  if (!$("result").hidden) updateSendState();
});

$("settings-toggle").addEventListener("click", () => { form.hidden = !form.hidden; });

async function analyze() {
  if ($("consent-check") && !$("consent-check").checked) {
    setStatus("Please tick the consent box above before analyzing a website.", true);
    return;
  }

  const settings = await getSettings();
  const analysisMode = mode;
  const hasKey = Boolean(settings.geminiKey || settings.deepseekKey);
  if (!hasKey || (analysisMode === "outreach" && !settings.offer)) {
    form.hidden = false;
    setStatus(
      !hasKey
        ? "First add at least one API key in Settings."
        : "First fill in what you offer for Lead Outreach.",
      true
    );
    return;
  }

  $("analyze").disabled = true;
  $("result").hidden = true;
  $("intel-result").hidden = true;
  document.querySelectorAll("[data-mode]").forEach((button) => { button.disabled = true; });
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!/^https?:/.test(tab?.url || "")) throw new Error("Open a company website in this tab, then try again.");

    setStatus("Reading the website…");
    let page;
    try {
      [{ result: page }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scrapePage });
    } catch (e) {
      throw new Error(`Click the extension icon on the toolbar first to grant page access, then retry. (${e.message})`);
    }
    if (!page?.text && !page?.description) throw new Error("No readable text found. Wait for the page to load and try again.");

    if (analysisMode === "intel") {
      setStatus("Analyzing the competitor…");
      const { draft, provider, failures } = await generateCompetitorIntel(settings, page);
      showIntel(page, draft);
      setStatus(failures.length ? `Competitor intel ready with ${provider}. ${failures.join(". ")}.` : `Competitor intel ready with ${provider}.`);
    } else {
      setStatus("Writing the draft…");
      const { draft, provider, failures } = await generateDraft(settings, page);
      showResult(page, draft, settings);
      setStatus(failures.length ? `Drafted with ${provider}. ${failures.join(". ")}.` : `Drafted with ${provider}.`);
    }
  } catch (e) {
    setStatus(e.message || String(e), true);
  } finally {
    $("analyze").disabled = false;
    document.querySelectorAll("[data-mode]").forEach((button) => { button.disabled = false; });
  }
}

function setMode(next) {
  mode = next;
  document.querySelectorAll("[data-mode]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  });
  $("analyze").textContent = mode === "intel" ? "Analyze competitor website" : "Analyze this website";
  $("result").hidden = true;
  $("intel-result").hidden = true;
}

function fillList(id, values) {
  $(id).replaceChildren(...values.map((value) => Object.assign(document.createElement("option"), { value })));
}

function showResult(page, draft, settings) {
  const numbers = [...new Set([...page.whatsapp, ...page.phones])];
  // Only prefill contacts that really appear on the website, never ones the AI made up.
  const email = page.emails.includes(String(draft.email_to).toLowerCase())
    ? String(draft.email_to).toLowerCase() : page.emails[0] || "";
  const number = numbers.includes(draft.whatsapp_to) ? draft.whatsapp_to : numbers[0] || "";

  $("source").textContent = `Draft for ${page.host}` +
    (page.checked.length ? ` (also checked ${page.checked.map((u) => new URL(u).pathname).join(", ")})` : "");
  $("business").textContent = draft.business_name || page.title;
  $("summary").textContent = draft.summary || "";
  $("fit").textContent = draft.fit ? `Fit: ${draft.fit}` : "";
  $("reason").textContent = draft.channel_reason ? `Suggested: ${draft.channel === "whatsapp" ? "WhatsApp" : "Email"}. ${draft.channel_reason}` : "";

  $("email-to").value = email;
  $("subject").value = draft.subject || "";
  $("email-body").value = draft.email_body;
  $("whatsapp-to").value = number;
  $("whatsapp-body").value = draft.whatsapp_body;
  fillList("email-list", page.emails);
  fillList("phone-list", numbers);

  const found = [];
  found.push(page.emails.length ? `Emails: ${page.emails.join(", ")}` : "No email found.");
  if (page.whatsapp.length) found.push(`WhatsApp links: ${page.whatsapp.join(", ")}`);
  if (page.phones.length) found.push(`Phone numbers (may not be on WhatsApp): ${page.phones.join(", ")}`);
  if (!numbers.length) found.push("No phone number found.");
  $("found").textContent = found.join(" · ");

  let suggested = draft.channel === "whatsapp" ? "whatsapp" : "email";
  if (suggested === "email" && !email && number) suggested = "whatsapp";
  if (suggested === "whatsapp" && !number && email) suggested = "email";
  $("result").hidden = false;
  setChannel(suggested);
}

function setChannel(next) {
  channel = next;
  document.querySelectorAll("[data-channel]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.channel === channel));
  $("email-fields").hidden = channel !== "email";
  $("whatsapp-fields").hidden = channel !== "whatsapp";
  updateSendState();
}

async function updateSendState() {
  const settings = await getSettings();
  const number = toWhatsAppNumber($("whatsapp-to").value, settings.countryCode);
  $("number-preview").textContent = number ? `Will open chat with +${number}` : "Enter a number to open WhatsApp.";
  $("open").textContent = channel === "email"
    ? (settings.mailApp === "gmail" ? "Open in Gmail" : "Open in email app")
    : "Open in WhatsApp";
  $("open").disabled = channel === "email" ? !isEmail($("email-to").value) : !number;
}

$("open").addEventListener("click", async () => {
  const settings = await getSettings();
  if (channel === "whatsapp") {
    const number = toWhatsAppNumber($("whatsapp-to").value, settings.countryCode);
    await chrome.tabs.create({ url: whatsappLink(number, $("whatsapp-body").value) });
    return;
  }
  const args = [$("email-to").value, $("subject").value, $("email-body").value];
  if (settings.mailApp === "gmail") {
    await chrome.tabs.create({ url: gmailLink(...args) });
  } else {
    Object.assign(document.createElement("a"), { href: mailtoLink(...args) }).click();
  }
});

$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText($(channel === "email" ? "email-body" : "whatsapp-body").value);
  setStatus("Message copied.");
});

$("analyze").addEventListener("click", analyze);
document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});
document.querySelectorAll("[data-channel]").forEach((b) => b.addEventListener("click", () => setChannel(b.dataset.channel)));
$("email-to").addEventListener("input", updateSendState);
$("whatsapp-to").addEventListener("input", updateSendState);


function showIntel(page, intel) {
  lastIntel = { host: page.host, ...intel };
  $("intel-company").textContent = intel.company_name || page.title;
  $("intel-source").textContent = `Competitor snapshot for ${page.host}`;

  const sections = [
    ["Value Proposition", intel.value_proposition],
    ["Target Audience", intel.target_audience],
    ["Pricing Model", intel.pricing_model],
    ["Key Differentiators", (intel.key_differentiators || []).map((x) => `• ${x}`).join("\n")],
    ["Gaps & Weaknesses", (intel.gaps_and_weaknesses || []).map((x) => `• ${x}`).join("\n")],
    ["Counter-Positioning Angle", intel.counter_angle]
  ];

  $("intel-cards").replaceChildren(
    ...sections.map(([title, body]) => {
      const card = document.createElement("div");
      card.style.cssText = "padding:8px; background:#f8f9fa; border-radius:6px; white-space:pre-line; font-size:13px;";
      const strong = document.createElement("strong");
      strong.textContent = title + "\n";
      card.append(strong, document.createTextNode(body || "—"));
      return card;
    })
  );

  $("intel-result").hidden = false;
}

$("copy-intel").addEventListener("click", async () => {
  if (!lastIntel) return;
  const md = [
    `## ${lastIntel.company_name} (${lastIntel.host})`,
    `**Value Proposition:** ${lastIntel.value_proposition}`,
    `**Target Audience:** ${lastIntel.target_audience}`,
    `**Pricing:** ${lastIntel.pricing_model}`,
    `**Differentiators:**\n${(lastIntel.key_differentiators || []).map((x) => `- ${x}`).join("\n")}`,
    `**Gaps/Weaknesses:**\n${(lastIntel.gaps_and_weaknesses || []).map((x) => `- ${x}`).join("\n")}`,
    `**Counter Angle:** ${lastIntel.counter_angle}`
  ].join("\n\n");
  await navigator.clipboard.writeText(md);
  setStatus("Competitor intel copied as Markdown.");
});

$("export-intel-csv").addEventListener("click", () => {
  if (!lastIntel) return;
  const headers = ["Domain", "Company", "Value Proposition", "Target Audience", "Pricing", "Differentiators", "Gaps", "Counter Angle"];
  const row = [
    lastIntel.host,
    lastIntel.company_name,
    lastIntel.value_proposition,
    lastIntel.target_audience,
    lastIntel.pricing_model,
    (lastIntel.key_differentiators || []).join("; "),
    (lastIntel.gaps_and_weaknesses || []).join("; "),
    lastIntel.counter_angle
  ].map((v) => `"${String(v || "").replace(/"/g, '""')}"`);

  const blob = new Blob([[headers.join(","), row.join(",")].join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: `${lastIntel.host}-intel.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

loadSettings();