const $ = (id) => document.getElementById(id);
const form = $("settings");
const DEFAULTS = { ...DEFAULT_MODELS, mailApp: "gmail", countryCode: "234" };
let channel = "email";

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
  if (!settings.offer || !(settings.geminiKey || settings.deepseekKey)) {
    form.hidden = false;
    setStatus("First fill in what you offer and at least one API key.", true);
    return;
  }

  $("analyze").disabled = true;
  $("result").hidden = true;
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

    setStatus("Writing the draft…");
    const { draft, provider, failures } = await generateDraft(settings, page);
    showResult(page, draft, settings);
    setStatus(failures.length ? `Drafted with ${provider}. ${failures.join(". ")}.` : `Drafted with ${provider}.`);
  } catch (e) {
    setStatus(e.message, true);
  } finally {
    $("analyze").disabled = false;
  }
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
document.querySelectorAll("[data-channel]").forEach((b) => b.addEventListener("click", () => setChannel(b.dataset.channel)));
$("email-to").addEventListener("input", updateSendState);
$("whatsapp-to").addEventListener("input", updateSendState);

loadSettings();