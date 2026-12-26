export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}
export interface SendResult {
  provider: "resend" | "outbox";
  status: "sent" | "outbox";
  providerId?: string;
}

/** Anything that can deliver an email. Throws when delivery failed. */
export interface Mailer {
  send(email: OutgoingEmail): Promise<SendResult>;
}

/** Resend (https://resend.com) over its HTTP API. No SDK needed. */
export function resendMailer(
  apiKey: string,
  from: string,
  fetchImpl: typeof fetch = fetch,
): Mailer {
  return {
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

/** Development: nothing leaves the machine. The email is only stored in the user's email log (and printed). */
export const outboxMailer: Mailer = {
  async send(email) {
    console.log(`[outbox] to=${email.to} subject="${email.subject}"`);
    return { provider: "outbox", status: "outbox" };
  },
};

/** Real emails when an API key is configured, the outbox otherwise. */
export function mailerFromEnv(
  env: Record<string, string | undefined>,
  fetchImpl?: typeof fetch,
): Mailer {
  const key = env.RESEND_API_KEY?.trim();
  return key
    ? resendMailer(
        key,
        env.MAIL_FROM?.trim() || "BillBuddy <onboarding@resend.dev>",
        fetchImpl,
      )
    : outboxMailer;
}
