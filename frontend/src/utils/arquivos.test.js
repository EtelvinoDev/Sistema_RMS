import { afterEach, describe, expect, it, vi } from "vitest";
import { salvarArquivo } from "./arquivos.js";

describe("salvarArquivo", () => {
  afterEach(() => vi.useRealTimers());

  it("cria um link temporário com o nome do arquivo, clica nele e libera o endereço", () => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => "blob:teste");
    URL.revokeObjectURL = vi.fn();
    const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      expect(this.download).toBe("relatorio.pdf");
      expect(this.href).toBe("blob:teste");
    });
    salvarArquivo(new Blob(["x"]), "relatorio.pdf");
    expect(clique).toHaveBeenCalledTimes(1);
    expect(document.querySelector("a[download]")).toBeNull();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:teste");
  });
});
