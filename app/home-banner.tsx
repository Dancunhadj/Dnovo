"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

/* As telas alternam entre as duas cores: verde-claro (eco) e verde-escuro (DNovoCoin). */
const slides = [
  {
    tone: "light",
    title: "A roupa que já existe não precisa ser fabricada de novo.",
    text: ["Na Europa, fabricar os têxteis que uma pessoa consome em um ano gasta cerca de 9 mil litros de água doce."],
    href: "/moda-circular",
    cta: "Conheça a moda circular",
    image: "/images/piece-0.webp",
  },
  {
    tone: "dark",
    title: "Troque as roupas que você já não usa por DNovoCoin",
    text: [
      "Nesse mês de lançamento receba 10% de bônus sobre o valor da troca em DNovoCoin. Depois, use seu saldo para comprar outras peças com 10% de desconto.",
      "Todas as peças têm preços em reais e em DNovoCoin.",
    ],
    href: "/venda",
    cta: "Trocar minhas peças",
    image: "/images/piece-1.webp",
  },
  {
    tone: "light",
    title: "Uma roupa é usada, em média, só sete ou oito vezes.",
    text: ["A sua pode ir muito além. Veja três jeitos de dar mais vida a cada peça."],
    href: "/moda-circular#atitudes",
    cta: "Veja o que fazer",
    image: "/images/piece-2.webp",
  },
  {
    tone: "dark",
    title: "Quanto o planeta economiza com a sua próxima peça?",
    text: ["Monte seu look de segunda mão e veja a água, a energia e o CO₂ que deixam de ser gastos."],
    href: "/moda-circular#calculadora",
    cta: "Fazer a conta",
    image: "/images/piece-3.webp",
  },
];

const INTERVAL_MS = 7000;
const MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const watchMotion = (notify: () => void) => {
  const media = window.matchMedia(MOTION_QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

export function HomeBanner() {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const reducedMotion = useSyncExternalStore(watchMotion, () => window.matchMedia(MOTION_QUERY).matches, () => false);
  const playing = choice ?? !reducedMotion;

  const goTo = (index: number) => {
    const element = track.current;
    if (!element) return;
    const next = (index + slides.length) % slides.length;
    element.scrollTo({ left: next * element.clientWidth, behavior: reducedMotion ? "auto" : "smooth" });
  };

  useEffect(() => {
    if (!playing || held) return;
    const timer = setTimeout(() => {
      const element = track.current;
      if (!element) return;
      element.scrollTo({ left: ((active + 1) % slides.length) * element.clientWidth, behavior: reducedMotion ? "auto" : "smooth" });
    }, INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [active, held, playing, reducedMotion]);

  return (
    <section
      className="wrap home-banner-section"
      aria-roledescription="carrossel"
      aria-label="Destaques"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="home-banner" data-tone={slides[active]?.tone}>
        <div
          className="home-banner-track"
          ref={track}
          onScroll={(event) => setActive(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth))}
        >
          {slides.map((slide, index) => (
            <div
              className="home-slide"
              data-tone={slide.tone}
              key={slide.href}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} de ${slides.length}`}
              inert={index !== active}
            >
              <div className="home-slide-copy">
                <h2>{slide.title}</h2>
                {slide.text.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                <Link className={slide.tone === "dark" ? "button button-gold" : "button primary"} href={slide.href}>
                  {slide.cta} <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
              <div className="home-slide-photo">
                <Image src={slide.image} alt="" fill sizes="(max-width: 640px) 100vw, 40vw" />
              </div>
            </div>
          ))}
        </div>
        <div className="home-banner-controls">
          <button type="button" aria-label={playing ? "Pausar banner" : "Girar banner"} onClick={() => setChoice(!playing)}>
            {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
          </button>
          <button type="button" aria-label="Banner anterior" onClick={() => goTo(active - 1)}>
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <span aria-hidden="true">
            {active + 1}/{slides.length}
          </span>
          <button type="button" aria-label="Próximo banner" onClick={() => goTo(active + 1)}>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
