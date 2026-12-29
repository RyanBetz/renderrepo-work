import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { initialize, open } from "../dist/storage.js";

async function startHttp(home, port, leaseSeconds) {
  initialize(home);
  open(home, true).close();
  const child = spawn(process.execPath, ["dist/main.js", "http"], {
    env: { ...process.env, RR_HOME: home, RR_PORT: String(port), RR_LEASE_SECONDS: String(leaseSeconds) },
    stdio: ["ignore", "ignore", "pipe"]
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("HTTP start timeout")), 8000);
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", chunk => {
      if (String(chunk).includes("listening")) { clearTimeout(timer); resolve(); }
    });
    child.on("exit", code => { clearTimeout(timer); reject(Error("HTTP exited " + code)); });
  });
  return child;
}

async function api(origin, token, action, args = {}) {
  const reply = await fetch(origin + "/v1", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action, args })
  });
  const body = await reply.json();
  if (body.error) throw Error(action + " " + body.error.code);
  return body.data;
}

const home = mkdtempSync(join(tmpdir(), "rr-browser-"));
const port = 4318;
const child = await startHttp(home, port, 1800);

const executablePath = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].find(path => path && existsSync(path));
if (!executablePath) throw Error("Chrome not found. Set CHROME_PATH.");
const browser = await chromium.launch({ executablePath, headless: true });
const origin = "http://127.0.0.1:" + port;
const reviewer = readFileSync(join(home, "reviewer.key"), "utf8").trim();
const worker = readFileSync(join(home, "worker.key"), "utf8").trim();

async function signIn(page, key) {
  await page.goto(origin + "/console/");
  await page.getByRole("heading", { name: /Sign in/i }).waitFor();
  await page.getByText("reviewer.key").waitFor();
  await page.getByLabel("Workspace key").fill(key);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("heading", { name: "Projects", exact: true }).waitFor();
}

async function check(viewport, full) {
  const page = await browser.newPage({ viewport });
  await page.goto(origin + "/");
  await page.getByRole("heading", { name: /Headless project management/i }).waitFor();
  await page.getByRole("link", { name: "Bring a repository" }).waitFor();
  await page.getByText("Draft legend").waitFor();
  await page.getByText("Concurrency is per task, not per project.").waitFor();
  await page.keyboard.press("Tab");
  await page.getByRole("link", { name: "Skip to content" }).waitFor();
  await page.getByRole("link", { name: "Get started" }).click();
  await page.getByRole("heading", { name: "Quick start" }).waitFor();
  await page.goto(origin + "/docs/");
  await page.getByLabel("Search docs").fill("backup");
  await page.getByRole("link", { name: /Operations/i }).first().waitFor();
  if (!(await page.locator("#docnav").isHidden())) throw Error("docs nav stayed visible during search");
  await page.goto(origin + "/console/");
  await page.getByRole("heading", { name: /Sign in/i }).waitFor();
  await page.getByLabel("Workspace key").fill("not-a-real-key");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("alert").waitFor();
  await signIn(page, reviewer);
  await page.getByRole("heading", { name: "Waiting for review" }).waitFor();
  const title = full ? "Browser atlas" : "Phone atlas";
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Description").fill("Created from the console");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("button", { name: new RegExp("^" + title) }).click();
  await page.getByLabel("Title").fill("Verify names");
  await page.getByLabel("Description").fill("Check two terminals");
  await page.getByRole("button", { name: "Create task" }).click();
    await page.getByRole("button", { name: /^Verify names/ }).waitFor();

  if (full) {
    await page.getByLabel("Title").fill("Publish the map");
    await page.getByLabel("Description").fill("Release the reviewed map");
    await page.getByRole("button", { name: "Create task" }).click();
    await page.getByLabel("Search tasks").fill("Publish");
    await page.getByRole("button", { name: /^Publish the map/ }).waitFor();
    await page.getByRole("button", { name: /^Verify names/ }).waitFor({ state: "hidden" });
    await page.getByLabel("Search tasks").fill("");
    await page.getByLabel("Sort").selectOption("updated");
    await page.getByRole("button", { name: /^Publish the map/ }).click();
    await page.getByLabel("Add prerequisite").selectOption({ label: "Verify names" });
    await page.getByRole("button", { name: "Add dependency" }).click();
    await page.getByText("blocked", { exact: true }).first().waitFor();
    await page.getByText("Unfinished prerequisites: Verify names").waitFor();
    await page.getByRole("button", { name: title }).click();
    await page.getByText("Unfinished prerequisites: Verify names").waitFor();
    await page.locator(".timeline button").filter({ hasText: "task_create" }).first().click();
    await page.getByRole("heading", { name: /Verify names|Publish the map/ }).waitFor();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL("**/console/");
    await page.getByRole("heading", { name: /Sign in/i }).waitFor();
    await page.getByLabel("Workspace key").fill(worker);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("heading", { name: "Ready work", exact: true }).waitFor();
    await page.getByRole("button", { name: /^Verify names/ }).waitFor();
    await page.getByRole("button", { name: new RegExp("^" + title) }).click();
    await page.getByRole("button", { name: /^Verify names/ }).click();
    await page.getByRole("heading", { name: "Handoff" }).waitFor();
    await page.getByText("Next permitted actions").waitFor();
    await page.getByRole("button", { name: "Claim task" }).click();
    await page.getByRole("button", { name: "Renew claim" }).waitFor();
    await page.getByText(/remaining/).first().waitFor();
    await page.getByLabel("Note").fill("Compared station labels");
    await page.getByRole("button", { name: "Record note" }).click();
    await page.getByRole("heading", { name: "Notes and evidence" }).waitFor();
    await page.getByText("Compared station labels").first().waitFor();
    await page.getByLabel("Result").fill("Labels checked");
    await page.getByRole("button", { name: "Submit for review" }).click();
    await page.getByText("review", { exact: true }).first().waitFor();
    await page.getByRole("button", { name: "Sign out" }).click();
    await signIn(page, reviewer);
    await page.getByRole("heading", { name: "Waiting for review" }).waitFor();
    await page.getByRole("button", { name: /^Verify names/ }).click();
    await page.getByRole("heading", { name: "What changed" }).waitFor();
    await page.getByText("Agent-reported.", { exact: true }).waitFor();
    await page.getByRole("heading", { name: "What remains uncertain" }).waitFor();
    await page.getByRole("heading", { name: "What am I approving?" }).waitFor();
    await page.getByLabel("Rejection reason").fill("Include both terminals");
    await page.getByRole("button", { name: "Reject and request revision" }).click();
    await page.getByText("ready", { exact: true }).first().waitFor();
    await page.getByText("Latest rejection: Include both terminals").waitFor();
    await page.getByRole("button", { name: "Sign out" }).click();
    await signIn(page, worker);
    await page.getByRole("button", { name: /^Verify names/ }).first().click();
    await page.getByText("This task is ready after a rejection").waitFor();
    await page.getByRole("button", { name: "Claim task" }).click();
    await page.getByLabel("Result").fill("Both terminals verified");
    await page.getByRole("button", { name: "Submit for review" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await signIn(page, reviewer);
    await page.getByRole("button", { name: /^Verify names/ }).click();
    await page.getByRole("button", { name: "Accept result" }).click();
    await page.getByText("done", { exact: true }).first().waitFor();
    await page.getByRole("button", { name: title }).click();
    await page.getByRole("button", { name: /^Publish the map/ }).click();
    await page.getByText("ready", { exact: true }).first().waitFor();
    await page.getByRole("button", { name: title }).click();
    await page.getByRole("button", { name: "All projects" }).click();
    await page.getByRole("heading", { name: "Ready work" }).waitFor();
    await page.getByRole("heading", { name: "Active work" }).waitFor();
    await page.getByRole("heading", { name: "Blocked work" }).waitFor();
    await page.getByRole("button", { name: /^Publish the map/ }).waitFor();
  }

  await page.goto(origin + "/missing-page");
  await page.getByRole("heading", { name: "Page not found" }).waitFor();
  await page.close();
}

try {
  await check({ width: 1280, height: 800 }, true);
  await check({ width: 390, height: 844 }, false);
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(page, reviewer);
  await page.getByRole("button", { name: /^Browser atlas/ }).click();
  await page.getByRole("button", { name: /^Publish the map/ }).waitFor();
  await page.close();

  const observer = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const actor = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await signIn(observer, reviewer);
  await observer.getByRole("button", { name: /^Browser atlas/ }).click();
  await observer.getByRole("button", { name: /^Publish the map/ }).waitFor();
  await signIn(actor, worker);
  await actor.getByRole("button", { name: /^Publish the map/ }).click();
  await actor.getByRole("button", { name: "Claim task" }).click();
  await actor.getByRole("button", { name: "Renew claim" }).waitFor();
  await observer.getByText("active", { exact: true }).first().waitFor({ timeout: 12000 });
  await observer.close();
  await actor.close();

  const expiryHome = mkdtempSync(join(tmpdir(), "rr-browser-expiry-"));
  const expiryPort = 4319;
  const expiryChild = await startHttp(expiryHome, expiryPort, 5);
  const expiryOrigin = "http://127.0.0.1:" + expiryPort;
  const expiryReviewer = readFileSync(join(expiryHome, "reviewer.key"), "utf8").trim();
  const expiryWorker = readFileSync(join(expiryHome, "worker.key"), "utf8").trim();
  try {
    const project = await api(expiryOrigin, expiryReviewer, "project_create", {
      key: randomUUID(), title: "Expiry atlas", description: "Short lease", priority: 2
    });
    const created = await api(expiryOrigin, expiryReviewer, "task_create", {
      key: randomUUID(), projectId: project.id, title: "Expire this claim", description: "Wait for the lease", priority: 2
    });
    const expiryPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await expiryPage.goto(expiryOrigin + "/console/");
    await expiryPage.getByRole("heading", { name: /Sign in/i }).waitFor();
    await expiryPage.getByLabel("Workspace key").fill(expiryWorker);
    await expiryPage.getByRole("button", { name: "Continue" }).click();
    await expiryPage.getByRole("heading", { name: "Ready work", exact: true }).waitFor();
    await expiryPage.getByRole("button", { name: /^Expire this claim/ }).click();
    await expiryPage.getByRole("button", { name: "Claim task" }).click();
    await expiryPage.getByRole("button", { name: "Renew claim" }).waitFor();
    await expiryPage.locator(".banner.warn").filter({ hasText: "This claim expired" }).waitFor({ timeout: 12000 });
    await expiryPage.getByRole("button", { name: "Renew claim" }).waitFor({ state: "hidden" });
    const reload = expiryPage.getByRole("button", { name: "Reload task" });
    if (await reload.count()) await reload.click();
    await expiryPage.getByRole("button", { name: "Claim task" }).waitFor({ timeout: 12000 });
    await expiryPage.getByText("This claim expired. The task is ready again.").waitFor();
    const ready = await api(expiryOrigin, expiryWorker, "task", { taskId: created.id });
    if (ready.status !== "ready") throw Error("expired claim did not return the task to ready");
    await expiryPage.close();
  } finally {
    expiryChild.kill("SIGTERM");
    rmSync(expiryHome, { recursive: true, force: true });
  }

  console.log("PASS browser landing, docs, console review lifecycle, queues, search, refresh and claim expiry on desktop and phone");
} finally {
  await browser.close();
  child.kill("SIGTERM");
  rmSync(home, { recursive: true, force: true });
}
