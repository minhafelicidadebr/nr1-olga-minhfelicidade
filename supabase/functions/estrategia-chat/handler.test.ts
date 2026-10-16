import { handleRetiredPublicChat } from "./index.ts";

Deno.test("public chat function is retired without external calls", async () => {
  const response = handleRetiredPublicChat(new Request("https://example.test", { method: "POST" }));
  if (response.status !== 410) throw new Error(`expected 410, received ${response.status}`);
  if ((await response.text()) !== "Este canal público não está disponível.")
    throw new Error("unexpected body");
});
