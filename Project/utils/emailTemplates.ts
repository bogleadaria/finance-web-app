import type { ReminderItem } from "./reminders";
import { formatMoney } from "./money";

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

/** Names come from users (subscription names, display names), so they are always escaped in HTML. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const layout = (title: string, body: string, appUrl: string) => `<!doctype html>
<html lang="en"><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;padding:28px">
<tr><td><p style="margin:0 0 4px;font-size:13px;color:#2563eb;font-weight:bold">BillBuddy</p>
<h1 style="margin:0 0 16px;font-size:22px">${title}</h1>
${body}
<p style="margin:24px 0 0;font-size:12px;color:#71717a">You get this email because you have a BillBuddy account.
You can turn reminders off in <a href="${escapeHtml(appUrl)}/settings" style="color:#2563eb">Settings</a>.</p>
</td></tr></table></td></tr></table></body></html>`;

const button = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${escapeHtml(href)}" style="background:#2563eb;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">${label}</a></p>`;

export function welcomeEmail(
  name: string | undefined,
  appUrl: string,
): EmailContent {
  const hello = name?.trim() ? `Hi ${name.trim()},` : "Hi,";
  const steps = [
    "Import a bank statement or add your income and expenses",
    "Add your subscriptions: they are paid automatically on their due date",
    "Add your bills and mark them as paid with the real amount",
    "Set your expected monthly income to see what you can spend each day",
  ];
  return {
    subject: "Welcome to BillBuddy",
    text: `${hello}\n\nWelcome to BillBuddy. Your account is ready.\n\nTo get started:\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\nOpen BillBuddy: ${appUrl}\n\nWe will email you a few days before a bill or subscription is due. You can change this in Settings.`,
    html: layout(
      "Welcome to BillBuddy",
      `
<p style="margin:0 0 12px">${escapeHtml(hello)}</p>
<p style="margin:0 0 12px">Your account is ready. To get started:</p>
<ol style="margin:0 0 12px;padding-left:20px;line-height:1.6">${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
${button(appUrl, "Open BillBuddy")}
<p style="margin:0;font-size:14px;color:#52525b">We will email you a few days before a bill or subscription is due.</p>`,
      appUrl,
    ),
  };
}

const daysWord = (dueDate: string, today: string) => {
  const d = Math.round((Date.parse(dueDate) - Date.parse(today)) / 864e5);
  if (d < 0) return `${-d} day${d === -1 ? "" : "s"} overdue`;
  if (d === 0) return "today";
  return d === 1 ? "tomorrow" : `in ${d} days`;
};
const amount = (i: ReminderItem) =>
  i.amountCents ? formatMoney(i.amountCents, i.currency) : "amount not set";

/** One email that lists everything due soon. Bills need an action, subscriptions are only a heads-up. */
export function reminderEmail(
  name: string | undefined,
  items: ReminderItem[],
  today: string,
  appUrl: string,
): EmailContent {
  const bills = items.filter((i) => i.type === "bill");
  const subs = items.filter((i) => i.type === "subscription");
  const overdue = bills.filter((b) => b.overdue).length;
  const subject = overdue
    ? `${overdue} overdue bill${overdue === 1 ? "" : "s"} and ${items.length - overdue} more due soon`
    : items.length === 1
      ? `${items[0]!.name} is due ${daysWord(items[0]!.dueDate, today)}`
      : `${items.length} payments due soon`;

  const line = (i: ReminderItem) =>
    `- ${i.name}: ${amount(i)}, ${i.dueDate} (${daysWord(i.dueDate, today)})`;
  const text = [
    name?.trim() ? `Hi ${name.trim()},` : "Hi,",
    "",
    ...(bills.length
      ? [
          "Bills to pay (mark them as paid in BillBuddy when done):",
          ...bills.map(line),
          "",
        ]
      : []),
    ...(subs.length
      ? [
          "Subscriptions that will be charged automatically:",
          ...subs.map(line),
          "",
        ]
      : []),
    `Open BillBuddy: ${appUrl}`,
  ].join("\n");

  const rows = (list: ReminderItem[]) =>
    list
      .map(
        (i) => `<tr>
<td style="padding:8px 0;border-bottom:1px solid #e4e4e7">${escapeHtml(i.name)}</td>
<td style="padding:8px 0;border-bottom:1px solid #e4e4e7;text-align:right">${escapeHtml(amount(i))}</td>
<td style="padding:8px 0 8px 12px;border-bottom:1px solid #e4e4e7;text-align:right;color:${i.overdue ? "#dc2626" : "#52525b"};white-space:nowrap">${escapeHtml(daysWord(i.dueDate, today))}</td>
</tr>`,
      )
      .join("");
  const table = (title: string, note: string, list: ReminderItem[]) => `
<h2 style="margin:16px 0 4px;font-size:16px">${title}</h2>
<p style="margin:0 0 8px;font-size:13px;color:#52525b">${note}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${rows(list)}</table>`;

  const html = layout(
    escapeHtml(subject),
    `
<p style="margin:0 0 4px">${escapeHtml(name?.trim() ? `Hi ${name.trim()},` : "Hi,")}</p>
${bills.length ? table("Bills to pay", "Mark them as paid in BillBuddy when you pay.", bills) : ""}
${subs.length ? table("Subscriptions", "These are charged automatically, nothing to do.", subs) : ""}
${button(appUrl, "Open BillBuddy")}`,
    appUrl,
  );

  return { subject, text, html };
}
