# Progresso do D Novo

## Implementado

- Loja editorial responsiva, catálogo, buscas e filtros, páginas de produto e informações, favoritos, carrinho e checkout sandbox.
- Banco PostgreSQL local persistente com PGlite e adaptador PostgreSQL remoto. Migration com RLS, constraints, índices e registros imutáveis. Seed com 30 produtos fictícios e perfis demonstrativos.
- Contas, sessões e permissões no backend. Upload com validação por decodificação, compressão e imagens privadas durante avaliação.
- Cadastro manual, proposta versionada, as quatro modalidades, envio individual ou em lote, recebimento, inspeção, divergência, revisão, publicação, retirada de consignação e trilha de auditoria.
- Reserva exclusiva, confirmação idempotente de pagamento sandbox, expedição, entrega, repasse pendente e devolução integral com reembolso sandbox. Carteira segregada, conversão de saldo, uso combinado de créditos e pagamento simulado.
- Curvas determinísticas, pisos de preço, processamento por endpoint autenticado, área do cliente e painel operacional com métricas reais.

- Saques sandbox com reserva de saldo financeiro, trilha de validação, aprovação, simulação de pagamento e restituição em caso de falha, cancelamento ou rejeição.
- Liquidações com critérios configuráveis de permanência e desconto, estimativa de repasse, aprovação comercial e autorização específica do consignante para um novo piso.

## Decisões e pendências

- O banco local usa PostgreSQL embarcado para execução com baixa dependência de infraestrutura. O ambiente remoto não forneceu credenciais de PostgreSQL ou Supabase. A operação comercial depende de homologação do banco remoto, do acesso privilegiado e de backups.
- Autenticação atual é própria. Verificação de e-mail, recuperação de senha, MFA e Supabase Auth são pendências. Fotos usam armazenamento no banco, com endpoint de escopo. Supabase Storage e reordenação estão pendentes.
- Cadastro multimodal, avaliação assistida, IA em fila, e-mail, WhatsApp, pagamento e frete reais precisam de implementação e homologação. O pagamento e o frete da aplicação são sandbox.
- Pendências operacionais incluem registro de divergências de lotes, evidência fotográfica de inspeção, checklist por categoria, QR Code, inventário físico, edição de catálogo, critérios adicionais de liquidação, cupons, CRM, notificações, saques reais e automáticos, devoluções parciais, reembolso depois de repasse liberado, crédito promocional com validade, vigência contratual configurável, fluxo LGPD e módulos financeiros avançados.
- Pendências de produto incluem filtros adicionais, SEO completo, edição editorial e da identidade de marca pelo painel, relatórios, metas de performance e auditoria de acessibilidade.
- Os documentos jurídicos são modelos. Revisar contratos, direitos do consumidor, retenção, contabilização de créditos, repasses e tratamento tributário antes do lançamento.
- Expandir a cobertura dos 45 cenários do prompt, incluindo testes de autorização com PostgreSQL remoto, reversão de repasses e recuperação de falhas de provedores.

## Verificação

Os resultados executados são registrados em [docs/testes.md](docs/testes.md).
