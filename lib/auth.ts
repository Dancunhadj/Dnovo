import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { database, one, rows } from "./db";
import { sendMail } from "./mailer";

export type Role = "cliente"|"avaliador"|"estoque"|"comercial"|"financeiro"|"atendimento"|"admin"|"superadmin";
export type User = { id:string; email:string; name:string; role:Role };
const derive = promisify(scrypt);
const digest = (token:string) => createHash("sha256").update(token).digest("hex");
export const cookieName = "dnovo_session";
export async function hashPassword(password:string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + ((await derive(password,salt,64)) as Buffer).toString("hex");
}
export async function verifyPassword(password:string, stored?:string) {
  const [salt,hash] = (stored ?? "00000000000000000000000000000000:"+"0".repeat(128)).split(":");
  const actual = await derive(password,salt,64) as Buffer;
  return timingSafeEqual(actual, Buffer.from(hash,"hex")) && Boolean(stored);
}
export async function currentUser() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  return one<User>("SELECT u.id,u.email,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE token=$1 AND expires_at>now()", [digest(token)]);
}
export async function startSession(userId:string) {
  const token = randomBytes(32).toString("hex");
  await rows("INSERT INTO sessions VALUES($1,$2,now()+interval '14 days')", [digest(token),userId]);
  (await cookies()).set(cookieName, token, { httpOnly:true, secure:process.env.NODE_ENV==="production" && process.env.DNOVO_LOCAL_HTTP!=="1", sameSite:"lax", path:"/", maxAge:1209600 });
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await rows("DELETE FROM sessions WHERE token=$1",[digest(token)]);
  jar.delete(cookieName);
}
const rolePermissions: Record<Role,readonly string[]> = {
  cliente:[], avaliador:["review"], estoque:["receive","inspect","ship"], comercial:["publish","pricing"],
  financeiro:["finance"], atendimento:["orders"], admin:["review","receive","inspect","ship","publish","pricing","finance","orders","settings","catalog","users"],
  superadmin:["review","receive","inspect","ship","publish","pricing","finance","orders","settings","catalog","users"],
};
export function permitted(user:User, permission:string) {
  return rolePermissions[user.role].includes(permission);
}
export function assertPermission(user:User, permission:string) {
  if (!permitted(user,permission)) throw new Error("Você não tem permissão para esta ação.");
}
export async function createPasswordReset(email: string): Promise<{ token?: string }> {
  const normalized = email.trim().toLowerCase();
  const key = "reset:" + digest(normalized);
  const rate = await one<{ count: number }>(
    `INSERT INTO attempts VALUES($1,1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET
      count=CASE WHEN attempts.until<=now() THEN 1 ELSE attempts.count+1 END,
      until=CASE WHEN attempts.until<=now() THEN now()+interval '15 minutes' ELSE attempts.until END RETURNING count`,
    [key],
  );
  if (rate.count > 8) throw new Error("Muitas tentativas de recuperação. Aguarde alguns minutos.");
  const account = await one<{ id: string; email: string; name: string }>("SELECT id,email,name FROM users WHERE email=$1", [normalized]);
  if (!account) return {};
  const token = randomBytes(32).toString("hex");
  await rows("INSERT INTO password_resets(token,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')", [digest(token), account.id]);
  const siteUrl = (process.env.DNOVO_SITE_URL?.trim() || "https://dnovo.com.br").replace(/\/+$/, "");
  const resetUrl = `${siteUrl}/recuperar-senha?token=${token}`;
  // Aguarda o envio para que o processo não descarte o e-mail e falhas apareçam nos logs.
  const mail = await sendMail({
    to: account.email,
    subject: "D Novo — Recuperação de senha",
    text: [
      `Olá, ${account.name}!`,
      "",
      "Recebemos uma solicitação para redefinir sua senha no D Novo.",
      `Acesse o link abaixo (válido por 1 hora) para cadastrar uma nova senha:`,
      resetUrl,
      "",
      "Se você não solicitou esta alteração, ignore este e-mail.",
    ].join("\n"),
  });
  if (!mail.sent) console.error("[dnovo:auth] E-mail de recuperação de senha não enviado.", { reason: mail.reason });
  return { token };
}
export async function completePasswordReset(token: string, newPassword: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Link de recuperação inválido ou expirado.");
  if (newPassword.length < 12 || newPassword.length > 128) throw new Error("A nova senha deve ter entre 12 e 128 caracteres.");
  const passwordHash = await hashPassword(newPassword);
  const tokenDigest = digest(token);
  await (await database()).transaction(async (tx) => {
    const record = await one<{ token: string; user_id: string; expires_at: string; used_at: string | null }>(
      "SELECT token,user_id,expires_at,used_at FROM password_resets WHERE token=$1 FOR UPDATE",
      [tokenDigest],
      tx,
    );
    if (!record || record.used_at || new Date(record.expires_at).getTime() <= Date.now()) {
      throw new Error("Link de recuperação inválido ou expirado.");
    }
    await rows("UPDATE users SET password=$2 WHERE id=$1", [record.user_id, passwordHash], tx);
    await rows("UPDATE password_resets SET used_at=now() WHERE token=$1", [tokenDigest], tx);
    await rows("DELETE FROM sessions WHERE user_id=$1", [record.user_id], tx);
    await rows("INSERT INTO audit(actor_id,entity,entity_id,action,detail) VALUES($1,'user',$1,'password.reset','{}')", [record.user_id], tx);
  });
}
