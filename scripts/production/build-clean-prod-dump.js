/**
 * Generates a clean production SQL dump (`backups/pcmall_production_clean.sql`)
 * from `backups/pcmall_defense_clean.sql` using an isolated temporary MySQL database
 * (`cnm_mk_hb_prod_stage`), without touching the live development database (`cnm_mk_hb`)
 * or mutating `backups/pcmall_defense_clean.sql`.
 */
const fs = require("fs");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");

const rootDir = path.resolve(__dirname, "../..");
require("dotenv").config({ path: path.join(rootDir, ".env") });
require("dotenv").config({ path: path.join(rootDir, "services/api/.env") });

const mysql = require(path.join(rootDir, "node_modules/mysql2/promise"));

const STAGE_DB = "cnm_mk_hb_prod_stage";
const SOURCE_DUMP = path.join(rootDir, "backups/pcmall_defense_clean.sql");
const OUTPUT_DUMP = path.join(rootDir, "backups/pcmall_production_clean.sql");
const MYSQL_CONTAINER = process.env.MYSQL_CONTAINER || "cnm_mysql";

function resolveDbConfig() {
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl) {
    const parsed = new URL(dbUrl);
    return {
      host: parsed.hostname || "127.0.0.1",
      port: Number(parsed.port || 3307),
      user: decodeURIComponent(parsed.username || "root"),
      password: decodeURIComponent(parsed.password || "root"),
      database: parsed.pathname.replace(/^\//, "") || "cnm_mk_hb"
    };
  }
  return {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3307),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "root",
    database: process.env.DB_NAME || "cnm_mk_hb"
  };
}

async function getDbSummary(conn, dbName) {
  const [[row]] = await conn.query(`
    SELECT
      (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ?) AS tables_cnt,
      (SELECT COUNT(*) FROM \`${dbName}\`.products) AS products,
      (SELECT COUNT(*) FROM \`${dbName}\`.product_skus) AS skus,
      (SELECT COUNT(*) FROM \`${dbName}\`.categories) AS categories,
      (SELECT COUNT(*) FROM \`${dbName}\`.brands) AS brands,
      (SELECT COUNT(*) FROM \`${dbName}\`.attributes) AS attributes,
      (SELECT COUNT(*) FROM \`${dbName}\`.attribute_values) AS attribute_values,
      (SELECT COUNT(*) FROM \`${dbName}\`.sku_attributes) AS sku_attributes,
      (SELECT COUNT(*) FROM \`${dbName}\`.tags) AS tags,
      (SELECT COUNT(*) FROM \`${dbName}\`.product_tags) AS product_tags,
      (SELECT COUNT(*) FROM \`${dbName}\`.compatibility_rules) AS compatibility_rules,
      (SELECT COUNT(*) FROM \`${dbName}\`.roles) AS roles,
      (SELECT COUNT(*) FROM \`${dbName}\`.users) AS users,
      (SELECT COUNT(*) FROM \`${dbName}\`.users WHERE role_id IS NULL) AS null_role_users,
      (SELECT COUNT(*) FROM \`${dbName}\`.coupons) AS coupons,
      (SELECT COUNT(*) FROM \`${dbName}\`.orders) AS orders,
      (SELECT COUNT(*) FROM \`${dbName}\`.payments) AS payments,
      (SELECT COUNT(*) FROM \`${dbName}\`.tickets) AS tickets,
      (SELECT COUNT(*) FROM \`${dbName}\`.warranties) AS warranties,
      (SELECT COUNT(*) FROM \`${dbName}\`.warranty_requests) AS warranty_requests,
      (SELECT COUNT(*) FROM \`${dbName}\`.audit_logs) AS audit_logs,
      (SELECT COUNT(*) FROM \`${dbName}\`.product_reviews) AS product_reviews,
      (SELECT COUNT(*) FROM \`${dbName}\`.notifications) AS notifications,
      (SELECT COUNT(*) FROM \`${dbName}\`.chat_sessions) AS chat_sessions,
      (SELECT COUNT(*) FROM \`${dbName}\`.ai_chats) AS ai_chats,
      (SELECT COUNT(*) FROM \`${dbName}\`.token_blacklist) AS token_blacklist
  `, [dbName]);
  return row;
}

async function main() {
  if (!fs.existsSync(SOURCE_DUMP)) {
    throw new Error(`Source dump not found: ${SOURCE_DUMP}`);
  }

  const rawDump = fs.readFileSync(SOURCE_DUMP, "utf8");
  if (/^\s*(USE\s+`?cnm_mk_hb`?|CREATE\s+DATABASE)/im.test(rawDump)) {
    throw new Error("Source dump contains USE/CREATE DATABASE statements — refusing to load directly without stripping.");
  }

  const cfg = resolveDbConfig();
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    charset: "utf8mb4"
  });

  try {
    const devBefore = await getDbSummary(conn, cfg.database);
    console.log(`[1/6] Dev DB (${cfg.database}) snapshot BEFORE:`, JSON.stringify(devBefore));

    console.log(`[2/6] Creating isolated staging database: ${STAGE_DB}...`);
    await conn.query(`DROP DATABASE IF EXISTS \`${STAGE_DB}\``);
    await conn.query(`CREATE DATABASE \`${STAGE_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);

    console.log(`[3/6] Importing ${path.basename(SOURCE_DUMP)} into ${STAGE_DB}...`);
    const loadRes = spawnSync(
      "docker",
      [
        "exec",
        "-i",
        MYSQL_CONTAINER,
        "mysql",
        "--default-character-set=utf8mb4",
        `-u${cfg.user}`,
        `-p${cfg.password}`,
        STAGE_DB
      ],
      {
        input: fs.readFileSync(SOURCE_DUMP),
        maxBuffer: 64 * 1024 * 1024
      }
    );
    if (loadRes.status !== 0) {
      throw new Error(`Failed to import into ${STAGE_DB}: ${loadRes.stderr?.toString("utf8")}`);
    }

    console.log(`[3b/6] Applying canonical schema migration (services/api/scripts/migrate.js) to ${STAGE_DB}...`);
    const stageDbUrl = `mysql://${encodeURIComponent(cfg.user)}:${encodeURIComponent(cfg.password)}@${cfg.host}:${cfg.port}/${STAGE_DB}`;
    const migrateRes = spawnSync(process.execPath, [path.join(rootDir, "services/api/scripts/migrate.js")], {
      cwd: path.join(rootDir, "services/api"),
      env: {
        ...process.env,
        DATABASE_URL: stageDbUrl,
        DB_HOST: cfg.host,
        DB_PORT: String(cfg.port),
        DB_USER: cfg.user,
        DB_PASSWORD: cfg.password,
        DB_NAME: STAGE_DB
      },
      encoding: "utf8"
    });
    if (migrateRes.status !== 0) {
      throw new Error(`Failed to migrate ${STAGE_DB}: ${migrateRes.stderr || migrateRes.stdout}`);
    }
    if (migrateRes.stdout) {
      process.stdout.write(migrateRes.stdout);
    }

    console.log(`[4/6] Cleaning test/demo data inside ${STAGE_DB}...`);
    await conn.query(`USE \`${STAGE_DB}\``);
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");

    const tablesToTruncate = [
      "addresses",
      "ai_messages",
      "ai_chats",
      "audit_logs",
      "cart_items",
      "carts",
      "chat_messages",
      "chat_sessions",
      "coupon_usages",
      "notifications",
      "order_item_serials",
      "order_items",
      "orders",
      "payments",
      "pc_build_items",
      "pc_builds",
      "product_reviews",
      "shipments",
      "ticket_messages",
      "tickets",
      "token_blacklist",
      "warranty_request_attachments",
      "warranty_request_events",
      "warranty_notifications",
      "warranty_requests",
      "warranties"
    ];

    for (const table of tablesToTruncate) {
      await conn.query(`TRUNCATE TABLE \`${table}\``);
    }

    // Keep only 3 core staff/admin accounts (passwords MUST be rotated on first VPS login)
    await conn.query(
      `DELETE FROM users WHERE email NOT IN ('admin@cnm.local', 'sales@cnm.local', 'tech1@cnm.local')`
    );

    // Keep only 5 canonical vouchers and reset usage counters
    await conn.query(
      `DELETE FROM coupons WHERE code NOT IN ('WELCOMEPC', 'BUILDPC1TR', 'VRAMPRO', 'RAMSUPER', 'FREESHIP50')`
    );
    await conn.query(`UPDATE coupons SET used_count = 0`);

    // Set production-ready system_settings
    await conn.query(`UPDATE system_settings SET setting_value = 'live' WHERE setting_key = 'online_payment_mode'`);
    await conn.query(`UPDATE system_settings SET setting_value = 'manual' WHERE setting_key = 'shipping_mode'`);
    await conn.query(`UPDATE system_settings SET setting_value = 'support@yourdomain.vn' WHERE setting_key = 'support_email'`);

    await conn.query("SET FOREIGN_KEY_CHECKS = 1");

    const stageSummary = await getDbSummary(conn, STAGE_DB);
    console.log(`[5/6] Staging DB (${STAGE_DB}) CLEAN summary:`, JSON.stringify(stageSummary));

    const [cleanUsers] = await conn.query(
      `SELECT u.id, u.email, r.name AS role, u.status FROM \`${STAGE_DB}\`.users u LEFT JOIN \`${STAGE_DB}\`.roles r ON r.id = u.role_id ORDER BY u.id`
    );
    const [cleanCoupons] = await conn.query(
      `SELECT id, code, name, used_count, is_active FROM \`${STAGE_DB}\`.coupons ORDER BY id`
    );
    const [cleanSettings] = await conn.query(
      `SELECT setting_key, setting_value FROM \`${STAGE_DB}\`.system_settings WHERE setting_key IN ('online_payment_mode', 'shipping_mode', 'support_email') ORDER BY setting_key`
    );
    console.log("  Kept users:", cleanUsers);
    console.log("  Kept coupons:", cleanCoupons);
    console.log("  Updated settings:", cleanSettings);

    console.log(`[6/6] Exporting clean production dump to ${OUTPUT_DUMP}...`);
    const dumpBuffer = execFileSync(
      "docker",
      [
        "exec",
        MYSQL_CONTAINER,
        "mysqldump",
        "--single-transaction",
        "--default-character-set=utf8mb4",
        "--no-create-db",
        `-u${cfg.user}`,
        `-p${cfg.password}`,
        STAGE_DB
      ],
      { maxBuffer: 64 * 1024 * 1024 }
    );
    fs.writeFileSync(OUTPUT_DUMP, dumpBuffer);
    console.log(`✅ Exported ${OUTPUT_DUMP} (${dumpBuffer.length} bytes).`);

    const devAfter = await getDbSummary(conn, cfg.database);
    const devUnchanged = JSON.stringify(devBefore) === JSON.stringify(devAfter);
    console.log(`🔒 Dev DB (${cfg.database}) unchanged check: ${devUnchanged ? "PASS (100% identical)" : "MISMATCH!"}`);
    if (!devUnchanged) {
      throw new Error("Dev database summary changed unexpectedly!");
    }
  } finally {
    await conn.query(`DROP DATABASE IF EXISTS \`${STAGE_DB}\``).catch(() => {});
    console.log(`🧹 Dropped temporary staging database: ${STAGE_DB}`);
    await conn.end();
  }
}

main().catch((err) => {
  console.error("❌ Failed to build clean production dump:", err.message || err);
  process.exit(1);
});

