import { createHash, randomBytes } from "node:crypto";
import { assertPermission, hashPassword, type Role, type User } from "./auth";
import { database, one, rows } from "./db";
import { sendMail } from "./mailer";

/** Níveis que o painel permite cadastrar, do cliente ao Super Admin. */
export const roleNames: Record<Role, string> = {
  cliente: "Cliente", avaliador: "Avaliador", estoque: "Estoque", comercial: "Comercial", financeiro: "Financeiro",
  atendimento: "Atendimento", admin: "Admin", superadmin: "Super Admin",
};
export const roles = Object.keys(roleNames) as Role[];

/** Admin cadastra qualquer nível menos Super Admin; o Super Admin cadastra todos. */
export function assignableRoles(actor: User): Role[] {
  return roles.filter((role) => role !== "superadmin" || actor.role === "superadmin");
}

export type NewMember = { role: Role; name: string; email: string; phone: string };

export async function createMember(actor: User, member: NewMember) {
  assertPermission(actor, "users");
  if (!assignableRoles(actor).includes(member.role)) throw new Error("Você não pode cadastrar usuários neste nível.");
  const token = randomBytes(32).toString("hex");
  const id = await (await database()).transaction(async (tx) => {
    const created = await one<{ id: string }>(
      "INSERT INTO users(email,name,password,role,profile) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO NOTHING RETURNING id",
      [member.email, member.name, await hashPassword(randomBytes(32).toString("hex")), member.role, JSON.stringify({ phone: member.phone })], tx);
    if (!created) throw new Error("Já existe um usuário com este e-mail.");
    await rows("INSERT INTO password_resets(token,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')", [createHash("sha256").update(token).digest("hex"), created.id], tx);
    await rows("INSERT INTO audit(actor_id,entity,entity_id,action,detail) VALUES($1,'user',$2,'user.created',$3)", [actor.id, created.id, JSON.stringify({ role: member.role })], tx);
    return created.id;
  });
  const siteUrl = (process.env.DNOVO_SITE_URL?.trim() || "https://dnovo.com.br").replace(/\/+$/, "");
  const link = `${siteUrl}/recuperar-senha?token=${token}`;
  const mail = await sendMail({
    to: member.email,
    subject: "D Novo — Seu acesso foi criado",
    text: [
      `Olá, ${member.name}!`, "",
      `${actor.name} criou seu acesso ao D Novo com o nível ${roleNames[member.role]}.`,
      "Para entrar, cadastre sua senha pelo link abaixo (válido por 7 dias):", link, "",
      `Depois disso, entre com o e-mail ${member.email} em ${siteUrl}/login.`,
    ].join("\n"),
  });
  if (!mail.sent) console.error("[dnovo:team] Convite não enviado por e-mail.", { reason: mail.reason });
  return { id, link, sent: mail.sent };
}

export type MemberRow = { id: string; name: string; email: string; role: Role; created_at: string; profile: unknown };
/** Todos os usuários do site, clientes e equipe, do mais novo ao mais antigo. */
export async function listMembers() {
  return rows<MemberRow>("SELECT id,name,email,role,created_at,profile FROM users ORDER BY created_at DESC");
}

export async function changeMemberRole(actor: User, id: string, role: Role) {
  assertPermission(actor, "users");
  if (id === actor.id) throw new Error("Você não pode alterar o seu próprio nível.");
  const target = await one<{ role: Role }>("SELECT role FROM users WHERE id=$1", [id]);
  if (!target) throw new Error("Usuário não encontrado.");
  const allowed = assignableRoles(actor);
  if (!allowed.includes(role) || !allowed.includes(target.role)) throw new Error("Você não pode alterar usuários deste nível.");
  await rows("UPDATE users SET role=$2 WHERE id=$1", [id, role]);
  if (role !== target.role) await rows("DELETE FROM sessions WHERE user_id=$1", [id]);
  await rows("INSERT INTO audit(actor_id,entity,entity_id,action,detail) VALUES($1,'user',$2,'user.role',$3)", [actor.id, id, JSON.stringify({ from: target.role, to: role })]);
}
