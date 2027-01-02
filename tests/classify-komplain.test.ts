import { describe, expect, it } from "vitest";
import { classifyIncoming } from "../src/lib/classify";

describe("klasifikasi intent komplain", () => {
  it("pesan komplain berintent komplain + label", () => {
    const hasil = classifyIncoming("saya mau komplain soal syarat agen Cakra");
    expect(hasil.intent).toBe("komplain");
    expect(hasil.labels).toContain("komplain");
  });

  it("keluhan kecewa juga komplain", () => {
    expect(classifyIncoming("kecewa sekali dengan pelayanannya").intent).toBe("komplain");
  });

  it("pertanyaan agen biasa bukan komplain", () => {
    const hasil = classifyIncoming("Halo, info syarat jadi agen area Malang (Ref: IG)");
    expect(hasil.intent).toBe("siap_mitra");
    expect(hasil.labels).not.toContain("komplain");
  });

  it("tanya produk bukan komplain", () => {
    expect(classifyIncoming("Harga ON Bold berapa?").intent).toBe("tanya_produk");
  });
});
