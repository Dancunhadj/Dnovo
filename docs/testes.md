# Relatório de verificação

| Comando | Resultado |
|---|---|
| `npm run lint` | Passou |
| `npm run typecheck` | Passou |
| `npm test` | 20 testes passaram |
| `DNOVO_CHROMIUM=/usr/bin/chromium npm run e2e` | 3 testes passaram |
| `npm run build` | Build de produção concluído |
| `GET /api/health` no build servido | 200, banco disponível |

Os testes de domínio cobrem curva acumulada, piso, divisão de centavos, limites promocionais e transições. Os testes de integração exercitam proposta vencida, compra direta em dinheiro, revisão em crédito, revisão recusada, lote com múltiplas modalidades, autorização, reservas concorrentes, confirmação idempotente, ledger imutável e reembolso compensatório.

Os testes Playwright exercitam o catálogo em celular e, em um banco local isolado, cadastro, privacidade das fotos, avaliação humana, consignação, envio, recebimento, publicação, checkout, assinatura do webhook, expedição, retenção do repasse antes do prazo, devolução e reembolso.

Os testes executados usam o PostgreSQL embarcado e os provedores sandbox. A cobertura integral dos 45 cenários e a homologação com Supabase, pagamento e logística reais permanecem pendentes.

Os testes adicionais de saques verificam reserva concorrente, repetição segura de solicitação, cancelamento, falha e acesso financeiro. Os de liquidação verificam o piso do estoque próprio, a autorização exclusiva do consignante, a aprovação comercial, a invalidação por alteração de preço e o histórico sem duplicação.
