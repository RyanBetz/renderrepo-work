const byId = id => document.getElementById(id);
const sample = byId("sample");
let approved = false;
sample?.addEventListener("click", () => {
  approved = !approved;
  byId("stage").className = "pill " + (approved ? "done" : "review");
  byId("stage").textContent = approved ? "✓ Done" : "In review";
  byId("waiting").className = "pill " + (approved ? "ready" : "blocked");
  byId("waiting").textContent = approved ? "Ready" : "Blocked";
  byId("example-info").textContent = approved ? "Publish the map is ready for a worker to claim." : "Try approving the result to unlock the next task.";
  sample.textContent = approved ? "Reset example ↺" : "Approve result ✓";
});
for (const button of document.querySelectorAll("[data-copy]")) {
  button.addEventListener("click", async () => {
    const target = byId(button.dataset.copy);
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(target.textContent);
      button.textContent = "Copied ✓";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(target);
      const selected = window.getSelection();
      selected.removeAllRanges();
      selected.addRange(range);
      button.textContent = "Selected · copy manually";
    }
    setTimeout(() => { button.textContent = label; }, 2200);
  });
}
const search = byId("search");
if (search) {
  const index = JSON.parse(byId("index").textContent);
  const results = byId("results");
  const nav = byId("docnav");
  function filter() {
    const query = search.value.toLowerCase().trim();
    nav.hidden = !!query;
    results.replaceChildren();
    if (!query) return;
    const hits = index.filter(entry => query.split(/\s+/).every(x => entry.text.includes(x)));
    const summary = document.createElement("p");
    summary.textContent = hits.length ? hits.length+" matching sections" : "No matches. Try “claim” or “backup”.";
    results.append(summary);
    for (const entry of hits) {
      const a = document.createElement("a");
      a.href = entry.url;
      a.textContent = entry.title;
      a.addEventListener("click", () => { search.value = ""; });
      results.append(a);
    }
  }
  search.addEventListener("input",filter);
  search.addEventListener("keydown", e => {
    if (e.key === "Escape") { search.value=""; filter(); }
    if (e.key === "Enter") results.querySelector("a")?.click();
  });
}
