// Teste de sincronização entre DOIS aparelhos com uma nuvem simulada (sem Supabase real).
// Reproduz a perda de dados: um aparelho desatualizado grava por cima do outro. Nada pode sumir.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE_URL || "http://localhost:3000";
const KEY = "sb-vcpnnlfakhlfshxcoxsu-auth-token";
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "teste@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const session = { access_token: "teste", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "teste", user: USER };

const cloud = { row: null, history: [] };
const results = [];
const check = (name, ok, extra = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra && !ok ? `  (${extra})` : ""}`);
};

const browser = await chromium.launch();
async function device(name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" });
  await ctx.route(/supabase\.co\/rest\/v1\/app_state(\?|$)/, async (r) => {
    const req = r.request();
    if (req.method() === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cloud.row ? [cloud.row] : []) });
    if (req.method() === "POST") {
      const b = JSON.parse(req.postData() || "{}");
      if (cloud.row) cloud.history.push(cloud.row);
      cloud.row = Array.isArray(b) ? b[0] : b;
      return r.fulfill({ status: 201, body: "" });
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  await ctx.route(/supabase\.co\/(functions\/v1|rest\/v1\/(push_subscriptions|rpc))/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.route(/supabase\.co\/auth\/v1\//, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(USER) }));
  await ctx.addInitScript(([k, v]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, v);
  }, [KEY, JSON.stringify(session)]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`[${name}] erro:`, e.message));
  return { ctx, page };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const cloudData = () => cloud.row?.data ?? {};

try {
  // Aparelho A: configura o app e manda para a nuvem
  const A = await device("A");
  await A.page.goto(`${BASE}/`);
  await A.page.getByRole("link", { name: /Começar/ }).click();
  await A.page.getByRole("button", { name: /Finalizar configuração/ }).click();
  await A.page.waitForURL(/hoje/);
  await wait(3500);
  check("Aparelho A enviou os dados para a nuvem", Boolean(cloud.row));

  // Aparelho B: primeiro login → pega a versão da nuvem
  const B = await device("B");
  await B.page.goto(`${BASE}/`);
  await wait(3000); // com login, B já recebe os dados da nuvem
  await B.page.goto(`${BASE}/hoje`);
  await B.page.getByRole("heading", { name: /Daylerson/ }).waitFor();
  check("Aparelho B (primeiro login) recebeu os dados da nuvem", true);
  await wait(1500);

  // A registra um culto (B continua aberto, desatualizado)
  await A.page.goto(`${BASE}/igreja`);
  await A.page.getByRole("button", { name: "Registrar culto" }).click();
  await A.page.getByRole("dialog").getByPlaceholder("Ex.: A fé que vence").fill("Culto do aparelho A");
  await A.page.getByRole("dialog").getByRole("button", { name: /Registrar culto/ }).click();
  await wait(3500);
  check("Culto do aparelho A chegou à nuvem", (cloudData().life?.services ?? []).some((x) => x.theme === "Culto do aparelho A"));
  // B, parado na tela Hoje, recebe sozinho o culto do A (sem ninguém tocar em nada)
  let bGot = false;
  for (let i = 0; i < 45 && !bGot; i++) {
    await wait(1000);
    bGot = await B.page.evaluate(() => JSON.parse(localStorage.getItem("norte:v1")).life.services.some((x) => x.theme === "Culto do aparelho A"));
  }
  check("Aparelho B recebe sozinho o que o A gravou (sem tocar em nada)", bGot);

  // B (sem recarregar, com dados antigos) registra um exercício e grava
  await B.page.evaluate(() => history.pushState({}, "", location.href));
  await B.page.getByRole("link", { name: /Registro de hoje/ }).click();
  await B.page.getByRole("button", { name: "Registrar exercício" }).click();
  await B.page.getByRole("dialog").getByLabel("Quanto tempo (min)").fill("33");
  await B.page.getByRole("dialog").getByRole("button", { name: "Registrar exercício" }).click();
  await wait(4000);
  const d1 = cloudData();
  check(
    "Aparelho desatualizado NÃO apaga o culto do outro (juntou as duas versões)",
    (d1.life?.services ?? []).some((x) => x.theme === "Culto do aparelho A") && (d1.life?.exercises ?? []).some((x) => x.minutes === 33),
    JSON.stringify({ cultos: d1.life?.services?.length, exercicios: d1.life?.exercises?.length }),
  );
  check(
    "O aparelho B passou a mostrar o culto do A",
    await B.page.evaluate(() => JSON.parse(localStorage.getItem("norte:v1")).life.services.some((x) => x.theme === "Culto do aparelho A")),
  );
  check("Cópia automática guardada antes de juntar", await B.page.evaluate(() => JSON.parse(localStorage.getItem("norte:snapshots") || "[]").length > 0));

  // Exclusão de propósito em A continua valendo depois de juntar com B
  await A.page.goto(`${BASE}/igreja`);
  await wait(1500);
  await A.page.getByRole("button", { name: /^Apagar o culto de/ }).first().click();
  await A.page.getByRole("dialog").getByRole("button", { name: "Apagar" }).click();
  await wait(3500);
  await B.page.goto(`${BASE}/registro`);
  await B.page.getByRole("button", { name: "Somar 15 minutos com Bia" }).click();
  await wait(4000);
  const d2 = cloudData();
  check("Exclusão feita de propósito continua valendo", (d2.life?.services ?? []).length === 0 && (d2.life?.familyTime ?? []).length === 1 && (d2.life?.exercises ?? []).length === 1, JSON.stringify(d2.life && { s: d2.life.services.length, f: d2.life.familyTime.length, e: d2.life.exercises.length }));

  // Recuperar de uma cópia (traz de volta o culto apagado sem apagar o resto)
  await A.page.goto(`${BASE}/conta`);
  await A.page.getByRole("button", { name: "Ver cópias guardadas" }).click();
  const anyCopy = A.page.getByRole("button", { name: "Recuperar", exact: true }).first();
  await anyCopy.waitFor({ timeout: 5000 });
  check("Recuperar dados: lista as cópias deste aparelho", (await A.page.locator(".copy-row").count()) > 0);
  // Recupera de uma cópia que tinha o culto (de qualquer um dos aparelhos)
  let recovered = false;
  for (const dev of [A, B]) {
    if (dev === B) {
      await B.page.goto(`${BASE}/conta`);
      await B.page.getByRole("button", { name: "Ver cópias guardadas" }).click();
      await wait(800);
    }
    const row = dev.page.locator(".copy-row", { hasText: /\b1 cultos\b/ }).first();
    if (!(await row.count())) continue;
    await row.getByRole("button", { name: "Recuperar" }).click();
    await dev.page.getByRole("dialog").getByRole("button", { name: "Recuperar" }).click();
    await wait(4000);
    const d3 = cloudData();
    recovered = (d3.life?.services ?? []).some((x) => x.theme === "Culto do aparelho A") && (d3.life?.exercises ?? []).length === 1 && (d3.life?.familyTime ?? []).length === 1;
    break;
  }
  check("Recuperar dados: o culto volta e nada do resto se perde (e vai para a nuvem)", recovered);
} catch (e) {
  check("Execução do teste", false, String(e.message).split("\n")[0]);
} finally {
  await browser.close();
}
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} verificações passaram.`);
process.exit(failed ? 1 : 0);
