// Bundles the cards into the one file Home Assistant loads.
const file = "my-dashboard-cards.js";
const out = await Bun.build({ entrypoints: ["src/index.js"], outdir: "dist", naming: file, minify: true, target: "browser", format: "esm" });
if (!out.success) { console.error(out.logs.join("\n")); process.exit(1); }
console.log(`dist/${file} ${(Bun.file("dist/" + file).size / 1024).toFixed(0)} KB`);
