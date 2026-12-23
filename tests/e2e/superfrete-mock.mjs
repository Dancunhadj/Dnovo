// SuperFrete simulada para os testes E2E: PAC R$ 25,00 e SEDEX R$ 40,00. No sentido inverso (até o CEP do D Novo, 01001000), PAC R$ 18,00.
import { createServer } from "node:http";
const orders = new Map();
createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  let body = "";
  req.on("data", (chunk) => { body += chunk; });
  req.on("end", () => {
    const send = (data, status = 200) => { res.statusCode = status; res.end(JSON.stringify(data)); };
    const input = JSON.parse(body || "{}");
    const path = req.url.replace("/api/v0", "");
    if (path === "/health") return send({});
    if (path === "/user") return send({ firstname: "D Novo", lastname: "Brechó", phone: "11987654321", email: "loja@example.test", document: "52998224725", balance: 500 });
    if (path === "/user/addresses") return send({ data: [{ postal_code: "01001000", address: "Praça da Sé", number: "1", district: "Sé", city: "São Paulo", state: "SP", is_default: true }] });
    if (path === "/cart") { const id = "SF" + (orders.size + 1); orders.set(id, "pending"); return send({ id, price: 18, status: "pending" }); }
    if (path === "/checkout") { const id = input.orders[0]; if (orders.get(id) !== "pending") return send({ message: "Pedido já comprado." }, 409); orders.set(id, "released"); return send({ success: true }); }
    if (path === "/tag/print") return send({ url: "https://etiqueta.superfrete.com/_etiqueta/pdf/" + input.orders[0] + "?format=A4" });
    if (path.startsWith("/order/info/")) { const id = path.split("/").pop(); return send({ id, status: orders.get(id), tracking: orders.get(id) === "released" ? "BR" + Date.now() : "" }); }
    send([
      { id: 1, name: "PAC", price: input.to?.postal_code === "01001000" ? 18 : 25, delivery_time: 6, delivery_range: { min: 5, max: 6 }, company: { name: "Correios" }, has_error: false },
      { id: 2, name: "SEDEX", price: 40, delivery_time: 2, delivery_range: { min: 1, max: 2 }, company: { name: "Correios" }, has_error: false },
    ]);
  });
}).listen(Number(process.env.PORT || 3199), "127.0.0.1");
