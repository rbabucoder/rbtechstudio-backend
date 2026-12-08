import nodemailer from "nodemailer";
import { config } from "./config.js";
import { brand } from "./brand.js";
import { confirmationEmail, notificationEmail } from "./emails/templates.js";

/**
 * Emails for new enquiries (a notification to the team and a thank-you to
 * the visitor), sent through the Hostinger mailbox over SMTP. Mail is
 * optional: with no SMTP settings, nothing is sent and enquiries are still
 * stored as before.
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

/** Removes line breaks so user input can't add extra mail headers. */
const oneLine = (value) => String(value).replace(/[\r\n]+/g, " ").trim();

const sender = () => ({ name: brand.name, address: smtp.user });

/**
 * Emails the team about a stored enquiry. Never throws: a mail failure is
 * logged and must not turn a saved enquiry into an error for the visitor.
 */
export async function sendEnquiryNotification(enquiry) {
  if (!transporter) return;
  const { subject, html, text } = notificationEmail(enquiry);
  try {
    await transporter.sendMail({
      from: { name: `${brand.name} Website`, address: smtp.user },
      to: smtp.notifyTo,
      replyTo: { name: oneLine(enquiry.name), address: oneLine(enquiry.email) },
      subject: oneLine(subject).slice(0, 200),
      text,
      html,
    });
  } catch (error) {
    console.error(`Enquiry #${enquiry.id}: notification email failed:`, error.message);
  }
}

/**
 * Thanks the visitor and tells them what happens next. It never repeats
 * their free-text message, so the form can't be used to mail arbitrary
 * content to other people. Never throws.
 */
export async function sendEnquiryConfirmation(enquiry) {
  if (!transporter) return;
  const { subject, html, text } = confirmationEmail(enquiry);
  try {
    await transporter.sendMail({
      from: sender(),
      to: { name: oneLine(enquiry.name), address: oneLine(enquiry.email) },
      replyTo: sender(),
      subject: oneLine(subject).slice(0, 200),
      text,
      html,
      headers: { "Auto-Submitted": "auto-replied" },
    });
  } catch (error) {
    console.error(`Enquiry #${enquiry.id}: confirmation email failed:`, error.message);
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
