import mysql from "mysql2/promise";

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) {
  throw new Error("DATABASE_URL is required before the app can start.");
}

const databaseUrl = new URL(rawUrl);
if (databaseUrl.protocol !== "mysql:" && databaseUrl.protocol !== "mysql2:") {
  throw new Error("DATABASE_URL must use the mysql:// protocol.");
}

const connection = await mysql.createConnection({
  host: databaseUrl.hostname,
  port: Number(databaseUrl.port || 3306),
  user: decodeURIComponent(databaseUrl.username),
  password: decodeURIComponent(databaseUrl.password),
  database: decodeURIComponent(databaseUrl.pathname.slice(1)),
  ssl: { rejectUnauthorized: true },
  connectTimeout: 15000,
});

try {
  const readColumns = async () => {
    const [rows] = await connection.query(
      "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'school_workspaces'",
    );
    return new Set(rows.map((row) => String(row.COLUMN_NAME)));
  };

  let columns = await readColumns();
  if (columns.size === 0) {
    throw new Error("school_workspaces table is missing after database migrations.");
  }

  if (columns.has("slug") && !columns.has("workspace_key")) {
    await connection.query(
      "ALTER TABLE `school_workspaces` CHANGE COLUMN `slug` `workspace_key` varchar(96) NOT NULL",
    );
    columns = await readColumns();
  }
  if (!columns.has("workspace_key")) {
    throw new Error("school_workspaces is missing both slug and workspace_key columns.");
  }

  if (columns.has("name") && !columns.has("school_name")) {
    await connection.query(
      "ALTER TABLE `school_workspaces` CHANGE COLUMN `name` `school_name` varchar(255) NOT NULL",
    );
    columns = await readColumns();
  }
  if (!columns.has("school_name")) {
    throw new Error("school_workspaces is missing both name and school_name columns.");
  }

  console.log("[Database] Workspace table schema verified.");
} finally {
  // This connection is used only for the one-off schema check. Destroy the
  // socket synchronously so a slow graceful MySQL shutdown cannot block the
  // following Node web-server process in Render's chained start command.
  connection.destroy();
  console.log("[Database] Schema-check connection closed.");
}
