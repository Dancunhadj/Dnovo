import Link from "next/link";
import { brl } from "../domain/rules";
import { CREDIT_BUSINESS_DAYS, EXCHANGE_DAYS, EXCHANGE_SHIPPING_CENTS, REGRET_DAYS } from "../domain/returns";

const EMAIL = "site@dnovo.com.br";
/** Regras de troca e devolução, iguais em /devolucoes e em Minhas compras. */
export function ReturnPolicy() {
  const email = <a className="text-link" href={"mailto:" + EMAIL}>{EMAIL}</a>;
  return <div className="prose return-policy">
    <p className="return-contact"><strong>Precisa de ajuda com uma troca?</strong> Escreva para {email}</p>
    <p>Você tem {EXCHANGE_DAYS} dias a partir da confirmação da sua compra para solicitar e enviar sua troca. As peças devem estar sem uso e com a etiqueta SKU, a etiqueta branca que colocamos em cada peça.</p>
    <p>Não aceitamos trocas de maiôs, biquínis e pijamas.</p>
    <p>Desistiu da compra? Em até {REGRET_DAYS} dias após o recebimento, devolvemos o valor pago, com o frete (art. 49 do Código de Defesa do Consumidor).</p>
    <h2>Como solicitar sua troca</h2>
    <ol>
      <li>Entre na sua conta e abra <Link className="text-link" href="/conta?aba=devolucao#compras">Minhas compras, aba Devolução</Link>.</li>
      <li>Escolha o pedido e toque em Solicitar devolução.</li>
      <li>Gere a etiqueta de postagem. Ela fica disponível na mesma aba.</li>
      <li>Leve o pacote ao ponto de postagem dentro do prazo e toque em Já postei.</li>
    </ol>
    <p>A solicitação e a postagem devem ser feitas dentro dos {EXCHANGE_DAYS} dias. Se o pacote for enviado depois, a troca não será processada.</p>
    <h2>Custo do envio</h2>
    <p>O envio da troca pelos Correios custa {brl(EXCHANGE_SHIPPING_CENTS)}, descontados do valor da troca.</p>
    <p>Assim que recebermos as peças e confirmarmos que estão nas mesmas condições em que foram enviadas, o valor será creditado em DNovoCoin na sua carteira. Esse processo pode levar até {CREDIT_BUSINESS_DAYS} dias úteis.</p>
    <h2>O que é o DNovoCoin?</h2>
    <p>É o crédito da D Novo para compras futuras no site. O valor da troca não pode ser transferido para uma conta bancária.</p>
    <h2>E se a peça tiver um defeito não informado?</h2>
    <p>Nossas peças são de segunda mão: sinais de uso e detalhes informados no anúncio não são defeito. Se encontrar um defeito que não foi informado, escreva para {email} em até 3 dias corridos após o recebimento, sem prejuízo dos prazos previstos em lei.</p>
  </div>;
}
