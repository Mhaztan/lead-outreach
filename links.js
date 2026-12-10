// Contact clean-up and prefilled links.

// Turns "0803 123 4567" or "+234 (0) 803 123 4567" into "2348031234567" for wa.me.
function toWhatsAppNumber(input, countryCode = "234") {
  const raw = String(input || "").trim();
  const cc = String(countryCode).replace(/\D/g, "");
  const international = raw.startsWith("+") || raw.startsWith("00");
  let digits = raw.replace(/\(\s*0\s*\)/g, "").replace(/\D/g, "");
  if (raw.startsWith("00")) digits = digits.slice(2);
  if (!international && digits.startsWith("0")) digits = cc + digits.slice(1);
  else if (!international && cc === "234" && /^[789]\d{9}$/.test(digits)) digits = cc + digits;
  // "+234 0803..." is a common mistake on Nigerian sites.
  if (digits.startsWith("2340")) digits = "234" + digits.slice(4);
  return digits.length >= 8 && digits.length <= 15 ? digits : "";
}

function isEmail(value) {
  return /^[^\s@,;?&#]+@[^\s@,;?&#]+\.[a-z]{2,}$/i.test(String(value || "").trim());
}

const encodeAddress = (to) => encodeURIComponent(to.trim()).replace(/%40/g, "@");

function gmailLink(to, subject, body) {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeAddress(to)}` +
    `&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function mailtoLink(to, subject, body) {
  return `mailto:${encodeAddress(to)}?subject=${encodeURIComponent(subject)}` +
    `&body=${encodeURIComponent(body.replace(/\r?\n/g, "\r\n"))}`;
}

function whatsappLink(number, text) {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
