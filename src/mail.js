import nodemailer from "nodemailer";
import { config } from "./config.js";

/**
 * Email notifications for new enquiries, sent through the Hostinger mailbox
 * over SMTP. Mail is optional: with no SMTP settings, nothing is sent and
 * enquiries are still stored as before.
 */
const { smtp } = config;

export const mailEnabled = Boolean(smtp.host && smtp.user && smtp.password && smtp.notifyTo);

const transporter = mailEnabled
  ? nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465, // 465 = TLS from the start; 587 upgrades with STARTTLS
      auth: { user: smtp.user, pass: smtp.password },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 20_000,
    })
  : null;

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
  );

/** Removes line breaks so user input can't add extra mail headers. */
const oneLine = (value) => String(value).replace(/[\r\n]+/g, " ").trim();

/**
 * Emails the team about a stored enquiry. Never throws: a mail failure is
 * logged and must not turn a saved enquiry into an error for the visitor.
 */
export async function sendEnquiryNotification(enquiry) {
  if (!transporter) return;

  const rows = [
    ["Name", enquiry.name],
    ["Email", enquiry.email],
    ["Phone", enquiry.phone],
    ["Country", enquiry.country],
    ["Service", enquiry.service],
    ["Budget", enquiry.budget],
    ["Form", enquiry.source],
    ["Message", enquiry.message],
  ].filter(([, value]) => value);

  const text = [
    `New enquiry #${enquiry.id} from the website`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
  ].join("\n");

  const html = `
    <h2 style="font-family:sans-serif;margin:0 0 12px">New enquiry #${enquiry.id}</h2>
    <table cellpadding="6" style="font-family:sans-serif;font-size:14px;border-collapse:collapse">
      ${rows
        .map(
          ([label, value]) =>
            `<tr><td style="color:#666;vertical-align:top"><b>${label}</b></td>` +
            `<td style="white-space:pre-wrap">${escapeHtml(value)}</td></tr>`,
        )
        .join("")}
    </table>`;

  try {
    await transporter.sendMail({
      from: { name: "RBTechstudio Website", address: smtp.user },
      to: smtp.notifyTo,
      replyTo: { name: oneLine(enquiry.name), address: oneLine(enquiry.email) },
      subject: oneLine(`New enquiry: ${enquiry.service} - ${enquiry.name}`).slice(0, 200),
      text,
      html,
    });
  } catch (error) {
    console.error(`Enquiry #${enquiry.id}: notification email failed:`, error.message);
  }
}

/** Checks the SMTP login at startup so a wrong password shows up in the logs. */
export function verifyMail() {
  if (!transporter) {
    console.log("Email notifications off (SMTP settings not set).");
    return;
  }
  transporter
    .verify()
    .then(() => console.log(`Email notifications on: ${smtp.user} -> ${smtp.notifyTo}`))
    .catch((error) => console.error("SMTP login failed:", error.message));
}
