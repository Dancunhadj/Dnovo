# Arquitetura e regras

```mermaid
flowchart LR
  C[Loja e áreas privadas] --> N[Next.js App Router]
  N --> A[Server Actions e Route Handlers]
  A --> S[Autenticação, aquisição, pedidos e preços]
  S --> Q[Consultas parametrizadas e transações]
  Q --> DB[(PostgreSQL ou PGlite local)]
  P[Sandbox de pagamento] --> A
  T[Agendador externo] --> A
```

## Fluxo de aquisição

| Origem | Destino | Ator e pré-condição |
|---|---|---|
| Submetida | Proposta enviada | Avaliador emite versão com preço, piso, comissão e validade |
| Proposta enviada | Aceita ou encerrada | Proprietário escolhe modalidade ou recusa a versão atual |
| Aceita | Em trânsito | Proprietário registra rastreamento |
| Em trânsito | Recebida | Estoque confirma recebimento físico |
| Recebida | Confirmada, divergência ou bloqueada | Estoque registra inspeção |
| Divergência | Revisão enviada | Avaliador emite nova versão |
| Revisão enviada | Confirmada ou devolução pendente | Proprietário aceita ou recusa a revisão |
| Confirmada | Publicada | Comercial confirma publicação após conferência de contrato, recepção, inspeção e foto |
| Publicada | Retirada solicitada | Proprietário de consignação solicita retirada se a peça está disponível |
| Retirada solicitada | Devolvida | Estoque registra retorno |

O D Novo define valores e vende a preço fixo. Propostas e contratos são versionados. Na compra direta, a confirmação após inspeção registra saldo financeiro ou principal convertido e bônus. Na consignação, o preço efetivo da venda determina a participação de cada parte conforme comissão congelada. A parte do proprietário entra no saldo pendente quando o pagamento sandbox é confirmado. A liberação financeira exige entrega, cumprimento do prazo e validação manual.

## Pedidos e precificação

O carrinho independe de reserva. O checkout trava as linhas de produtos, cria snapshots e usa índice único parcial de reserva. O pagamento consome a reserva na mesma transação que registra venda, evento, consumo de créditos e eventual repasse. Uma reserva expirada no sandbox é reconciliada no próximo checkout, que devolve créditos por lançamento compensatório. O sandbox possui hora-limite estrita no servidor e nenhum provedor que possa cobrar após a expiração.

A rotina de desvalorização usa a primeira publicação e aplica descontos acumulados de acordo com a idade da peça. O piso congela por peça. A rotina registra variações e pode rodar novamente sem duplicar alterações. A proteção atual usa o custo direto como limite adicional de estoque próprio. A cobertura de taxas, tributos e subsídios depende de configuração financeira complementar.

## Interfaces HTTP

| Método e rota | Contrato |
|---|---|
| GET /api/health | 200 se o banco responde ou 503 |
| GET /api/fotos/{uuid} | Binário com MIME validado. Foto privada exige sessão e escopo |
| POST /api/pagamentos/sandbox | JSON com id, orderId e amount em centavos. Headers x-dnovo-timestamp e x-dnovo-signature. HMAC SHA-256 em timestamp, ponto e corpo bruto. Janela de 300 segundos |
| POST /api/precificacao | Bearer token, retorna quantidade de alterações |

As ações de interface usam Server Actions com validação no servidor, sessão com cookie HttpOnly e permissões por papel. O ledger modela origem, destino e centavos em um único lançamento imutável por referência idempotente.

## Diagrama ER

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : abre
  USERS ||--o{ SUBMISSIONS : cadastra
  SUBMISSIONS ||--o{ PHOTOS : possui
  SUBMISSIONS ||--o{ PROPOSALS : recebe
  SUBMISSIONS ||--o{ INSPECTIONS : passa
  PROPOSALS ||--o| ACCEPTANCES : vincula
  ACCEPTANCES ||--o| AGREEMENTS : formaliza
  AGREEMENTS ||--o| PRODUCTS : libera
  USERS ||--o{ ORDERS : compra
  ORDERS ||--|{ ORDER_ITEMS : contem
  PRODUCTS ||--o{ ORDER_ITEMS : referencia
  ORDER_ITEMS ||--o| RESERVATIONS : reserva
  ORDERS ||--o{ PAYMENT_EVENTS : confirma
  ORDER_ITEMS ||--o| PAYOUTS : gera
  USERS ||--o{ LEDGER : movimenta
  PRODUCTS ||--o{ PRICE_HISTORY : registra
```

## Lotes e devoluções

O cliente pode registrar várias peças com propostas aceitas em um único lote, inclusive com modalidades distintas. O servidor trava as linhas selecionadas, confere o proprietário e registra rastreamento e vínculo de forma atômica. O estoque confirma o recebimento por peça.

A devolução ou o cancelamento integral de pedido no sandbox bloqueia repasses pendentes. A operação registra postagem quando aplicável e confere o retorno antes da validação financeira. O reembolso integral simula a restituição externa, devolve créditos às contas de origem, estorna repasses bloqueados e mantém a peça retirada do catálogo. Casos com repasse liberado exigem conciliação manual. Reembolso parcial e conciliação com provedor real permanecem pendentes.

## Saques e liquidações

Saques sandbox reservam exclusivamente saldo financeiro disponível. O checkout, as conversões e novas solicitações de saque serializam o consumo de saldo pelo mesmo bloqueio na linha do cliente. O identificador da solicitação impede reservas duplicadas. Operadores financeiros validam, aprovam e simulam o pagamento. Cancelamento, rejeição e falha devolvem os valores por lançamento compensatório. Saques reais e cadastro de destino dependem de um provedor homologado.

Liquidações ficam abertas para revisão comercial. A sugestão inicial considera a idade da publicação, o desconto configurado e o piso vigente. O consignante deve aceitar um preço inferior ao piso antes da aprovação comercial. O sistema confere se o preço, o piso, o proprietário e a disponibilidade continuam iguais aos da sugestão. O contrato original e a comissão ficam preservados. A liquidação gera o registro de autorização específico, a atualização do piso efetivo e o histórico de preço na mesma transação.
