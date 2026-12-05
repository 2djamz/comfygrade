require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
// Imports server/db/locations-seed.json into the `locations` table.
//
// Run once, after creating the schema:
//   cd server
//   npm install          (pulls in mysql2)
//   node db/import-locations.js
//
// Reads DB connection info from environment variables, with sane local
// defaults, so you never have to hardcode your password in this file:
//   DB_HOST (default: localhost)
//   DB_USER (default: root)
//   DB_PASSWORD (required, set in .env)
//   DB_NAME (default: comfygrade_db)

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const SEED_PATH = path.join(__dirname, 'locations.json');
async function main() {
  const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf-8'));

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'comfygrade_db',
  });

  console.log(`Connected. Importing ${seed.length} locations...`);

  const insertSql = `
  INSERT INTO locations
    (building_name, floor_desc, seating_min, seating_max, seating_type,
     outlets_min, outlets_max, outlets_desc, noise_level, noise_notes,
     hours_mon_thurs, hours_friday, hours_saturday, hours_sunday, access_type, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;


  for (const row of seed) {
  await conn.execute(insertSql, [
    row.building_name,
    row.floor_desc,
    row.seating_min ?? null,
    row.seating_max ?? null,
    row.seating_type ?? null,
    row.outlets_min ?? null,
    row.outlets_max ?? null,
    row.outlets_desc ?? null,
    row.noise_level ?? 'moderate',
    row.noise_notes ?? null,
    row.hours_mon_thu ?? null,
    row.hours_friday ?? null,
    row.hours_saturday ?? null,
    row.hours_sunday ?? null,
    row.access_type ?? null,
    row.notes ?? null,
  ]);
  console.log(`  inserted: ${row.building_name} — ${row.floor_desc}`);
}

  console.log('Done.');
  await conn.end();
}

main().catch((err) => {
  console.error('Import failed:', err.message);
  process.exit(1);
});
