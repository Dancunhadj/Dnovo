import Link from "next/link";
import { brl } from "../domain/rules";
import { CREDIT_BUSINESS_DAYS, DEFECT_DAYS, EXCHANGE_DAYS, EXCHANGE_SHIPPING_CENTS, REGRET_DAYS } from "../domain/returns";

const EMAIL = "site@dnovo.com.br";
/** Regras de troca e devolução, iguais em /devolucoes e em Minhas compras. */
export function ReturnPolicy() {
  return <div className="prose return-policy">
    <h2>Desistência em até {REGRET_DAYS} dias</h2>
    <p>Recebeu e mudou de ideia? Você tem {REGRET_DAYS} dias corridos, contados do recebimento, para devolver a compra. O valor pago volta inteiro, com o frete, e o envio de volta é por nossa conta. Vale para qualquer peça.</p>
    <h2>Troca por DNovoCoin em até {EXCHANGE_DAYS} dias</h2>
    <p>Passados os {REGRET_DAYS} dias, você ainda pode trocar. São {EXCHANGE_DAYS} dias a partir da confirmação da compra para solicitar e postar. As peças devem estar sem uso e com a etiqueta SKU, a etiqueta branca que colocamos em cada peça.</p>
    <p>Não aceitamos trocas de maiôs, biquínis e pijamas.</p>
    <p>O envio pelos Correios custa {brl(EXCHANGE_SHIPPING_CENTS)}, descontados do valor da troca. Pacotes postados depois do prazo não são processados.</p>
    <p>Quando recebermos as peças e confirmarmos que estão nas mesmas condições em que foram enviadas, o valor entra na sua carteira em DNovoCoin em até {CREDIT_BUSINESS_DAYS} dias úteis.</p>
    <h2>Como solicitar</h2>
    <ol>
      <li>Entre na sua conta e abra <Link className="text-link" href="/conta?aba=devolucao#compras">Minhas compras, aba Devolução</Link>.</li>
      <li>Escolha o pedido e toque em Solicitar devolução.</li>
      <li>Gere a etiqueta de postagem. Ela fica disponível na mesma aba.</li>
      <li>Leve o pacote ao ponto de postagem e toque em Já postei.</li>
    </ol>
    <h2>O que é o DNovoCoin?</h2>
    <p>É o crédito da D Novo, que você usa em compras futuras aqui no site. O DNovoCoin recebido em uma troca não pode ser transferido para conta bancária.</p>
    <h2>A peça tem um defeito não informado?</h2>
    <p>Nossas peças são de segunda mão. Sinais normais de uso e detalhes informados no anúncio, na descrição, no estado de conservação ou nas fotos, não contam como defeito. Conta o problema que não foi informado, como um zíper quebrado ou um furo que não aparece no anúncio.</p>
    <p>Se isso acontecer, avise assim que perceber, de preferência em até 3 dias corridos após o recebimento, pela aba Devolução ou pelo e-mail <a className="text-link" href={"mailto:" + EMAIL}>{EMAIL}</a>. O prazo legal para reclamar é de {DEFECT_DAYS} dias a partir do recebimento ou, se o defeito estava oculto, de quando ele aparecer. O envio é por nossa conta e o valor pago é devolvido.</p>
  </div>;
}
