import { randomBytes, scryptSync } from "node:crypto";
export async function seed(db) {
  const roles = ["cliente","avaliador","estoque","comercial","financeiro","atendimento","admin","superadmin","comprador"];
  for (const role of roles) {
    const salt = randomBytes(16).toString("hex");
    const password = salt + ":" + scryptSync("DnovoLocal2026!", salt, 64).toString("hex");
    await db.query("INSERT INTO users (email,name,password,role) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING",
      [role + "@demo.dnovo.test", role === "cliente" ? "Marina Costa" : role === "comprador" ? "Ana Lima" : role[0].toUpperCase()+role.slice(1), password, role === "comprador" ? "cliente" : role]);
  }
  const owner = (await db.query("SELECT id FROM users WHERE email='cliente@demo.dnovo.test'")).rows[0].id;
  const data = [
    ["Trench coat clássico","Roupas","Bege","M",68000,0,"Casacos e jaquetas","Feminino"],["Bolsa de couro estruturada","Bolsas","Marrom","Único",89000,1,"Bolsa de ombro","Feminino"],
    ["Blazer de linho natural","Roupas","Off-white","P",42000,2,"Blazers e alfaiataria","Masculino"],["Mocassim em couro","Calçados","Marrom","37",36000,3,"Mocassins e loafers","Masculino"],
    ["Cinto de couro","Acessórios","Marrom","M",14000,null,"Cintos","Unissex"],["Lenço texturizado","Acessórios","Oliva","Único",12000,null,"Lenços e echarpes","Feminino"],
  ];
  const brands = ["Acervo 01", "Acervo 02", "Acervo 03"];
  const finishes = ["Excelente","Muito bom","Bom"];
  for (let i=0;i<30;i++) {
    const [name,category,color,size,price,picture,item,gender] = data[i%data.length];
    const mode = i%2 ? "consigned" : "own";
    const value = price + Math.floor(i/6)*1500;
    await db.query(`INSERT INTO products (slug,sku,owner_id,name,brand,category,size,color,material,condition,description,image,initial_price,price,floor,cost,mode,curve,status,published_at,featured,demo,item,gender,age_group)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,now()-make_interval(days=>$20),$21,true,$22,$23,'Adulto') ON CONFLICT DO NOTHING`,
      ["acervo-"+(i+1),"DN-DEMO-"+(i+1),mode==="consigned"?owner:null,
      name+(i>=6?" · edição "+(Math.floor(i/6)+1):""),brands[Math.floor(i/6)%3],category,size,color,picture===2?"Linho":picture===1||picture===3?"Couro":"Não informado",
      finishes[Math.floor(i/6)%3],"Peça de demonstração do acervo D Novo. Imagem meramente ilustrativa.",
      picture===null?null:"/images/piece-"+picture+".webp",value,i<18?value:Math.round(value*0.85),Math.round(value*0.7),mode==="own"?Math.round(value*0.3):0,mode,
      JSON.stringify([0,500,1000,1500,2000,mode==="own"?3000:2500]),i>=28?"sold":"available",i<6?i:i*7,i<4,item,gender]);
  }
}
