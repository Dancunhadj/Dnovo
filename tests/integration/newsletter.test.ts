import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { database, rows } from "../../lib/db";
import { listSubscribers, subscribeEmail, unsubscribeToken } from "../../lib/newsletter";
import { NEWSLETTER_TOKEN_SQL } from "../../lib/newsletter-sql";

let directory: string;
beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "dnovo-newsletter-"));
  process.env.DNOVO_DATA_DIR = directory;
  process.env.DNOVO_DEMO = "0";
});
afterAll(async () => {
  await (await database()).close();
  await rm(directory, { recursive: true, force: true });
});

it("só devolve código (e portanto só dá boas-vindas) em inscrição nova", async () => {
  expect(await subscribeEmail("a@example.test")).toMatch(/^[0-9a-f-]{36}$/);
  expect(await subscribeEmail("a@example.test")).toBeUndefined();
});

it("cancela apenas a inscrição do código e permite voltar", async () => {
  const token = (await subscribeEmail("b@example.test"))!;
  await unsubscribeToken(token);
  expect((await listSubscribers()).map((s) => s.email)).toEqual(["a@example.test"]);
  expect(await subscribeEmail("b@example.test")).toBeTruthy();
});

it("inscrições antigas ganham código próprio na migração, que pode repetir", async () => {
  await rows("ALTER TABLE newsletter DROP COLUMN token");
  await rows(NEWSLETTER_TOKEN_SQL);
  await rows(NEWSLETTER_TOKEN_SQL);
  const tokens = await rows<{ token: string }>("SELECT token FROM newsletter");
  expect(new Set(tokens.map((t) => t.token)).size).toBe(2);
});
