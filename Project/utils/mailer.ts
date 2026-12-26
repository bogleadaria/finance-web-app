import nodemailer from "nodemailer";
export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}
export interface SendResult {
  provider: "resend" | "gmail" | "outbox";
  status: "sent" | "outbox";
  providerId?: string;
}

/** Anything that can deliver an email. Throws when delivery failed. */
export interface Mailer {
  /** Which provider this mailer uses, recorded in the email log when sending fails. */
  provider?: SendResult["provider"];
  send(email: OutgoingEmail): Promise<SendResult>;
}

/** Resend (https://resend.com) over its HTTP API. No SDK needed. */
export function resendMailer(
  apiKey: string,
  from: string,
  fetchImpl: typeof fetch = fetch,
): Mailer {
  return {
    provider: "resend",
    async send(email) {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [email.to],
          subject: email.subject,
          text: email.text,
          html: email.html,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (!res.ok)
        throw new Error(
          `Resend ${res.status}: ${body.message ?? "request failed"}`,
        );
      return { provider: "resend", status: "sent", providerId: body.id };
    },
  };
}

/** The part of a nodemailer transport that is used, so tests can pass a fake. */
export interface SmtpTransport {
  sendMail(message: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<{ messageId?: string }>;
}
/** Gmail over SMTP. `appPassword` is a Google app password (needs 2-Step Verification), not the account password. */
export function gmailMailer(
  user: string,
  appPassword: string,
  from: string,
  transport: SmtpTransport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass: appPassword },
  }),
): Mailer {
  return {
    provider: "gmail",
    async send(email) {
      const info = await transport.sendMail({
        from,
        to: email.to,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
      return { provider: "gmail", status: "sent", providerId: info.messageId };
    },
  };
}
/** Development: nothing leaves the machine. The email is only stored in the user's email log (and printed). */
export const outboxMailer: Mailer = {
  provider: "outbox",
  async send(email) {
    console.log(`[outbox] to=${email.to} subject="${email.subject}"`);
    return { provider: "outbox", status: "outbox" };
  },
};

/** Gmail when GMAIL_USER and GMAIL_APP_PASSWORD are set, else Resend when RESEND_API_KEY is set, else the outbox. */
export function mailerFromEnv(
  env: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
): Mailer {
  const gmailUser = env.GMAIL_USER?.trim();
  // Google shows app passwords with spaces ("abcd efgh ijkl mnop"); they are not part of the password.
  const gmailPass = env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (gmailUser && gmailPass)
    return gmailMailer(
      gmailUser,
      gmailPass,
      env.MAIL_FROM?.trim() || `BillBuddy <${gmailUser}>`,
    );
  const key = env.RESEND_API_KEY?.trim();
  return key
    ? resendMailer(
        key,
        env.MAIL_FROM?.trim() || "BillBuddy <onboarding@resend.dev>",
        fetchImpl,
      )
    : outboxMailer;
}
