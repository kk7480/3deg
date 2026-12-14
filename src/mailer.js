// Mail transport. Only the "outbox" transport ships today: messages are recorded as sent but nothing leaves
// the machine, so sequences, scheduling and tracking can be exercised end to end safely.
// A real transport (SMTP, Gmail/Microsoft OAuth, or Hunter's connected mailboxes) implements the same send().

export function createMailer(kind = process.env.MAILER ?? 'outbox') {
  if (kind === 'outbox') {
    return {
      kind,
      simulated: true,
      async send({ to }) {
        if (!to) throw new Error('Missing recipient');
        return { id: `outbox-${Date.now()}` };
      },
    };
  }
  throw new Error(`Unknown MAILER "${kind}". Supported: outbox`);
}
