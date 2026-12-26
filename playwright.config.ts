import { defineConfig } from "@playwright/test";
const baseURL=process.env.DNOVO_TEST_URL||"http://127.0.0.1:3100";
// O convite da primeira visita já consta como visto; o teste dele começa com o armazenamento vazio.
const storageState={cookies:[],origins:[{origin:new URL(baseURL).origin,localStorage:[{name:"dnovo:boas-vindas",value:String(Date.now())}]}]};
export default defineConfig({
 testDir:"./tests/e2e", workers:1,timeout:60000,
 use:{baseURL,storageState,launchOptions:{executablePath:process.env.DNOVO_CHROMIUM||undefined}},
 webServer:process.env.DNOVO_TEST_URL?undefined:[
  {command:"node tests/e2e/superfrete-mock.mjs",url:"http://127.0.0.1:3199/health",timeout:10000},
  {
  command:"npm run dev -- --port 3100",url:"http://127.0.0.1:3100/api/health",timeout:90000,
  env:{DNOVO_NEXT_DIST:".next-e2e",DNOVO_DATA_DIR:".data/playwright",DNOVO_DEMO:"1",DNOVO_PAYMENT_SANDBOX:"1",DNOVO_WEBHOOK_SECRET:"sandbox-test-secret",
   SUPERFRETE_TOKEN:"e2e",SUPERFRETE_CEP_ORIGEM:"01001000",SUPERFRETE_API_URL:"http://127.0.0.1:3199"},
  },
 ],
});
