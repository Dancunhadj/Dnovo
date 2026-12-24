import { randomUUID } from "node:crypto";
import { rows } from "./db";
import { sendMail } from "./mailer";
import { WELCOME_SUBJECT, welcomeHtml, welcomeText } from "./newsletter-welcome";

export type Subscriber = { email: string; consented_at: string };

/** Inscreve o e-mail. Devolve o código de descadastro só quando a inscrição é nova. */
export async function subscribeEmail(email: string) {
  const token = randomUUID();
  await rows("INSERT INTO newsletter(email,token) VALUES($1,$2) ON CONFLICT DO NOTHING", [email, token]);
  const created = await rows("SELECT 1 FROM newsletter WHERE email=$1 AND token=$2", [email, token]);
  return created.length ? token : undefined;
}

export async function unsubscribeToken(token: string) {
  await rows("DELETE FROM newsletter WHERE token=$1", [token]);
}

export function sendNewsletterWelcome(email: string, token: string) {
  const siteUrl = (process.env.DNOVO_SITE_URL?.trim() || "https://dnovo.com.br").replace(/\/+$/, "");
  const unsubscribeUrl = `${siteUrl}/newsletter/sair?codigo=${token}`;
  return sendMail({
    to: email,
    subject: WELCOME_SUBJECT,
    text: welcomeText(siteUrl, unsubscribeUrl),
    html: welcomeHtml(siteUrl, unsubscribeUrl),
  });
}

export async function listSubscribers(q = "") {
  return rows<Subscriber>("SELECT email,consented_at FROM newsletter WHERE ($1='' OR email ILIKE '%'||$1||'%') ORDER BY consented_at DESC", [q.slice(0, 100)]);
}

export const subscriberColumns: [string, (s: Subscriber) => string][] = [
  ["E-mail", (s) => s.email],
  ["Inscrição", (s) => new Date(s.consented_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })],
];
