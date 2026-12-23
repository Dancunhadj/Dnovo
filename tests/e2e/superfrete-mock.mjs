// SuperFrete simulada para os testes E2E: PAC R$ 25,00 e SEDEX R$ 40,00. No sentido inverso (até o CEP do D Novo, 01001000), PAC R$ 18,00.
import { createServer } from "node:http";
createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  if (req.url === "/health") return res.end("{}");
  let body = "";
  req.on("data", (chunk) => { body += chunk; });
  req.on("end", () => res.end(JSON.stringify([
    { id: 1, name: "PAC", price: JSON.parse(body || "{}").to?.postal_code === "01001000" ? 18 : 25, delivery_time: 6, delivery_range: { min: 5, max: 6 }, company: { name: "Correios" }, has_error: false },
    { id: 2, name: "SEDEX", price: 40, delivery_time: 2, delivery_range: { min: 1, max: 2 }, company: { name: "Correios" }, has_error: false },
  ])));
}).listen(Number(process.env.PORT || 3199), "127.0.0.1");
