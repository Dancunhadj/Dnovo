import { expect, it } from "vitest";
import { accountWelcome, newsletterWelcome } from "../../lib/welcome-emails";

it("boas-vindas do cadastro usa o primeiro nome e não fala de newsletter", () => {
  const mail = accountWelcome(" Ana Souza ");
  expect(mail.subject).toBe("Bem-vindo(a) à D Novo");
  expect(mail.text).toContain("Que bom ter você por aqui, Ana.");
  expect(mail.html).toContain("por aqui, Ana.</em>");
  expect(mail.html + mail.text).not.toMatch(/newsletter|inscrição/i);
});

it("escapa o nome digitado pela pessoa no HTML", () => {
  expect(accountWelcome("<b>x</b>").html).not.toContain("<b>");
});

it("newsletter leva o link de descadastro", () => {
  const mail = newsletterWelcome("abc");
  expect(mail.subject).toBe("Bem-vindo(a) à newsletter da D Novo");
  expect(mail.html).toContain("/newsletter/sair?codigo=abc");
  expect(mail.text).toContain("/newsletter/sair?codigo=abc");
});

it("cadastro leva o cupom pessoal de frete grátis com a data de validade", () => {
  const mail = accountWelcome("Ana", { code: "FRETE-ABCD2345", expiresAt: "2026-12-31T23:59:59-03:00" });
  for (const body of [mail.html, mail.text]) {
    expect(body).toContain("FRETE-ABCD2345");
    expect(body).toContain("Vale até 31/12/2026");
  }
  expect(accountWelcome("Ana").html).not.toContain("cupom");
});
