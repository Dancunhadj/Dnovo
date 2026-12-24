import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TextLink } from "../ui";
import { ImpactCalculator } from "./impact-calculator";

export const metadata: Metadata = {
  title: "Moda circular: vista o que já existe",
  description: "Quanto custa ao planeta fabricar uma roupa nova e o que muda quando você escolhe uma peça que já existe.",
};

const SOURCE = "https://www.eea.europa.eu/en/analysis/publications/textiles-and-the-environment-the-role-of-design-in-europes-circular-economy-1";

/* Consumo de têxteis por pessoa na União Europeia em 2020 (Agência Europeia do Ambiente). */
const label = [
  ["9 mil litros", "de água doce"],
  ["391 kg", "de matéria-prima"],
  ["400 m²", "de terra"],
  ["270 kg", "de CO₂ equivalente"],
];

/* Parte de cada fase no impacto climático dos têxteis (mesma fonte). */
const phases = [
  { name: "Fabricação", share: 80, tone: "make" },
  { name: "Lavar, secar e passar", share: 14, tone: "use" },
  { name: "Transporte e loja", share: 3, tone: "sell" },
  { name: "Descarte", share: 3, tone: "end" },
];

/* Parte do impacto dos têxteis comprados na União Europeia que acontece fora dela, em 2020 (mesma fonte). */
const abroad = [
  ["Terra usada no cultivo e na produção", 92],
  ["Matéria-prima extraída", 80],
  ["Gases de efeito estufa", 75],
] as const;

/* Os quatro caminhos da circularidade, segundo o mesmo estudo. */
const pathways = [
  {
    title: "Durar mais",
    text: "O material define quanto a peça resiste e se dá para consertar. Cerca de 40% dos motivos de descarte são mudanças na própria roupa: furo, desgaste, mancha, cor desbotada ou forma perdida.",
    tip: "Olhe costuras, avesso e tecido. Prefira cor firme e um corte que não dependa da moda do mês.",
  },
  {
    title: "Gastar menos para produzir",
    text: "Fibras renováveis ou recicladas e um uso mais intenso de cada peça reduzem a necessidade de material novo.",
    tip: "Antes de comprar, pense em três combinações com o que já está no seu armário.",
  },
  {
    title: "Voltar para outro dono",
    text: "Recolher e revender estende a vida da roupa além da primeira pessoa. Ainda há muito espaço: só cerca de 20% dos consumidores compram roupa usada com regularidade.",
    tip: "Guarde a etiqueta e cuide do estado da peça. Isso facilita a revenda.",
  },
  {
    title: "Virar material de novo",
    text: "Quase um terço do resíduo têxtil não serve para virar fibra outra vez, muitas vezes por causa das misturas de tecidos. Botões e zíperes fixos também atrapalham.",
    tip: "Leia a composição. Tecidos de uma fibra só são mais fáceis de reciclar no fim da vida.",
  },
];

/* Descarte e poluição no mundo e no Brasil. Fontes na seção "De onde vêm os números". */
const waste = [
  ["92 milhões de toneladas", "de resíduos têxteis são geradas no mundo a cada ano."],
  ["1 caminhão por segundo", "cheio de roupas é queimado ou jogado em aterros no mundo."],
  ["4 milhões de toneladas", "de têxteis são descartadas pelas casas brasileiras a cada ano."],
  ["9% dos microplásticos", "que chegam ao oceano vêm do setor têxtil."],
];

const actions = [
  {
    title: "Compre o que já existe",
    text: "Procure primeiro entre as peças usadas. Quando uma delas entra no lugar de uma nova, a fabricação, que é a parte mais pesada, deixa de acontecer.",
    image: "/images/piece-0.webp",
    alt: "Trench coat bege pendurado",
    href: "/comprar",
    link: "Ver o acervo",
  },
  {
    title: "Use por mais tempo",
    text: "Prefira cortes que não cansam e peças bem-feitas. Lave só quando precisar, seque à sombra e conserte o botão antes de desistir da camisa.",
    image: "/images/piece-2.webp",
    alt: "Blazer de linho claro pendurado",
    href: "/novidades",
    link: "Achar uma peça que dura",
  },
  {
    title: "Passe adiante",
    text: "A peça parada no armário pode ser exatamente o que outra pessoa procura. Venda, troque ou doe enquanto ela ainda está em bom estado.",
    image: "/images/piece-1.webp",
    alt: "Bolsa de couro marrom sobre uma base de pedra",
    href: "/venda",
    link: "Vender minhas peças",
  },
];

export default function CircularFashion() {
  return (
    <div className="eco-page">
      <section className="eco-hero">
        <div className="wrap eco-hero-grid">
          <div className="eco-hero-copy">
            <h1>
              Vista o que <em>já existe.</em>
            </h1>
            <p>
              Toda roupa nova começa com água, terra e energia. Uma peça de segunda mão já passou por isso. Escolher o que já está pronto é um jeito bonito de pedir menos do planeta.
            </p>
            <div className="hero-links">
              <Link className="button primary" href="/comprar">
                Explorar a loja <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <a className="button" href="#calculadora">
                Calcular meu impacto
              </a>
            </div>
          </div>
          <div className="eco-hero-visual">
            <div className="eco-hero-photo">
              <Image src="/images/piece-2.webp" alt="Blazer de linho claro pendurado" fill priority sizes="(max-width: 950px) 100vw, 45vw" />
            </div>
            <div className="eco-label">
              <h2>O que a etiqueta não conta</h2>
              <p>Os têxteis que uma pessoa consome em um ano levam:</p>
              <dl>
                {label.map(([value, name]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <small>União Europeia, 2020. Cerca de 15 kg de têxteis por pessoa.</small>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap eco-phases">
        <div>
          <h2>O maior peso vem antes de a roupa chegar até você</h2>
          <p>
            Cerca de 80% do impacto climático dos têxteis está na fabricação. Por isso, a escolha que mais conta é a que você faz na hora de comprar.
          </p>
        </div>
        <div>
          <div className="eco-bar" aria-hidden="true">
            {phases.map(({ name, share, tone }) => (
              <span key={name} data-tone={tone} style={{ flexGrow: share }} />
            ))}
          </div>
          <ul className="eco-legend">
            {phases.map(({ name, share, tone }) => (
              <li key={name}>
                <i data-tone={tone} aria-hidden="true" />
                <strong>{share}%</strong> {name}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="wrap eco-abroad">
        <div>
          <h2>O impacto fica longe de quem compra</h2>
          <p>
            Entre tudo o que as famílias europeias consomem, os têxteis são o terceiro maior peso no uso de água e de terra e o quinto no clima. Só que a maior parte disso acontece fora da Europa.
          </p>
        </div>
        <ul>
          {abroad.map(([name, share]) => (
            <li key={name}>
              <span>{name}</span>
              <strong>{share}% fora da Europa</strong>
              <i aria-hidden="true"><b style={{ width: `${share}%` }} /></i>
            </li>
          ))}
        </ul>
      </section>

      <section className="eco-wears">
        <div className="wrap">
          <svg viewBox="0 0 250 120" aria-hidden="true">
            <path d="M20 14 17 106M44 12 43 108M68 15 66 105M92 12 91 107M4 88 108 30M150 14 148 106M176 12 174 107" />
            <path className="eco-wears-maybe" d="M202 14 200 106" />
          </svg>
          <div>
            <h2>Sete ou oito vezes. É quanto uma roupa é usada, em média.</h2>
            <p>
              Em 20 anos, o tempo de uso das roupas caiu 36%. E menos de 1% dos têxteis do mundo é reciclado em produtos novos. Já dobrar o número de usos de cada peça cortaria em 44% as emissões de gases de efeito estufa.
            </p>
          </div>
        </div>
      </section>

      <section className="eco-waste">
        <div className="wrap">
          <div className="eco-waste-lead">
            <h2>No Atacama, o deserto virou depósito de roupa</h2>
            <p>
              Cerca de 59 mil toneladas de roupas chegam por ano ao porto de Iquique, no norte do Chile. Pelo menos 39 mil não são vendidas e terminam em lixões no deserto, segundo reportagem de 2021.
            </p>
          </div>
          <ul>
            {waste.map(([value, text]) => (
              <li key={value}>
                <strong>{value}</strong> {text}
              </li>
            ))}
          </ul>
        </div>
        <svg viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true">
          <path fill="#dcc7a4" d="M0 96C190 20 330 8 520 74S900 150 1080 62s280-52 360-22v180H0Z" />
          <path fill="#cba168" d="M0 150C160 96 300 92 470 132s330 44 520-20 330-46 450 6v102H0Z" />
          <path fill="#8d8476" d="M0 190c220-54 390-40 610-12s470 24 830-46v88H0Z" />
          <path fill="#53604b" d="M0 214c300-34 560-30 820-14s430-2 620-26v46H0Z" />
        </svg>
      </section>

      <section className="wrap section eco-actions" id="atitudes">
        <h2>Três jeitos de dar mais vida a cada peça</h2>
        <ul>
          {actions.map(({ title, text, image, alt, href, link }) => (
            <li key={title}>
              <div className="eco-action-photo">
                <Image src={image} alt={alt} fill sizes="(max-width: 640px) 100vw, 33vw" />
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
              <TextLink href={href}>{link}</TextLink>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap" id="calculadora">
        <div className="eco-calc-card">
          <div className="eco-calc-intro">
            <h2>Monte seu look de segunda mão</h2>
            <p>Escolha as peças que você compraria usadas e veja o que deixa de ser gasto para fabricar novas.</p>
          </div>
          <ImpactCalculator />
        </div>
      </section>

      <section className="wrap eco-paths">
        <div className="eco-paths-lead">
          <h2>A roupa circular começa no desenho</h2>
          <p>
            Para a Agência Europeia do Ambiente, são quatro os caminhos para manter um tecido em uso, e todos dependem de como a peça foi pensada. Veja como reconhecer isso na hora de escolher.
          </p>
        </div>
        <ul>
          {pathways.map(({ title, text, tip }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
              <p className="eco-tip"><strong>Na prática:</strong> {tip}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap section eco-honest">
        <div>
          <h2>Com os pés no chão</h2>
          <p>
            Comprar usado ajuda quando substitui uma compra nova. Se for só mais uma peça no armário, a conta não fecha. No Reino Unido, um estudo com plataformas de revenda e conserto viu que, de cada cinco peças usadas compradas, cerca de três entraram no lugar de uma nova. Por isso, escolha o que você vai usar de verdade.
          </p>
          <p>
            Na página das roupas e dos calçados do acervo você encontra essa mesma estimativa para a peça que está vendo.
          </p>
        </div>
        <details>
          <summary>De onde vêm os números</summary>
          <p>
            Consumo por pessoa, fases e lugar do impacto, tempo de uso, reciclagem e os quatro caminhos:{" "}
            <a href={SOURCE} target="_blank" rel="noreferrer">Agência Europeia do Ambiente, Têxteis e o meio ambiente: o papel do design na economia circular da Europa</a>. Os dados por pessoa são da União Europeia em 2020 e servem de referência, não de retrato do Brasil.
          </p>
          <p>
            Resíduos no mundo, caminhão por segundo, microplásticos e o efeito de dobrar os usos:{" "}
            <a href="https://unhabitat.org/sites/default/files/2025/02/zwd2025_-_key_messages_final.pdf" target="_blank" rel="noreferrer">ONU, Dia Internacional do Lixo Zero 2025</a>. Descarte das casas brasileiras: S2F Partners, na{" "}
            <a href="https://www.folhape.com.br/noticia/amp/401746/brasil-descarta-4-milhoes-de-toneladas-de-residuos-texteis-por-ano/" target="_blank" rel="noreferrer">Folha de Pernambuco</a>. Atacama:{" "}
            <a href="https://www.aljazeera.com/gallery/2021/11/8/chiles-desert-dumping-ground-for-fast-fashion-leftovers" target="_blank" rel="noreferrer">AFP e Al Jazeera, 2021</a>. Peças usadas que substituem novas:{" "}
            <a href="https://www.wrap.ngo/media-centre/press-releases/fast-fashion-could-be-left-peg-preloved-and-repair-displace-new-sales" target="_blank" rel="noreferrer">WRAP, Reino Unido, 2025</a>.
          </p>
          <p>
            A calculadora é uma estimativa: usa o peso médio de cada tipo de peça e considera só a fabricação de uma nova, sem contar o frete. Água e CO₂ vêm da mesma agência. A energia vem da{" "}
            <a href="https://www.cam.ac.uk/research/news/well-dressed" target="_blank" rel="noreferrer">Universidade de Cambridge</a>. Resíduos são o peso da peça que continua em uso.
          </p>
        </details>
      </section>

      <section className="wrap eco-end">
        <h2>Sua próxima peça favorita já está pronta.</h2>
        <div className="hero-links">
          <Link className="button button-gold" href="/comprar">
            Explorar a loja <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <Link className="button" href="/venda">
            Vender minhas peças
          </Link>
        </div>
      </section>
    </div>
  );
}
