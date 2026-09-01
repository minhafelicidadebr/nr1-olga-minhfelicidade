import { useEffect, useState } from "react";

/** Contagem regressiva até a data-alvo (fiscalização plena NR-1 psicossocial). */
export function useCountdown(target: string) {
  const [left, setLeft] = useState<{ d: number; h: number; m: number; s: number } | null>(null);

  useEffect(() => {
    const end = new Date(target).getTime();
    const tick = () => {
      const diff = Math.max(0, end - Date.now());
      setLeft({
        d: Math.floor(diff / 86_400_000),
        h: Math.floor((diff / 3_600_000) % 24),
        m: Math.floor((diff / 60_000) % 60),
        s: Math.floor((diff / 1000) % 60),
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target]);

  return left;
}

/** Tempo decorrido desde a data de referência (obrigação já em vigor). */
export function useElapsedSince(target: string) {
  const [since, setSince] = useState<{ d: number; h: number; m: number; s: number } | null>(null);

  useEffect(() => {
    const start = new Date(target).getTime();
    const tick = () => {
      const diff = Math.max(0, Date.now() - start);
      setSince({
        d: Math.floor(diff / 86_400_000),
        h: Math.floor((diff / 3_600_000) % 24),
        m: Math.floor((diff / 60_000) % 60),
        s: Math.floor((diff / 1000) % 60),
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target]);

  return since;
}
