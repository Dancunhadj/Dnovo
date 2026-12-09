import nodemailer from "nodemailer";

const smtpHost = process.env.SMTP_HOST;
const smtpPort = Number(process.env.SMTP_PORT || 465);
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;
const smtpFrom = process.env.SMTP_FROM || smtpUser || "site@dnovo.com.br";

function isSmtpConfigured() {
  return Boolean(smtpHost && smtpUser && smtpPass);
}

export async function sendMail(options: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}) {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: "SMTP_NOT_CONFIGURED" as const };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: `D Novo <${smtpFrom}>`,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    return { sent: true as const };
  } catch (error) {
    console.error("[dnovo:mailer] Falha ao enviar e-mail.", {
      to: options.to,
      subject: options.subject,
      message: error instanceof Error ? error.message : String(error),
    });
    return { sent: false, reason: "SMTP_ERROR" as const };
  }
}
