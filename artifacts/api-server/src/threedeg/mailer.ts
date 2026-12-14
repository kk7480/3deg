// Mail transport. Only "outbox" ships today: messages are recorded as sent but nothing leaves the server,
// so sequences, scheduling and tracking can be exercised end to end safely. A real transport
// (SMTP, Gmail/Microsoft OAuth, or Hunter's connected mailboxes) implements the same send().
export interface Mailer {
  kind: string;
  simulated: boolean;
  send(msg: { to: string; from?: string; fromName?: string; subject: string; text: string; html: string }): Promise<{ id?: string }>;
}

function createMailer(kind = process.env.MAILER ?? "outbox"): Mailer {
  if (kind === "outbox") {
    return {
      kind,
      simulated: true,
      async send({ to }) {
        if (!to) throw new Error("Missing recipient");
        return { id: `outbox-${Date.now()}` };
      },
    };
  }
  throw new Error(`Unknown MAILER "${kind}". Supported: outbox`);
}

export const mailer = createMailer();
