import { brand, telHref, whatsappHref } from "../brand.js";

/*
 * HTML emails built with tables and inline styles: that is what Gmail,
 * Outlook and phone mail apps render reliably. Every value that comes from
 * the visitor goes through escapeHtml().
 */
const c = brand.colors;
const FONT = "'Poppins','Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
  );

const SOURCE_LABELS = { hero: "Hero form", contact: "Contact form", popup: "Popup form" };

const firstName = (name) => String(name).trim().split(/\s+/)[0];

/** Digits only, with India's code added to 10-digit numbers, for wa.me links. */
const whatsappNumber = (phone) => {
  const digits = String(phone).replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
};

const istTime = (date = new Date()) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date) + " IST";

/* ---------- building blocks ---------- */

/** Inline-block links, so they wrap onto a new line on narrow phone screens. */
const button = (href, label, bg, color = "#FFFFFF") =>
  `<a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;margin:8px 8px 0 0;background:${bg};color:${color};font-family:${FONT};font-size:14px;font-weight:600;line-height:20px;text-decoration:none;padding:12px 22px;border-radius:10px;white-space:nowrap">${label}</a>`;

const buttons = (...items) => `<div style="margin-top:-8px">${items.join("")}</div>`;

const pill = (text, bg, color) =>
  `<span style="display:inline-block;background:${bg};color:${color};font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:5px 12px;border-radius:999px">${text}</span>`;

const wordmark = `
  <a href="${brand.url}" target="_blank" style="text-decoration:none;font-family:${FONT};font-size:24px;font-weight:700;letter-spacing:-0.5px">
    <span style="color:${c.yellow}">RB</span><span style="color:#FFFFFF">Techstudio</span>
  </a>`;

/** Page shell: dark header with the wordmark, white card, light footer. */
const layout = ({ preheader, body, footer }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(brand.name)}</title>
</head>
<body style="margin:0;padding:0;background:${c.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${c.page}">
  <tr><td align="center" style="padding:28px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
      <tr><td style="background:${c.ink};border-radius:16px 16px 0 0;padding:22px 32px">${wordmark}</td></tr>
      <tr><td style="height:4px;background:${c.primary};font-size:0;line-height:0">&nbsp;</td></tr>
      <tr><td style="background:#FFFFFF;border-radius:0 0 16px 16px;padding:32px;font-family:${FONT};color:${c.ink}">
        ${body}
      </td></tr>
      <tr><td style="padding:22px 16px;font-family:${FONT};font-size:12px;line-height:19px;color:${c.muted};text-align:center">
        ${footer}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

/* ---------- email to the visitor ---------- */

export function confirmationEmail(enquiry) {
  const first = firstName(enquiry.name);
  const service = escapeHtml(enquiry.service);
  const waText = `Hi ${brand.name}, I just sent an enquiry for ${enquiry.service}. My name is ${first}.`;

  const step = (n, title, text) => `
    <tr>
      <td width="40" valign="top" style="padding:0 0 16px">
        <div style="width:30px;height:30px;line-height:30px;border-radius:999px;background:${c.primary};color:#FFFFFF;font-family:${FONT};font-size:14px;font-weight:700;text-align:center">${n}</div>
      </td>
      <td valign="top" style="padding:3px 0 16px;font-family:${FONT}">
        <div style="font-size:15px;font-weight:600;color:${c.ink}">${title}</div>
        <div style="font-size:14px;line-height:21px;color:${c.muted};padding-top:2px">${text}</div>
      </td>
    </tr>`;

  const stat = (value, label) => `
    <td align="center" width="33%" style="padding:16px 6px;font-family:${FONT}">
      <div style="font-size:24px;font-weight:700;color:${c.primary}">${value}</div>
      <div style="font-size:12px;line-height:16px;color:${c.muted};padding-top:2px">${label}</div>
    </td>`;

  const body = `
    ${pill("&#10003;&nbsp; Enquiry received", "#FFF6CC", "#7A5D00")}
    <h1 style="margin:18px 0 12px;font-family:${FONT};font-size:26px;line-height:34px;font-weight:700;color:${c.ink}">
      Thanks, ${escapeHtml(first)}! Your project is in good hands.
    </h1>
    <p style="margin:0 0 24px;font-size:15px;line-height:24px;color:#3D3D45">
      We've received your enquiry for <strong style="color:${c.ink}">${service}</strong>.
      A real person from our team will read it and get back to you
      <strong style="color:${c.ink}">within 24 hours</strong>, usually much sooner.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${c.page};border-radius:12px">
      <tr><td style="padding:22px 22px 6px">
        <div style="font-family:${FONT};font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${c.primary};padding-bottom:16px">What happens next</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          ${step(1, "We study your requirement", "We look at what you need and how we can help you get results from it.")}
          ${step(2, "We get in touch", "A quick call or email to understand your goals, timeline and budget.")}
          ${step(3, "You get a clear plan and quote", "A simple plan with timelines and a fixed price. No obligation, no hidden costs.")}
        </table>
      </td></tr>
    </table>

    <h2 style="margin:28px 0 6px;font-family:${FONT};font-size:18px;font-weight:700;color:${c.ink}">Want to talk sooner?</h2>
    <p style="margin:0 0 8px;font-size:14px;line-height:22px;color:${c.muted}">Message or call us directly. We're happy to answer questions right away.</p>
    ${buttons(
      button(whatsappHref(waText), "Chat on WhatsApp", c.whatsapp),
      button(telHref, `Call ${escapeHtml(brand.phone)}`, c.primary),
    )}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;border-top:1px solid ${c.line};border-bottom:1px solid ${c.line}">
      <tr>
        ${stat("12+", "Websites &amp; landing pages delivered")}
        ${stat("8+", "Brands served")}
        ${stat("24h", "Reply to every enquiry")}
      </tr>
    </table>

    <p style="margin:26px 0 0;font-size:15px;line-height:24px;color:#3D3D45">
      Talk soon,<br>
      <strong style="color:${c.ink}">Team ${brand.name}</strong><br>
      <span style="font-size:13px;color:${c.muted}">Websites, online stores and web apps that bring in enquiries.</span>
    </p>`;

  const footer = `
    <a href="${brand.url}" style="color:${c.primary};text-decoration:none;font-weight:600">rbtechstudio.com</a>
    &nbsp;&middot;&nbsp;
    <a href="mailto:${brand.email}" style="color:${c.muted};text-decoration:none">${brand.email}</a>
    &nbsp;&middot;&nbsp;
    <a href="${telHref}" style="color:${c.muted};text-decoration:none">${escapeHtml(brand.phone)}</a>
    <br><br>
    You're receiving this one-time email because this address was used to send an enquiry on rbtechstudio.com.
    If that wasn't you, you can safely ignore it.`;

  const text = [
    `Hi ${first},`,
    "",
    `Thanks for reaching out! We've received your enquiry for ${enquiry.service}.`,
    "A real person from our team will get back to you within 24 hours, usually much sooner.",
    "",
    "What happens next:",
    "1. We study your requirement.",
    "2. We get in touch by call or email to understand your goals.",
    "3. You get a clear plan with timelines and a fixed quote. No obligation.",
    "",
    "Want to talk sooner?",
    `WhatsApp: https://wa.me/${brand.whatsapp}`,
    `Call: ${brand.phone}`,
    "",
    "Talk soon,",
    `Team ${brand.name}`,
    brand.url,
  ].join("\n");

  return {
    subject: `Thanks ${first}, we've received your enquiry`,
    html: layout({
      preheader: "We'll reply within 24 hours with a clear plan and quote.",
      body,
      footer,
    }),
    text,
  };
}

/* ---------- email to the team ---------- */

export function notificationEmail(enquiry) {
  const name = escapeHtml(enquiry.name);
  const source = SOURCE_LABELS[enquiry.source] || enquiry.source;
  const replySubject = `Re: Your enquiry for ${enquiry.service} - ${brand.name}`;
  const leadWhatsapp = enquiry.phone
    ? `https://wa.me/${whatsappNumber(enquiry.phone)}?text=${encodeURIComponent(
        `Hi ${firstName(enquiry.name)}, this is ${brand.name}. Thanks for your enquiry about ${enquiry.service}.`,
      )}`
    : null;

  const rows = [
    ["Email", enquiry.email && `<a href="mailto:${escapeHtml(enquiry.email)}" style="color:${c.primary};text-decoration:none">${escapeHtml(enquiry.email)}</a>`],
    ["Phone", enquiry.phone && `<a href="tel:${escapeHtml(enquiry.phone.replace(/[^\d+]/g, ""))}" style="color:${c.primary};text-decoration:none">${escapeHtml(enquiry.phone)}</a>`],
    ["Service", enquiry.service && escapeHtml(enquiry.service)],
    ["Budget", enquiry.budget && escapeHtml(enquiry.budget)],
    ["Country", enquiry.country && escapeHtml(enquiry.country)],
    ["Form", escapeHtml(source)],
    ["Received", istTime()],
  ].filter(([, value]) => value);

  const actions = [
    button(`mailto:${enquiry.email}?subject=${encodeURIComponent(replySubject)}`, "Reply by email", c.primary),
    leadWhatsapp && button(leadWhatsapp, "WhatsApp", c.whatsapp),
    enquiry.phone && button(`tel:${enquiry.phone.replace(/[^\d+]/g, "")}`, "Call", c.ink),
  ].filter(Boolean);

  const body = `
    ${pill(`New enquiry #${enquiry.id}`, c.primary, "#FFFFFF")}
    <h1 style="margin:16px 0 4px;font-family:${FONT};font-size:26px;line-height:34px;font-weight:700;color:${c.ink}">${name}</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:22px;color:${c.muted}">
      wants <strong style="color:${c.ink}">${escapeHtml(enquiry.service)}</strong>${enquiry.budget ? ` &middot; ${escapeHtml(enquiry.budget)}` : ""}
    </p>
    ${buttons(...actions)}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px;border:1px solid ${c.line};border-radius:12px;border-collapse:separate">
      ${rows
        .map(
          ([label, value], i) => `
        <tr>
          <td width="110" valign="top" style="padding:12px 16px;font-family:${FONT};font-size:13px;font-weight:600;color:${c.muted};${i ? `border-top:1px solid ${c.line};` : ""}">${label}</td>
          <td valign="top" style="padding:12px 16px;font-family:${FONT};font-size:14px;color:${c.ink};${i ? `border-top:1px solid ${c.line};` : ""}">${value}</td>
        </tr>`,
        )
        .join("")}
    </table>

    ${
      enquiry.message
        ? `
    <div style="margin-top:22px;font-family:${FONT};font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${c.primary}">Message</div>
    <div style="margin-top:8px;background:${c.page};border-left:4px solid ${c.yellow};border-radius:8px;padding:16px 18px;font-family:${FONT};font-size:14px;line-height:22px;color:${c.ink};white-space:pre-wrap">${escapeHtml(enquiry.message)}</div>`
        : ""
    }

    <p style="margin:26px 0 0;font-size:13px;line-height:20px;color:${c.muted}">
      Tip: reply within an hour. Fast replies win far more projects.
      &nbsp;<a href="${brand.url}/admin" style="color:${c.primary};font-weight:600;text-decoration:none">Open enquiries dashboard &rarr;</a>
    </p>`;

  const text = [
    `New enquiry #${enquiry.id} from the website`,
    "",
    `Name: ${enquiry.name}`,
    `Email: ${enquiry.email}`,
    enquiry.phone && `Phone: ${enquiry.phone}`,
    `Service: ${enquiry.service}`,
    enquiry.budget && `Budget: ${enquiry.budget}`,
    enquiry.country && `Country: ${enquiry.country}`,
    `Form: ${source}`,
    `Received: ${istTime()}`,
    enquiry.message && `\nMessage:\n${enquiry.message}`,
    "",
    `Dashboard: ${brand.url}/admin`,
  ]
    .filter(Boolean)
    .join("\n");

  const preheader = [enquiry.service, enquiry.phone || enquiry.email, source].filter(Boolean).join(" · ");

  return {
    subject: `New enquiry: ${enquiry.service} - ${enquiry.name}`,
    html: layout({
      preheader,
      body,
      footer: `Sent by the enquiry form on <a href="${brand.url}" style="color:${c.primary};text-decoration:none">rbtechstudio.com</a>. Reply to this email to answer ${name} directly.`,
    }),
    text,
  };
}
