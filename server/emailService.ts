import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const hotelProfile = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../src/data/hotelProfile.json'), 'utf8')
) as {
  name: string;
  address: { full: string };
  contact: { mobileDisplay: string; landlineDisplay: string };
};

export interface EmailReceiptData {
  reference: string;
  enquiryType: string;
  guestName: string;
  guestEmail: string;
  mobileNumber: string;
  summaryRows: Array<{ label: string; value: string }>;
}

export interface EmailSendResult {
  requested: boolean;
  sent: boolean;
  status: 'sent' | 'not_requested' | 'provider_unconfigured' | 'failed';
  message: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildReceiptHtml(data: EmailReceiptData): string {
  const rowsHtml = data.summaryRows
    .map(
      (row) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #E6DFD1;color:#525852;font-size:13px;width:40%;">${escapeHtml(row.label)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #E6DFD1;color:#202D29;font-size:13px;font-weight:500;">${escapeHtml(row.value)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#F2EEE5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#242724;">
  <div style="max-width:600px;margin:0 auto;background:#FCFAF6;border:1px solid #D8D1C3;">
    <div style="background:#202D29;color:#FCFAF6;padding:24px 28px;">
      <p style="margin:0;font-size:12px;color:#D6BE96;letter-spacing:1px;">${escapeHtml(hotelProfile.name.toUpperCase())} · ANPARA</p>
      <h1 style="margin:8px 0 0;font-size:22px;font-weight:500;font-family:Georgia,serif;">Enquiry Acknowledgement</h1>
    </div>
    <div style="padding:28px;">
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">Dear ${escapeHtml(data.guestName)},</p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#525852;">
        Thank you for submitting your <strong>${escapeHtml(data.enquiryType)}</strong> to ${escapeHtml(hotelProfile.name)}, Auri More, Anpara.
        Your enquiry reference is <strong style="color:#202D29;">${escapeHtml(data.reference)}</strong>.
      </p>
      <div style="background:#F2EEE5;border:1px solid #E6DFD1;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#242724;line-height:1.5;">
        <strong>Please note:</strong> This email is an enquiry receipt only and does not represent a confirmed room or banquet reservation. Availability and applicable tariffs are confirmed directly by hotel reception.
      </div>
      <table style="width:100%;border-collapse:collapse;border:1px solid #E6DFD1;margin-bottom:20px;">
        <tbody>${rowsHtml}</tbody>
      </table>
      <p style="margin:0;font-size:13px;color:#525852;line-height:1.6;">
        ${escapeHtml(hotelProfile.name)}<br/>
        ${escapeHtml(hotelProfile.address.full)}<br/>
        Mobile / WhatsApp: ${escapeHtml(hotelProfile.contact.mobileDisplay)} · Landline: ${escapeHtml(hotelProfile.contact.landlineDisplay)}
      </p>
    </div>
  </div>
</body>
</html>`;
}

function buildReceiptText(data: EmailReceiptData): string {
  const details = data.summaryRows.map((r) => `${r.label}: ${r.value}`).join('\n');
  return [
    `${hotelProfile.name}, Anpara — Enquiry Acknowledgement`,
    '',
    `Dear ${data.guestName},`,
    '',
    `Thank you for your ${data.enquiryType}.`,
    `Enquiry Reference: ${data.reference}`,
    '',
    'IMPORTANT: This is an enquiry receipt, NOT a confirmed reservation.',
    'Room or banquet availability and applicable tariffs are confirmed directly by hotel reception.',
    '',
    details,
    '',
    hotelProfile.name,
    hotelProfile.address.full,
    `Mobile / WhatsApp: ${hotelProfile.contact.mobileDisplay} | Landline: ${hotelProfile.contact.landlineDisplay}`,
  ].join('\n');
}

export async function sendOptionalEnquiryReceipt(
  data: EmailReceiptData
): Promise<EmailSendResult> {
  const fromAddress =
    process.env.EMAIL_FROM ||
    'Hotel Shri Ram International <no-reply@hotelshriraminternational.com>';
  const subject = `Enquiry Receipt [${data.reference}] — ${hotelProfile.name}, Anpara`;
  const html = buildReceiptHtml(data);
  const text = buildReceiptText(data);

  // Provider Option A: Resend HTTPS API
  if (process.env.RESEND_API_KEY) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [data.guestEmail],
          subject,
          html,
          text,
        }),
      });

      if (response.ok) {
        return {
          requested: true,
          sent: true,
          status: 'sent',
          message: 'An enquiry receipt has been sent to your email address.',
        };
      }

      return {
        requested: true,
        sent: false,
        status: 'failed',
        message:
          'Email acknowledgement could not be delivered right now. Your WhatsApp enquiry is ready below.',
      };
    } catch {
      return {
        requested: true,
        sent: false,
        status: 'failed',
        message:
          'Email acknowledgement could not be delivered right now. Your WhatsApp enquiry is ready below.',
      };
    }
  }

  // Provider Option B: Configurable SMTP via Nodemailer
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      await transporter.sendMail({
        from: fromAddress,
        to: data.guestEmail,
        subject,
        text,
        html,
      });

      return {
        requested: true,
        sent: true,
        status: 'sent',
        message: 'An enquiry receipt has been sent to your email address.',
      };
    } catch {
      return {
        requested: true,
        sent: false,
        status: 'failed',
        message:
          'Email acknowledgement could not be delivered right now. Your WhatsApp enquiry is ready below.',
      };
    }
  }

  return {
    requested: true,
    sent: false,
    status: 'provider_unconfigured',
    message:
      'Optional email receipts are not currently configured on this server. Please continue via WhatsApp below.',
  };
}
