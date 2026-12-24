import { unsubscribe } from "../../actions";
import { SubmitButton } from "../../submit-button";
import { Notice, PageTitle, TextLink } from "../../ui";

export const metadata = { title: "Cancelar inscrição", robots: { index: false, follow: false } };

/* O cancelamento exige o clique no botão: leitores de e-mail abrem os links sozinhos para verificá-los. */
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  return (
    <div className="wrap page">
      <PageTitle kicker="NEWSLETTER" title="Cancelar inscrição" />
      <Notice query={query} />
      {query.codigo && !query.ok ? (
        <form action={unsubscribe}>
          <p>Você deixará de receber as novidades da D Novo por e-mail.</p>
          <input type="hidden" name="codigo" value={query.codigo} />
          <SubmitButton>Cancelar inscrição</SubmitButton>
        </form>
      ) : <TextLink href="/">Voltar ao início</TextLink>}
    </div>
  );
}
