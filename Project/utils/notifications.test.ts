import { describe, it, expect, vi } from "vitest";
import { dueReminders, notificationId, reminderHorizon } from "./reminders";
import { escapeHtml, reminderEmail, welcomeEmail } from "./emailTemplates";
import { gmailMailer, mailerFromEnv, outboxMailer, resendMailer } from "./mailer";
import type { Bill, Subscription } from "../app/types";

const bill = (
  o: Partial<Bill> & { id?: string } = {},
): Bill & { id: string } => ({
  id: "b1",
  name: "Rent",
  cycle: "monthly",
  nextDueDate: "2026-11-12",
  categoryId: "housing",
  status: "active",
  createdAt: "",
  ...o,
});
const sub = (
  o: Partial<Subscription> & { id?: string } = {},
): Subscription & { id: string } => ({
  id: "s1",
  name: "Netflix",
  amountCents: 4999,
  cycle: "monthly",
  nextDueDate: "2026-11-11",
  categoryId: "entertainment",
  status: "active",
  source: "manual",
  createdAt: "",
  ...o,
});
const TODAY = "2026-11-10";

describe("dueReminders", () => {
  it("includes bills and subscriptions due within the chosen number of days", () => {
    const r = dueReminders([bill()], [sub()], TODAY, 3);
    expect(r.map((i) => [i.type, i.name, i.overdue])).toEqual([
      ["subscription", "Netflix", false],
      ["bill", "Rent", false],
    ]);
  });
  it("includes overdue bills but never past subscription dates (those are paid automatically)", () => {
    const r = dueReminders(
      [bill({ nextDueDate: "2026-11-01" })],
      [sub({ nextDueDate: "2026-11-09" })],
      TODAY,
      3,
    );
    expect(r.map((i) => [i.type, i.overdue])).toEqual([["bill", true]]);
  });
  it("skips items further away and cancelled ones", () => {
    expect(
      dueReminders(
        [
          bill({ nextDueDate: "2026-11-14" }),
          bill({ id: "c", status: "cancelled", nextDueDate: "2026-11-10" }),
        ],
        [sub({ status: "cancelled" })],
        TODAY,
        3,
      ),
    ).toEqual([]);
  });
  it("0 days means only things due today", () => {
    expect(
      dueReminders(
        [
          bill({ nextDueDate: TODAY }),
          bill({ id: "b2", nextDueDate: "2026-11-11" }),
        ],
        [],
        TODAY,
        0,
      ).map((i) => i.refId),
    ).toEqual(["b1"]);
  });
  it("the horizon is clamped and defaults to 3 days", () => {
    expect(reminderHorizon(TODAY, undefined)).toBe("2026-11-13");
    expect(reminderHorizon(TODAY, -4)).toBe(TODAY);
    expect(reminderHorizon(TODAY, 999)).toBe("2026-12-10");
  });
  it("the notification id is unique per item and due date", () => {
    expect(
      notificationId({ type: "bill", refId: "b1", dueDate: "2026-11-12" }),
    ).toBe("bill_b1_2026-11-12");
  });
});

describe("emails", () => {
  it("escapes everything a user can type", () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">&\'')).toBe(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;",
    );
    const e = reminderEmail(
      "<b>Geo</b>",
      [
        {
          type: "bill",
          refId: "x",
          name: "<script>alert(1)</script>",
          dueDate: "2026-11-12",
          currency: "RON",
          overdue: false,
        },
      ],
      TODAY,
      "http://localhost:3000",
    );
    expect(e.html).not.toContain("<script>");
    expect(e.html).not.toContain("<b>Geo</b>");
    expect(e.html).toContain("&lt;script&gt;");
  });
  it("welcome email greets by name and links to the app", () => {
    const e = welcomeEmail("Daria", "https://billbuddy.app");
    expect(e.subject).toBe("Welcome to BillBuddy");
    expect(e.text).toContain("Hi Daria,");
    expect(e.html).toContain("https://billbuddy.app");
  });
  it("reminder email separates bills (action) from subscriptions (automatic) and shows amounts", () => {
    const items = dueReminders(
      [
        bill({ expectedAmountCents: 150000 }),
        bill({ id: "b2", name: "Phone", nextDueDate: "2026-11-05" }),
      ],
      [sub()],
      TODAY,
      3,
    );
    const e = reminderEmail("Geo", items, TODAY, "http://localhost:3000");
    expect(e.subject).toBe("1 overdue bill and 2 more due soon");
    expect(e.text).toMatch(
      /Bills to pay[\s\S]*Rent[\s\S]*Subscriptions that will be charged automatically[\s\S]*Netflix/,
    );
    expect(e.text).toContain("5 days overdue");
    expect(e.text).toContain("amount not set");
    expect(e.text).toMatch(/1,500\.00/);
  });
  it("a single item gets a specific subject", () => {
    expect(
      reminderEmail(undefined, dueReminders([], [sub()], TODAY, 3), TODAY, "x")
        .subject,
    ).toBe("Netflix is due tomorrow");
  });
});

describe("mailer", () => {
  it("uses the outbox without an API key", () => {
    expect(mailerFromEnv({})).toBe(outboxMailer);
    expect(mailerFromEnv({ RESEND_API_KEY: "  " })).toBe(outboxMailer);
  });
  it("uses Gmail when the Gmail settings are present, even if a Resend key exists", () => {
    const m = mailerFromEnv({
      GMAIL_USER: "a@gmail.com",
      GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
      RESEND_API_KEY: "re_1",
    });
    expect(m.provider).toBe("gmail");
  });
  it("sends through the Gmail transport with the sender and content", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "<m1>" });
    const r = await gmailMailer("a@gmail.com", "pw", "BillBuddy <a@gmail.com>", {
      sendMail,
    }).send({ to: "u@x.ro", subject: "S", text: "T", html: "<p>H</p>" });
    expect(r).toEqual({ provider: "gmail", status: "sent", providerId: "<m1>" });
    expect(sendMail).toHaveBeenCalledWith({
      from: "BillBuddy <a@gmail.com>",
      to: "u@x.ro",
      subject: "S",
      text: "T",
      html: "<p>H</p>",
    });
  });
  it("calls the Resend API with the key, sender and content", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ id: "em_1" }), { status: 200 }),
    );
    const r = await resendMailer(
      "re_key",
      "BillBuddy <a@b.c>",
      fetchImpl as unknown as typeof fetch,
    ).send({ to: "u@x.ro", subject: "S", text: "T", html: "<p>H</p>" });
    expect(r).toEqual({
      provider: "resend",
      status: "sent",
      providerId: "em_1",
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer re_key",
    );
    expect(JSON.parse(String(init.body))).toEqual({
      from: "BillBuddy <a@b.c>",
      to: ["u@x.ro"],
      subject: "S",
      text: "T",
      html: "<p>H</p>",
    });
  });
  it("throws with the provider message when Resend refuses", async () => {
    const fetchImpl = async () =>
      new Response(JSON.stringify({ message: "Invalid API key" }), {
        status: 401,
      });
    await expect(
      resendMailer("bad", "x", fetchImpl as typeof fetch).send({
        to: "u",
        subject: "s",
        text: "t",
        html: "h",
      }),
    ).rejects.toThrow("Resend 401: Invalid API key");
  });
});
