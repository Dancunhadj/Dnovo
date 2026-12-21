import { defineConfig } from "@playwright/test";
export default defineConfig({
 testDir:"./tests/e2e", workers:1,timeout:60000,
 use:{baseURL:process.env.DNOVO_TEST_URL||"http://127.0.0.1:3100",launchOptions:{executablePath:process.env.DNOVO_CHROMIUM||undefined}},
 webServer:process.env.DNOVO_TEST_URL?undefined:[
  {command:"node tests/e2e/superfrete-mock.mjs",url:"http://127.0.0.1:3199/health",timeout:10000},
  {
  command:"npm run dev -- --port 3100",url:"http://127.0.0.1:3100/api/health",timeout:90000,
  env:{DNOVO_NEXT_DIST:".next-e2e",DNOVO_DATA_DIR:".data/playwright",DNOVO_DEMO:"1",DNOVO_PAYMENT_SANDBOX:"1",DNOVO_WEBHOOK_SECRET:"sandbox-test-secret",
   SUPERFRETE_TOKEN:"e2e",SUPERFRETE_CEP_ORIGEM:"01001000",SUPERFRETE_API_URL:"http://127.0.0.1:3199"},
  },
 ],
});
