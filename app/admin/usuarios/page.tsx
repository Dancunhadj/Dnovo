import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { assignableRoles, listMembers, roleNames } from "../../../lib/team";
import { formatPhone, readProfile } from "../../../domain/customer";
import { createMemberAction, memberRoleAction } from "../../actions";
import { SubmitButton } from "../../submit-button";
import { Notice, PageTitle, TextLink } from "../../ui";
import { StaffFilter } from "./staff-filter";

export const dynamic = "force-dynamic";
export const metadata = { title: "Usuários", robots: { index: false, follow: false } };

export default async function AdminUsers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "users")) notFound();
  const [query, members] = await Promise.all([searchParams, listMembers()]);
  const allowed = assignableRoles(actor);
  return (
    <div className="wrap page admin-table-page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Usuários"><p>Todos os clientes e funcionários cadastrados. Ao cadastrar alguém, a pessoa recebe por e-mail o link para criar a própria senha.</p></PageTitle>
      <Notice query={query} />
      <form className="panel admin-table-filters member-form" action={createMemberAction}>
        <label>Nível<select name="role" defaultValue="atendimento" required>{allowed.map((r) => <option key={r} value={r}>{roleNames[r]}</option>)}</select></label>
        <label>Nome<input name="name" required minLength={2} maxLength={100} autoComplete="off" /></label>
        <label>E-mail<input name="email" type="email" required autoComplete="off" /></label>
        <label>Telefone<input name="phone" type="tel" inputMode="tel" required placeholder="(11) 99999-9999" /></label>
        <SubmitButton>Cadastrar usuário</SubmitButton>
      </form>
      <StaffFilter total={members.length} staff={members.filter((m) => m.role !== "cliente").length}>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Nome</th><th>E-mail</th><th>Telefone</th><th>Nível</th><th>Cadastro</th></tr></thead>
            <tbody>{members.map((m) => {
              const editable = m.id !== actor.id && allowed.includes(m.role);
              return (
                <tr key={m.id} className={m.role === "cliente" ? undefined : "staff-row"}>
                  <td>{m.name}</td><td>{m.email}</td><td>{formatPhone(readProfile(m.profile).phone)}</td>
                  <td>{editable ? (
                    <form className="member-role" action={memberRoleAction}>
                      <input type="hidden" name="id" value={m.id} />
                      <select name="role" defaultValue={m.role} aria-label={"Nível de " + m.name}>{allowed.map((r) => <option key={r} value={r}>{roleNames[r]}</option>)}</select>
                      <button className="button">Salvar</button>
                    </form>
                  ) : roleNames[m.role]}</td>
                  <td>{new Date(m.created_at).toLocaleDateString("pt-BR")}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </StaffFilter>
    </div>
  );
}
