const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function parseArgs(argv) {
  return argv.reduce((result, arg) => {
    if (arg === "--force") {
      result.force = true;
      return result;
    }

    if (arg === "--http") {
      result.protocol = "http";
      return result;
    }

    if (arg.startsWith("--domain=")) {
      result.domain = arg.slice("--domain=".length).trim();
      return result;
    }

    if (arg.startsWith("--output=")) {
      result.output = arg.slice("--output=".length).trim();
      return result;
    }

    return result;
  }, {
    domain: "",
    output: ".env",
    protocol: "https",
    force: false
  });
}

function randomHex(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}

function normalizeDomain(domain) {
  return domain
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "")
    .trim();
}

const args = parseArgs(process.argv.slice(2));
const domain = normalizeDomain(args.domain);

if (!domain) {
  console.error("Usage: npm run prod:create-env -- --domain=yourdomain.vn [--http] [--force]");
  process.exit(1);
}

const rootDir = process.cwd();
const outputPath = path.resolve(rootDir, args.output);
const examplePath = path.resolve(rootDir, ".env.production.example");

if (!fs.existsSync(examplePath)) {
  console.error("Missing .env.production.example");
  process.exit(1);
}

if (fs.existsSync(outputPath) && !args.force) {
  console.error(`${args.output} already exists. Use --force to overwrite.`);
  process.exit(1);
}

const baseUrl = `${args.protocol}://${domain}`;
const wwwOrigin = domain.startsWith("www.") ? `${args.protocol}://${domain.slice(4)}` : `${args.protocol}://www.${domain}`;
const dbPassword = randomHex(20);
const replacements = {
  NODE_ENV: "production",
  APP_ENV: "production",
  FRONTEND_URL: baseUrl,
  BACKEND_URL: baseUrl,
  API_BASE_URL: "/api",
  ALLOWED_ORIGINS: `${baseUrl},${wwwOrigin}`,
  JWT_ACCESS_SECRET: randomHex(32),
  JWT_REFRESH_SECRET: randomHex(32),
  AI_SERVICE_INTERNAL_KEY: randomHex(32),
  AI_CONFIG_ENCRYPTION_KEY: randomHex(32),
  ENABLE_MOCK_GOOGLE_AUTH: "false",
  DB_HOST: "mysql",
  DB_PORT: "3306",
  DB_NAME: "cnm_mk_hb",
  DB_USER: "root",
  DB_APP_USER: "cnm_user",
  DB_PASSWORD: dbPassword,
  DATABASE_URL: `mysql://root:${dbPassword}@mysql:3306/cnm_mk_hb`,
  PAYMENT_MOCK_MODE: "false",
  SHIPPING_MOCK_MODE: "false",
  SHIPPING_PROVIDER: "manual"
};

const nextContent = fs.readFileSync(examplePath, "utf8")
  .split(/\r?\n/)
  .map((line) => {
    const trimmed = line.trim();
    const separatorIndex = trimmed.indexOf("=");

    if (!trimmed || trimmed.startsWith("#") || separatorIndex === -1) {
      return line;
    }

    const key = trimmed.slice(0, separatorIndex).trim();

    if (!Object.prototype.hasOwnProperty.call(replacements, key)) {
      return line;
    }

    return `${key}=${replacements[key]}`;
  })
  .join("\n");

fs.writeFileSync(outputPath, `${nextContent.trimEnd()}\n`, { encoding: "utf8", flag: "w" });

console.log(`Created ${args.output} for ${baseUrl}`);
console.log("Fill in GEMINI_API_KEY, GROQ_API_KEY, VNPAY_*/SEPAY_*, and MAIL_* values before launching.");
