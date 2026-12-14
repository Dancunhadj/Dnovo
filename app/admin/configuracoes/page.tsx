import { notFound, redirect } from "next/navigation";
import { currentUser, permitted } from "../../../lib/auth";
import { one } from "../../../lib/db";
import { commercial } from "../../../lib/workflow";
import { saveSettings } from "../../actions";
import { Notice, PageTitle, TextLink } from "../../ui";
import { SettingsTabs, type SettingsTabId } from "./settings-tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Configurações e DNovoCoin", robots: { index: false, follow: false } };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  if (!permitted(actor, "settings")) notFound();

  const [config, brand, query] = await Promise.all([
    commercial(),
    one<{ value: { inboundAddress: string } }>("SELECT value FROM settings WHERE key='brand'"),
    searchParams,
  ]);

  const rawTab = query.aba ?? "";
  const initialTab: SettingsTabId = (["dnovocoin", "calculos", "operacao"] as const).includes(rawTab as SettingsTabId)
    ? (rawTab as SettingsTabId)
    : "dnovocoin";

  return (
    <div className="wrap page">
      <TextLink href="/admin">Painel administrativo</TextLink>
      <PageTitle kicker="ADMINISTRAÇÃO" title="Configurações e DNovoCoin">
        <p>Gerencie a moeda da comunidade, o cálculo automático das propostas e os parâmetros operacionais.</p>
      </PageTitle>
      <Notice query={query} />
      <SettingsTabs
        initialTab={initialTab}
        config={config}
        inboundAddress={brand?.value.inboundAddress ?? ""}
        action={saveSettings}
      />
    </div>
  );
}
