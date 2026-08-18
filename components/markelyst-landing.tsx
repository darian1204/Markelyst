"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import styles from "./markelyst-landing.module.css";

const demoSentence = "2 kg de carne, 3 l de leche, pan blanco";

const demoProducts = [
  { category: "Carnes", name: "Carne", quantity: "2 kg", tone: "terracotta" },
  { category: "Lácteos", name: "Leche", quantity: "3 l", tone: "green" },
  { category: "Panadería", name: "Pan blanco", quantity: "1 pza", tone: "gold" },
] as const;

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return reduced;
}

function Demo() {
  const reducedMotion = useReducedMotion();
  const demoRef = useRef<HTMLDivElement>(null);
  const [typedText, setTypedText] = useState("");
  const [visibleProducts, setVisibleProducts] = useState(0);
  const [complete, setComplete] = useState(false);
  const [typing, setTyping] = useState(false);
  const [started, setStarted] = useState(false);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    const node = demoRef.current;
    if (!node) return;
    let finished = false;
    let observer: IntersectionObserver | null = null;
    let frame = 0;

    const cleanup = () => {
      observer?.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", checkVisibility);
      window.removeEventListener("resize", checkVisibility);
    };

    const start = () => {
      if (finished) return;
      finished = true;
      setStarted(true);
      cleanup();
    };

    function checkVisibility() {
      const rect = node!.getBoundingClientRect();
      const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
      if (visibleHeight >= Math.min(rect.height * 0.35, window.innerHeight * 0.6)) start();
    }

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) start();
      }, { threshold: 0.35, rootMargin: "0px 0px -8%" });
      observer.observe(node);
    }

    window.addEventListener("scroll", checkVisibility, { passive: true });
    window.addEventListener("resize", checkVisibility);
    frame = window.requestAnimationFrame(checkVisibility);
    return cleanup;
  }, [reducedMotion]);

  useEffect(() => {
    const timers: number[] = [];
    const later = (delay: number, task: () => void) => {
      timers.push(window.setTimeout(task, delay));
    };

    if (reducedMotion) {
      setTypedText(demoSentence);
      setVisibleProducts(demoProducts.length);
      setComplete(true);
      setTyping(false);
      return;
    }

    if (!started) return;

    setTypedText("");
    setVisibleProducts(0);
    setComplete(false);
    setTyping(false);

    const typingStart = run > 0 ? 160 : 240;
    const characterDelay = 36;
    later(typingStart, () => setTyping(true));
    for (let index = 1; index <= demoSentence.length; index += 1) {
      later(typingStart + index * characterDelay, () => setTypedText(demoSentence.slice(0, index)));
    }

    const typingEnd = typingStart + demoSentence.length * characterDelay;
    later(typingEnd, () => setTyping(false));
    demoProducts.forEach((_, index) => {
      later(typingEnd + 300 + index * 360, () => setVisibleProducts(index + 1));
    });
    later(typingEnd + 1450, () => setComplete(true));

    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [reducedMotion, run, started]);

  return (
    <div className={styles.demoFrame} aria-label="Demostración de cómo Markelyst organiza una frase" ref={demoRef}>
      <div className={styles.demoTopbar}>
        <div>
          <span className={styles.demoLabel}>Mandado de la semana</span>
          <strong className={styles.pendingCount} key={visibleProducts}>
            {visibleProducts} {visibleProducts === 1 ? "pendiente" : "pendientes"}
          </strong>
        </div>
        <span className={styles.demoAvatar} aria-hidden="true">DM</span>
      </div>

      <div className={styles.demoInput}>
        <span className={styles.demoPrompt}>¿Qué falta en casa?</span>
        <span className={styles.typedLine}>
          {typedText || "\u00a0"}
          {typing && !reducedMotion && <span className={styles.cursor} aria-hidden="true" />}
        </span>
      </div>

      <div className={styles.productList}>
        {demoProducts.map((product, index) => (
          <div
            className={styles.productGroup}
            data-visible={index < visibleProducts}
            key={product.name}
          >
            <span className={styles.categoryName}>{product.category}</span>
            <div className={styles.productRow}>
              <span className={styles.productCheck} data-tone={product.tone} aria-hidden="true">
                {index < visibleProducts && <Check size={14} strokeWidth={2.4} />}
              </span>
              <span>{product.name}</span>
              <span className={styles.quantity}>{product.quantity}</span>
            </div>
          </div>
        ))}
      </div>

      <div className={styles.demoResult} data-visible={complete} aria-live="polite">
        <span className={styles.resultMark}><Check size={15} strokeWidth={2.5} /></span>
        <span>Tu casa ya está organizada.</span>
      </div>

      {!reducedMotion && complete && (
        <button
          className={styles.replay}
          type="button"
          onClick={() => setRun((current) => current + 1)}
          aria-label="Repetir demostración"
        >
          <RotateCcw size={15} />
          Repetir
        </button>
      )}
    </div>
  );
}

export function MarkelystLanding() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const transitionTimer = useRef<number | null>(null);
  const [enteringApp, setEnteringApp] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const elements = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));

    root.classList.add(styles.motionReady);
    if (reducedMotion || !("IntersectionObserver" in window)) {
      const frame = window.requestAnimationFrame(() => {
        elements.forEach((element) => element.setAttribute("data-revealed", "true"));
      });
      return () => window.cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.setAttribute("data-revealed", "true");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.16, rootMargin: "0px 0px -6%" });

    elements.forEach((element) => observer.observe(element));
    const revealVisible = () => {
      elements.forEach((element) => {
        if (element.hasAttribute("data-revealed")) return;
        const rect = element.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.94 && rect.bottom >= 0) {
          element.setAttribute("data-revealed", "true");
          observer.unobserve(element);
        }
      });
    };
    const frame = window.requestAnimationFrame(revealVisible);
    window.addEventListener("scroll", revealVisible, { passive: true });
    window.addEventListener("resize", revealVisible);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", revealVisible);
      window.removeEventListener("resize", revealVisible);
    };
  }, [reducedMotion]);

  useEffect(() => () => {
    if (transitionTimer.current) window.clearTimeout(transitionTimer.current);
  }, []);

  function enterProduct(event: MouseEvent<HTMLAnchorElement>) {
    if (reducedMotion || enteringApp) return;
    event.preventDefault();
    setEnteringApp(true);
    transitionTimer.current = window.setTimeout(() => router.push("/login"), 430);
  }

  return (
    <main className={styles.landing} data-entering={enteringApp} ref={rootRef}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Markelyst, inicio">
          <Image src="/markelyst-logo.png" alt="" width={44} height={44} priority />
          <span>Markelyst</span>
        </Link>
        <nav className={styles.nav} aria-label="Navegación principal">
          <a href="#como-funciona">Cómo funciona</a>
          <Link className={styles.headerCta} href="/login" onClick={enterProduct}>Entrar</Link>
        </nav>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>La casa, en orden</p>
          <h1>Dilo como lo dirías <em>en casa.</em></h1>
          <p className={styles.heroText}>
            Markelyst convierte una frase cotidiana en una lista clara, compartida y lista para usar. Sin llenar campos. Sin ordenar dos veces.
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryCta} href="/login" onClick={enterProduct}>
              Organiza tu casa <ArrowRight size={18} />
            </Link>
            <a className={styles.textLink} href="#demo">Ver cómo funciona <span aria-hidden="true">↓</span></a>
          </div>
        </div>
        <div className={styles.heroMark} aria-hidden="true">
          <span className={styles.heroMarkRule}>Un sistema simple para lo cotidiano</span>
          <Image src="/markelyst-logo.png" alt="" width={184} height={184} priority />
        </div>
      </section>

      <section className={styles.demoSection} id="demo">
        <div className={styles.sectionIntro} data-reveal>
          <p className={styles.eyebrow}>Del pensamiento a la lista</p>
          <h2>Una frase. Todo en su lugar.</h2>
          <p>Escribe lo que necesitas como venga a tu cabeza. Markelyst reconoce cada producto, su cantidad y dónde encontrarlo.</p>
        </div>
        <div className={styles.demoReveal} data-reveal>
          <Demo />
        </div>
      </section>

      <section className={styles.how} id="como-funciona">
        <div className={styles.howHeading} data-reveal>
          <p className={styles.eyebrow}>Cómo funciona</p>
          <h2>Organizar la casa no debería sentirse como trabajo.</h2>
        </div>
        <ol className={styles.steps}>
          <li data-reveal>
            <span>01</span>
            <div><h3>Tú lo dices.</h3><p>“Carne, leche y pan”. Una frase basta; no hace falta aprender otra forma de escribir.</p></div>
          </li>
          <li data-reveal>
            <span>02</span>
            <div><h3>Markelyst lo entiende.</h3><p>Separa productos, conserva cantidades y los acomoda en categorías útiles.</p></div>
          </li>
          <li data-reveal>
            <span>03</span>
            <div><h3>La casa se coordina.</h3><p>La misma lista, clara para todos. Menos mensajes repetidos y menos cosas olvidadas.</p></div>
          </li>
        </ol>
      </section>

      <section className={styles.editorialSplit} data-reveal>
        <div className={styles.editorialStatement}>
          <p className={styles.eyebrow}>Pensada para la vida real</p>
          <h2>Menos campos.<br />Más casa.</h2>
        </div>
        <div className={styles.principles}>
          <p>Una herramienta doméstica debe quitar ruido, no agregarlo. Markelyst mantiene lo importante a la vista y lo demás fuera del camino.</p>
          <ul>
            <li><Check size={17} /> Una lista compartida y siempre actual</li>
            <li><Check size={17} /> Categorías que siguen el recorrido del súper</li>
            <li><Check size={17} /> Historial para recordar lo de cada semana</li>
          </ul>
        </div>
      </section>

      <section className={styles.finalCta} data-reveal>
        <p className={styles.eyebrow}>Empieza con una frase</p>
        <h2>La próxima compra puede sentirse mucho más ligera.</h2>
        <Link className={styles.finalButton} href="/login" onClick={enterProduct}>
          Organiza tu casa <ArrowRight size={19} />
        </Link>
      </section>

      <footer className={styles.footer}>
        <div className={styles.brand}>
          <Image src="/markelyst-logo.png" alt="" width={34} height={34} />
          <span>Markelyst</span>
        </div>
        <p>Lo cotidiano, un poco más claro.</p>
        <span>© {new Date().getFullYear()}</span>
      </footer>

      <div className={styles.transitionScreen} data-visible={enteringApp} aria-hidden={!enteringApp}>
        <Image src="/markelyst-logo.png" alt="" width={82} height={82} />
        <span>Entrando a Markelyst</span>
      </div>
    </main>
  );
}
