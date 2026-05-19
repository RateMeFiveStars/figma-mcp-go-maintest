const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const version = fs.readFileSync(path.join(root, "VERSION"), "utf8").trim();

if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
  throw new Error(`VERSION must be a semver string, got: ${version}`);
}

const readJson = (relativePath) =>
  JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));

const writeJson = (relativePath, value) =>
  fs.writeFileSync(path.join(root, relativePath), `${JSON.stringify(value, null, 2)}\n`);

const server = readJson("server.json");
server.version = version;
if (Array.isArray(server.packages)) {
  server.packages = server.packages.map((pkg) => ({ ...pkg, version }));
}
writeJson("server.json", server);

const npmPackage = readJson("npm/package.json");
npmPackage.version = version;
writeJson("npm/package.json", npmPackage);

console.log(`Synced package metadata to ${version}`);
