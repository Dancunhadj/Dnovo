/** E-mails de boas-vindas (cadastro e newsletter), com o mesmo visual e conteúdo próprio. Tabelas e estilos embutidos: é o que os leitores de e-mail aceitam. */
const sans = "font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;";
const serif = "font-family:'Playfair Display',Georgia,'Times New Roman',serif;";
const categories = [["Roupas", "roupas"], ["Bolsas", "bolsas"], ["Calçados", "calcados"], ["Acessórios", "acessorios"]];

type Message = { subject: string; preview: string; greeting: string; intro: string; reason: string; button: [string, string]; steps?: [string, string, string][]; unsubscribeUrl?: string; coupon?: WelcomeCoupon };
type WelcomeCoupon = { code: string; expiresAt: string };

const siteUrl = () => (process.env.DNOVO_SITE_URL?.trim() || "https://dnovo.com.br").replace(/\/+$/, "");
const couponTerms = (coupon: WelcomeCoupon) => `Digite o código ao finalizar a compra. Vale até ${new Date(coupon.expiresAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}, só na sua primeira compra e na sua conta. O envio vai pela transportadora mais barata.`;
const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Depois de criar a conta. */
export function accountWelcome(name: string, coupon?: WelcomeCoupon) {
  return build({
    subject: "Bem-vindo(a) à D Novo",
    preview: coupon ? "Sua conta foi criada e você ganhou frete grátis." : "Sua conta foi criada. Conheça as peças do nosso acervo.",
    coupon,
    greeting: `por aqui, ${name.trim().split(/\s+/)[0]}.`,
    intro: coupon ? "Sua conta está pronta. Para começar, o frete da sua primeira compra é por nossa conta." : "Sua conta está pronta. Veja por onde começar:",
    button: ["Acessar minha conta", "/conta"],
    steps: [
      ["Garimpe peças únicas", "Roupas, bolsas, calçados e acessórios selecionados pela nossa curadoria.", "/comprar"],
      ["Conte o seu estilo", "Preencha tamanhos e marcas preferidas na sua ficha.", "/meus-dados"],
      ["Venda o que já não usa", "Envie as fotos da peça e escolha entre dinheiro ou DNovoCoin.", "/cadastrar-peca"],
    ],
    reason: "Você recebeu este e-mail porque criou uma conta na D Novo.",
  });
}

/** Depois de se inscrever na newsletter. */
export function newsletterWelcome(token: string) {
  return build({
    subject: "Bem-vindo(a) à newsletter da D Novo",
    preview: "Sua inscrição está confirmada. Conheça as peças do nosso acervo.",
    greeting: "por aqui.",
    intro: "Sua inscrição está confirmada. Você vai receber em primeira mão as novidades da curadoria e seleções especiais do nosso brechó premium.",
    button: ["Explorar a loja", "/comprar"],
    reason: "Você recebeu este e-mail porque se inscreveu na newsletter da D Novo.",
    unsubscribeUrl: `${siteUrl()}/newsletter/sair?codigo=${token}`,
  });
}

function build(message: Message) {
  return { subject: message.subject, text: plain(message, siteUrl()), html: html(message, siteUrl()) };
}

function plain(message: Message, siteUrl: string) {
  return [
    `Que bom ter você ${message.greeting}`,
    "",
    message.intro,
    "",
    ...(message.coupon ? [`Seu cupom de frete grátis: ${message.coupon.code}`, couponTerms(message.coupon), ""] : []),
    ...(message.steps
      ? message.steps.map(([title, detail, path]) => `• ${title}: ${detail} ${siteUrl}${path}`)
      : [`Conheça as peças disponíveis: ${siteUrl}/comprar`, `Tem peças que já não usa? Venda na D Novo: ${siteUrl}/venda`]),
    "",
    "Equipe D Novo",
    "",
    message.reason,
    ...(message.unsubscribeUrl ? [`Não quer mais receber? Cancele a inscrição: ${message.unsubscribeUrl}`] : []),
  ].join("\n");
}

function html(message: Message, siteUrl: string) {
  const image = `${siteUrl}/images/email`;
  const button = (href: string, label: string, background: string, color: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td bgcolor="${background}" style="border-radius:999px;"><a href="${href}" style="display:inline-block;padding:15px 34px;${sans}font-size:15px;font-weight:600;color:${color};text-decoration:none;">${label}</a></td></tr></table>`;
  const tiles = categories.map(([label, slug]) =>
    `<td width="25%" align="center" valign="top" style="padding:0 5px;"><a href="${siteUrl}/${slug}" style="${sans}font-size:13px;font-weight:600;color:#262520;text-decoration:none;"><img src="${image}/${slug}.jpg" width="122" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:10px;"><span style="display:block;padding-top:10px;">${label}</span></a></td>`).join("");
  const cta = button(siteUrl + message.button[1], message.button[0], "#53604b", "#ffffff");
  const shop = `<tr><td style="padding:0 19px 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${tiles}</tr></table></td></tr>
<tr><td align="center" bgcolor="#2d3429" style="padding:38px 32px;">
<h2 style="margin:0;${serif}font-size:25px;line-height:1.3;font-weight:400;color:#fcfaf6;">Tem peças que você já não usa?</h2>
<p style="margin:12px 0 24px;${sans}font-size:15px;line-height:1.65;color:#ddd5c7;">Venda na D Novo e receba em dinheiro ou em crédito para renovar o guarda-roupa.</p>
${button(`${siteUrl}/venda`, "Vender minhas peças", "#cba168", "#262520")}
</td></tr>`;
  const coupon = message.coupon ? `<tr><td style="padding:0 32px 36px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f1e9" style="border:1px dashed #cba168;border-radius:12px;"><tr><td align="center" style="padding:26px 22px;">
<p style="margin:0;${serif}font-size:23px;line-height:1.3;color:#262520;">Seu cupom de frete grátis</p>
<p style="margin:14px 0;${sans}font-size:22px;line-height:1.3;font-weight:700;letter-spacing:1px;color:#53604b;white-space:nowrap;">${message.coupon.code}</p>
<p style="margin:0;${sans}font-size:14px;line-height:1.6;color:#4d473e;">${couponTerms(message.coupon)}</p>
</td></tr></table></td></tr>` : "";
  const steps = (message.steps ?? []).map(([title, detail, path], i) => `<tr><td style="padding:0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #ddd5c7;"><tr>
<td width="52" valign="top" style="padding:20px 0;${serif}font-size:28px;line-height:1.2;color:#cba168;">${i + 1}</td>
<td valign="top" style="padding:20px 0;${sans}font-size:15px;line-height:1.6;color:#4d473e;"><a href="${siteUrl}${path}" style="${serif}font-size:20px;line-height:1.35;color:#262520;text-decoration:none;">${title}</a><br>${detail}</td>
</tr></table></td></tr>`).join("\n") + `
<tr><td align="center" style="padding:16px 32px 44px;">${cta}</td></tr>
<tr><td bgcolor="#2d3429" height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${message.subject}</title>
</head>
<body style="margin:0;padding:0;background:#f5f1e9;">
<div style="display:none;max-height:0;overflow:hidden;">${message.preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f1e9">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fcfaf6" style="max-width:600px;border:1px solid #ddd5c7;border-radius:16px;overflow:hidden;">
<tr><td align="center" style="padding:26px 24px 22px;"><a href="${siteUrl}" style="${serif}font-size:30px;line-height:1.2;color:#262520;text-decoration:none;">D Novo<span style="color:#cba168;">.</span></a></td></tr>
<tr><td><a href="${siteUrl}/comprar"><img src="${image}/capa.jpg" width="600" alt="Mulher com casaco e bolsa de couro diante de uma parede clara" style="display:block;width:100%;height:auto;border:0;"></a></td></tr>
<tr><td align="center" style="padding:40px 32px ${message.steps ? 0 : 36}px;">
<h1 style="margin:0;${serif}font-size:34px;line-height:1.2;font-weight:400;color:#262520;">Que bom ter você <em style="color:#53604b;">${escape(message.greeting)}</em></h1>
<p style="margin:18px 0 28px;${sans}font-size:16px;line-height:1.65;color:#4d473e;">${message.intro}</p>
${message.steps ? "" : cta}
</td></tr>
${coupon}
${message.steps ? steps : shop}
<tr><td align="center" style="padding:26px 28px 30px;${sans}font-size:13px;line-height:1.7;color:#4d473e;">
<a href="${siteUrl}" style="color:#4d473e;">dnovo.com.br</a> &nbsp;·&nbsp; <a href="https://www.instagram.com/dnovo.premium/" style="color:#4d473e;">@dnovo.premium</a><br>
${message.reason}${message.unsubscribeUrl ? `<br>
<a href="${message.unsubscribeUrl}" style="color:#4d473e;">Cancelar inscrição</a>` : ""}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
