import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { serializarPlano } from "../src/dados/formato";

describe("formato canônico de data/plano.json", () => {
  it("o arquivo é exatamente a saída de serializarPlano (JSON com 2 espaços e linha final)", () => {
    const txt = readFileSync("data/plano.json", "utf8");
    expect(txt).toBe(serializarPlano(JSON.parse(txt)));
  });
});
