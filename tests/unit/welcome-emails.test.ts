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
