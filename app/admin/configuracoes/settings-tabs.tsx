"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Coins, Calculator, Settings2, Sparkles } from "lucide-react";
import {
  brl,
  calculateProposalValues,
  depreciationBrackets,
  dnovoCoinFromPrice,
  centsToCoins,
  formatCoins,
  share,
} from "../../../domain/rules";
import { formatBpsPercent, formatBrlInput, parseBrlToCents, parsePercentToBps } from "../../../lib/money";
import type { Commercial } from "../../../lib/workflow";
import { SubmitButton } from "../../submit-button";

export type SettingsTabId = "dnovocoin" | "calculos" | "operacao";

const tabs: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: "dnovocoin", label: "DNovoCoin" },
  { id: "calculos", label: "Cálculo de valores" },
  { id: "operacao", label: "Operação e liquidações" },
];

export function SettingsTabs({
  initialTab,
  config,
  inboundAddress,
  action,
}: {
  initialTab: SettingsTabId;
  config: Commercial;
  inboundAddress: string;
  action: (formData: FormData) => Promise<void>;
}) {
  const baseId = useId();
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Tab 1: DNovoCoin
  const [coinRate, setCoinRate] = useState(() => formatBrlInput(config.coinRateCents) ?? "1,00");
  const [coinDiscountPercent, setCoinDiscountPercent] = useState(() => formatBpsPercent(config.coinDiscountBps));
  const [bonusPercent, setBonusPercent] = useState(() => formatBpsPercent(config.bonusBps));
  const [promoLimitPercent, setPromoLimitPercent] = useState(() => formatBpsPercent(config.promoLimitBps));

  // Tab 2: Cálculo de valores e propostas
  const [floorPercent, setFloorPercent] = useState(() => formatBpsPercent(config.floorBps));
  const [directPercent, setDirectPercent] = useState(() => formatBpsPercent(config.directBps));
  const [commissionPercent, setCommissionPercent] = useState(() => formatBpsPercent(config.commissionBps));

  function selectTab(nextTab: SettingsTabId, focusTab = false) {
    setActiveTab(nextTab);
    if (focusTab) {
      const idx = tabs.findIndex((t) => t.id === nextTab);
      tabRefs.current[idx]?.focus();
      tabRefs.current[idx]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    if (nextIndex !== null) {
      event.preventDefault();
      selectTab(tabs[nextIndex].id, true);
    }
  }

  // Live preview values for simulators
  const simRateCents = Math.max(1, parseBrlToCents(coinRate) || config.coinRateCents);
  const parsedCoinDiscountBps = parsePercentToBps(coinDiscountPercent);
  const simDiscountBps = Number.isFinite(parsedCoinDiscountBps) ? Math.min(9000, Math.max(0, parsedCoinDiscountBps)) : config.coinDiscountBps;
  const parsedBonusBps = parsePercentToBps(bonusPercent);
  const simBonusBps = Number.isFinite(parsedBonusBps) ? Math.min(10000, Math.max(0, parsedBonusBps)) : config.bonusBps;

  const parsedFloorBps = parsePercentToBps(floorPercent);
  const simFloorBps = Number.isFinite(parsedFloorBps) ? Math.min(10000, Math.max(100, parsedFloorBps)) : config.floorBps;
  const parsedDirectBps = parsePercentToBps(directPercent);
  const simDirectBps = Number.isFinite(parsedDirectBps) ? Math.min(10000, Math.max(100, parsedDirectBps)) : config.directBps;
  const parsedCommissionBps = parsePercentToBps(commissionPercent);
  const simCommissionBps = Number.isFinite(parsedCommissionBps) ? Math.min(10000, Math.max(0, parsedCommissionBps)) : config.commissionBps;

  const sampleResaleCents = 100000; // R$ 1.000,00
  const sampleProposal = calculateProposalValues(sampleResaleCents, simFloorBps, simDirectBps);
  const sampleDirectCoins = sampleProposal.directCents + share(sampleProposal.directCents, simBonusBps);
  const sampleConsignCash = sampleResaleCents - share(sampleResaleCents, simCommissionBps);
  const sampleConsignCoins = sampleConsignCash + share(sampleConsignCash, simBonusBps);

  const sampleTradeCents = 10000; // R$ 100,00
  const sampleTradeBonusCoins = centsToCoins(sampleTradeCents + share(sampleTradeCents, simBonusBps), simRateCents);

  return (
    <div className="settings-tabs">
      <div className="settings-tablist" role="tablist" aria-label="Abas de configuração">
        {tabs.map((tab, index) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`${baseId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className="settings-tab"
              onClick={() => selectTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
            >
              {tab.id === "dnovocoin" && <Coins size={16} aria-hidden="true" />}
              {tab.id === "calculos" && <Calculator size={16} aria-hidden="true" />}
              {tab.id === "operacao" && <Settings2 size={16} aria-hidden="true" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <form action={action} className="settings-form">
        <input type="hidden" name="aba" value={activeTab} />

        {/* TAB 1: DNOVOCOIN */}
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-dnovocoin`}
          hidden={activeTab !== "dnovocoin"}
        >
          <div className="panel stack settings-panel-inner">
            <div>
              <h3>Parâmetros da moeda DNovoCoin</h3>
              <p className="muted">
                Defina a cotação da moeda da comunidade, o desconto exibido em todas as peças e a bonificação de troca.
              </p>
            </div>
            <div className="fields">
              <label>
                Valor de 1 DNovoCoin (R$)
                <input
                  name="coinRate"
                  type="text"
                  inputMode="decimal"
                  value={coinRate}
                  onChange={(e) => setCoinRate(e.target.value)}
                  required
                />
                <small className="field-hint">Padrão 1,00 (1 DNovoCoin equivale a R$ 1,00).</small>
              </label>
              <label>
                Desconto ao comprar com DNovoCoin (%)
                <input
                  name="coinDiscountPercent"
                  type="text"
                  inputMode="decimal"
                  value={coinDiscountPercent}
                  onChange={(e) => setCoinDiscountPercent(e.target.value)}
                  required
                />
                <small className="field-hint">Aplicado automaticamente ao preço em DNovoCoin de toda peça da loja.</small>
              </label>
              <label>
                Bonificação ao receber em DNovoCoin (%)
                <input
                  name="bonusPercent"
                  type="text"
                  inputMode="decimal"
                  value={bonusPercent}
                  onChange={(e) => setBonusPercent(e.target.value)}
                  required
                />
                <small className="field-hint">Bônus adicionado quando o cliente converte saldo ou escolhe DNovoCoin.</small>
              </label>
              <label>
                Limite de uso de bônus e cashback por pedido (%)
                <input
                  name="promoLimitPercent"
                  type="text"
                  inputMode="decimal"
                  value={promoLimitPercent}
                  onChange={(e) => setPromoLimitPercent(e.target.value)}
                  required
                />
                <small className="field-hint">Percentual máximo do subtotal que pode ser coberto com saldo promocional/cashback.</small>
              </label>
            </div>

            <div className="sim-box">
              <strong>Prévia em tempo real (peça de R$ 100,00)</strong>
              <div className="sim-grid">
                <div>
                  <span>Preço na vitrine (Real)</span>
                  <strong>{brl(10000)}</strong>
                </div>
                <div>
                  <span>Preço na vitrine (DNovoCoin)</span>
                  <strong>{dnovoCoinFromPrice(10000, { coinRateCents: simRateCents, coinDiscountBps: simDiscountBps })}</strong>
                </div>
                <div>
                  <span>Troca de R$ 100,00 em DNovoCoin</span>
                  <strong>{formatCoins(sampleTradeBonusCoins)}</strong>
                </div>
              </div>
            </div>

            <div className="cashback-callout">
              <Sparkles size={16} aria-hidden="true" />
              <span>
                Deseja criar campanhas como <em>“comprou R$ 100,00, ganhou 15% de cashback”</em>?{" "}
                <Link href="/admin/cashback" className="text-link">
                  Gerenciar promoções de cashback
                </Link>
              </span>
            </div>

            <SubmitButton>Salvar configurações</SubmitButton>
          </div>
        </div>

        {/* TAB 2: CÁLCULO DE VALORES E PROPOSTAS */}
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-calculos`}
          hidden={activeTab !== "calculos"}
        >
          <div className="panel stack settings-panel-inner">
            <div>
              <h3>Cálculo automático de propostas e curvas de preço</h3>
              <p className="muted">
                Estes percentuais são aplicados automaticamente quando o avaliador informa a revenda estimada de uma peça.
              </p>
            </div>

            <div className="fields">
              <label>
                Preço mínimo consignado automático (%)
                <input
                  name="floorPercent"
                  type="text"
                  inputMode="decimal"
                  value={floorPercent}
                  onChange={(e) => setFloorPercent(e.target.value)}
                  required
                />
                <small className="field-hint">Percentual sobre a revenda estimada (padrão 70%).</small>
              </label>
              <label>
                Compra direta automática (%)
                <input
                  name="directPercent"
                  type="text"
                  inputMode="decimal"
                  value={directPercent}
                  onChange={(e) => setDirectPercent(e.target.value)}
                  required
                />
                <small className="field-hint">Percentual sobre a revenda estimada (padrão 25%).</small>
              </label>
              <label>
                Comissão D Novo na consignação (%)
                <input
                  name="commissionPercent"
                  type="text"
                  inputMode="decimal"
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                  required
                />
                <small className="field-hint">Percentual retido pelo D Novo na venda consignada (padrão 40%).</small>
              </label>
            </div>

            <div className="curve-box">
              <strong>Curva de depreciação — Estoque próprio (% de desconto acumulado)</strong>
              <p>Valores crescentes aplicados sobre o preço inicial conforme os dias publicados.</p>
              <div className="curve-inputs-grid">
                {depreciationBrackets.map((label, idx) => (
                  <label key={label}>
                    {label} (%)
                    <input
                      name={`ownCurve_${idx}`}
                      type="text"
                      inputMode="decimal"
                      defaultValue={formatBpsPercent(config.ownCurve[idx] ?? 0)}
                      required
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="curve-box">
              <strong>Curva de depreciação — Consignação (% de desconto acumulado)</strong>
              <p>As curvas já aceitas em contratos anteriores são preservadas; novos contratos usarão esta tabela.</p>
              <div className="curve-inputs-grid">
                {depreciationBrackets.map((label, idx) => (
                  <label key={label}>
                    {label} (%)
                    <input
                      name={`consignedCurve_${idx}`}
                      type="text"
                      inputMode="decimal"
                      defaultValue={formatBpsPercent(config.consignedCurve[idx] ?? 0)}
                      required
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="sim-box">
              <strong>Simulador de proposta (revenda estimada de R$ 1.000,00)</strong>
              <div className="sim-grid">
                <div>
                  <span>Preço mínimo consignado</span>
                  <strong>{brl(sampleProposal.floorCents)}</strong>
                </div>
                <div>
                  <span>Compra direta em dinheiro</span>
                  <strong>{brl(sampleProposal.directCents)}</strong>
                </div>
                <div>
                  <span>Compra direta em DNovoCoin</span>
                  <strong>{formatCoins(centsToCoins(sampleDirectCoins, simRateCents))}</strong>
                </div>
                <div>
                  <span>Consignação em dinheiro</span>
                  <strong>{brl(sampleConsignCash)}</strong>
                </div>
                <div>
                  <span>Consignação em DNovoCoin</span>
                  <strong>{formatCoins(centsToCoins(sampleConsignCoins, simRateCents))}</strong>
                </div>
              </div>
            </div>

            <SubmitButton>Salvar configurações</SubmitButton>
          </div>
        </div>

        {/* TAB 3: OPERAÇÃO E LIQUIDAÇÕES */}
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-operacao`}
          hidden={activeTab !== "operacao"}
        >
          <div className="panel stack settings-panel-inner">
            <div>
              <h3>Parâmetros operacionais e liquidações</h3>
              <p className="muted">Prazos de proposta, reserva no carrinho, repasse consignado e endereço de recebimento.</p>
            </div>

            <div className="fields">
              <label>
                Validade da proposta (dias)
                <input name="proposalDays" type="number" min={1} max={90} defaultValue={config.proposalDays} required />
              </label>
              <label>
                Reserva no checkout (minutos)
                <input name="reserveMinutes" type="number" min={1} max={1440} defaultValue={config.reserveMinutes} required />
              </label>
              <label>
                Liberação após entrega (dias)
                <input name="releaseDays" type="number" min={7} max={365} defaultValue={config.releaseDays} required />
              </label>
              <label>
                Dias mínimos para sugestão de liquidação
                <input name="clearanceDays" type="number" min={1} max={1095} defaultValue={config.clearanceDays} required />
              </label>
              <label>
                Desconto sugerido em liquidações (%)
                <input
                  name="clearanceDiscountPercent"
                  type="text"
                  inputMode="decimal"
                  defaultValue={formatBpsPercent(config.clearanceDiscountBps)}
                  required
                />
              </label>
              <label className="span-2">
                Endereço para envio de peças
                <textarea name="inboundAddress" maxLength={600} defaultValue={inboundAddress} />
              </label>
            </div>

            <SubmitButton>Salvar configurações</SubmitButton>
          </div>
        </div>
      </form>
    </div>
  );
}
