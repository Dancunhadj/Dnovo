import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Banknote, Coins } from "lucide-react";
import { SellerShippingCalculator } from "./shipping-calculator";
import { TextLink } from "./ui";

const photos = ["/images/piece-2.webp", "/images/piece-1.webp", "/images/piece-3.webp"];

const steps = [
  ["Cadastre", "Envie fotos de frente e costas, a marca, o tamanho e o estado da peça. Leva uns 3 minutos."],
  ["Escolha", "Nossa curadoria avalia e manda uma proposta com os valores. Você decide como quer vender, ou recusa."],
  ["Envie", "Com a proposta aceita, pague o frete e imprima a etiqueta aqui no site. A peça passa por inspeção física quando chega."],
];

const ways = [
  {
    title: "Compra direta",
    lead: "O D Novo compra a peça de você.",
    facts: [
      ["Quando você recebe", "Depois da inspeção e da confirmação da negociação."],
      ["Quanto", "O valor de compra informado na proposta."],
      ["Depois disso", "A peça passa a ser do D Novo. Você não precisa esperar a venda."],
    ],
  },
  {
    title: "Consignação",
    lead: "A peça continua sua enquanto fica à venda na loja.",
    facts: [
      ["Quando você recebe", "Depois da venda, da entrega e da liberação do pagamento."],
      ["Quanto", "Sua parte do preço de venda, combinada na proposta."],
      ["Enquanto não vende", "O preço pode baixar com o tempo, mas nunca abaixo do mínimo que você autorizou."],
    ],
  },
];

const questions = [
  ["Quem define o preço?", "A curadoria do D Novo avalia e precifica cada peça. Você vê os valores na proposta antes de aceitar e antes de enviar."],
  ["Quais fotos preciso enviar?", "Frente e costas são obrigatórias. A foto da etiqueta é opcional e ajuda na avaliação. Prefira luz natural."],
  ["E se a inspeção encontrar algo diferente do cadastro?", "Você recebe uma proposta revisada e decide de novo. Se recusar, a peça volta para você, com o frete de retorno por sua conta."],
  ["Posso retirar uma peça consignada?", "Sim, quando ela estiver disponível e sem uma venda em andamento. O frete de retorno é por sua conta."],
];

export function SellPage() {
  return (
    <div className="sell-page">
      <section className="wrap hero-section">
        <div className="hero-modern sell-hero">
          <div className="hero-modern-copy">
            <p className="eyebrow">Venda suas peças</p>
            <h1>
              Seu acervo pode ganhar uma <em>nova história.</em>
            </h1>
            <p className="hero-copy">
              Cadastre suas peças e receba uma proposta de compra direta ou consignação antes de enviar qualquer coisa.
            </p>
            <div className="hero-links">
              <Link className="button primary" href="/cadastrar-peca">
                Cadastrar uma peça <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <a className="button" href="#frete">
                Calcular o frete
              </a>
            </div>
            <p className="sell-hero-note">O frete até o D Novo é por conta de quem vende.</p>
          </div>
          <div className="sell-hero-photos">
            {photos.map((src) => (
              <div key={src}>
                <Image src={src} alt="" fill priority sizes="(max-width: 950px) 34vw, 28vw" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap sell-section" aria-labelledby="sell-steps">
        <h2 id="sell-steps">Como funciona</h2>
        <ol className="sell-steps">
          {steps.map(([title, text], i) => (
            <li key={title}>
              <span className="sell-step-num" aria-hidden="true">{i + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap sell-section" aria-labelledby="sell-ways">
        <h2 id="sell-ways">Duas formas de vender</h2>
        <div className="sell-ways">
          {ways.map(({ title, lead, facts }) => (
            <article className="sell-way" key={title}>
              <h3>{title}</h3>
              <p>{lead}</p>
              <dl>
                {facts.map(([term, text]) => (
                  <div key={term}>
                    <dt>{term}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
          <p className="sell-payout">
            <strong>Nas duas, você escolhe como receber:</strong>
            <span><Banknote size={18} aria-hidden="true" /> em dinheiro</span>
            <span><Coins size={18} aria-hidden="true" /> em DNovoCoin, com bônus para usar na loja</span>
          </p>
        </div>
      </section>

      <section className="wrap sell-section" id="frete" aria-labelledby="sell-shipping">
        <div className="sell-shipping">
          <div>
            <h2 id="sell-shipping">Quanto custa enviar até o D Novo?</h2>
            <p>O envio da peça até o D Novo é por conta de quem vende. Veja uma estimativa a partir do seu CEP.</p>
            <p>Você só paga o frete depois de aceitar a proposta. Até 5 peças podem ir na mesma caixa.</p>
          </div>
          <SellerShippingCalculator choosePieces labelledBy="sell-shipping" />
        </div>
      </section>

      <section className="wrap sell-section sell-faq" aria-labelledby="sell-faq">
        <div>
          <h2 id="sell-faq">Antes de cadastrar</h2>
          <TextLink href="/consignacao">Política de consignação</TextLink>
        </div>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="wrap sell-end">
        <div className="seller-modern">
          <div>
            <h2>Comece por uma peça.</h2>
            <p>Escolha a que está parada há mais tempo no armário e veja quanto ela pode render.</p>
          </div>
          <Link className="button button-gold" href="/cadastrar-peca">
            Cadastrar uma peça <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
