const version = process.versions.node;
const [major, minor, patch] = version.split(".").map(Number);
if (major !== 22 || minor !== 23 || patch < 4) {
  console.error("RenderRepo needs Node 22.23.4. This process is Node " + version + ".");
  console.error("Install Node 22.23.4, put it first on PATH, confirm with node -v, then retry.");
  process.exit(1);
}
