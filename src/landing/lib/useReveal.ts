import { useEffect, useRef, useState } from "react";

/**
 * Scroll-triggered reveal.
 *
 * Returns a ref to attach to the element and whether it has entered the
 * viewport. It fires once and disconnects — content never fades back out on
 * scroll-up, which reads as a glitch rather than an effect.
 *
 * Deliberately a hook rather than a wrapper component: several of these sit on
 * grid and flex children where an extra wrapping <div> would break the layout.
 */
export const useReveal = <T extends HTMLElement = HTMLDivElement>() => {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    // Anything already on screen at mount reveals immediately; the observer
    // fires synchronously on observe(), so there is no flash of hidden content.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, visible };
};

/** Transition classes to pair with `useReveal`. */
export const revealClass = (visible: boolean) =>
  `transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
    visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
  }`;
