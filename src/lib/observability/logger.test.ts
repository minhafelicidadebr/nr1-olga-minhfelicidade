import { describe, it, expect, beforeEach } from "vitest";
import { redact, incr, metricsSnapshot, resetMetrics } from "./logger";

describe("redact — proteção de segredos/PII", () => {
  it("mascara chaves sensíveis em qualquer profundidade", () => {
    const out = redact({
      user: "ana",
      token: "abc123",
      nested: { password: "x", email: "a@b.com", ok: 1 },
      answers: { demandas: 80 },
    }) as any;
    expect(out.user).toBe("ana");
    expect(out.token).toBe("[REDACTED]");
    expect(out.nested.password).toBe("[REDACTED]");
    expect(out.nested.email).toBe("[REDACTED]");
    expect(out.nested.ok).toBe(1);
    expect(out.answers).toBe("[REDACTED]");
  });

  it("preserva valores não sensíveis e arrays", () => {
    const out = redact({ items: [1, 2, { cnpj: "00" }] }) as any;
    expect(out.items[0]).toBe(1);
    expect(out.items[2].cnpj).toBe("[REDACTED]");
  });

  it("não quebra com valores primitivos/null", () => {
    expect(redact(null)).toBeNull();
    expect(redact(42)).toBe(42);
    expect(redact("hi")).toBe("hi");
  });
});

describe("métricas", () => {
  beforeEach(() => resetMetrics());

  it("incrementa e faz snapshot", () => {
    incr("submit.ok");
    incr("submit.ok");
    incr("submit.fail", 3);
    expect(metricsSnapshot()).toEqual({ "submit.ok": 2, "submit.fail": 3 });
  });
});
