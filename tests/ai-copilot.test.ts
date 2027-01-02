import { describe, expect, it } from "vitest";
import { parseCopilotOutput } from "../src/lib/ai-copilot";

describe("parseCopilotOutput", () => {
  it("JSON polos valid", () => {
    const hasil = parseCopilotOutput('{"reply":"Halo Kak, ada yang bisa kami bantu?","shouldEscalate":false}');
    expect(hasil).toEqual({ reply: "Halo Kak, ada yang bisa kami bantu?", shouldEscalate: false });
  });

  it("fence markdown ditoleransi", () => {
    const hasil = parseCopilotOutput('```json\n{"reply":"Siap Kak.","shouldEscalate":true}\n```');
    expect(hasil?.shouldEscalate).toBe(true);
  });

  it("bukan JSON -> null", () => {
    expect(parseCopilotOutput("halo biasa saja")).toBeNull();
  });

  it("reply kosong -> null", () => {
    expect(parseCopilotOutput('{"reply":"  ","shouldEscalate":false}')).toBeNull();
  });
});
