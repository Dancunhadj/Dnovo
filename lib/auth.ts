import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { one, rows } from "./db";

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
  financeiro:["finance"], atendimento:["orders"], admin:["review","receive","inspect","ship","publish","pricing","finance","orders"],
  superadmin:["review","receive","inspect","ship","publish","pricing","finance","orders","settings"],
};
export function permitted(user:User, permission:string) {
  return rolePermissions[user.role].includes(permission);
}
export function assertPermission(user:User, permission:string) {
  if (!permitted(user,permission)) throw new Error("Você não tem permissão para esta ação.");
}
