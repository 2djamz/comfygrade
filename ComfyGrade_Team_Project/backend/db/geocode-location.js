const mysql = require('mysql2/promise');

const API_KEY = process.env.GOOGLE_GEOCODING_API_KEY;

async function geocode(address) {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${API_KEY}`;  const res = await fetch(url);
  const data = await res.json();
  if (data.status !== 'OK' || !data.results.length) {
    return null;
  }
  return data.results[0].geometry.location; //-->lat/long
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST|| 'localhost',
    user: process.env.DB_USER ||'root',
    password: process.env.DB_PASSWORD|| 'comfygrade123',
    database: process.env.DB_NAME || 'comfygrade_db',
  });

  const [rows] = await conn.query('SELECT DISTINCT building_name FROM locations');
  console.log(`Found ${rows.length} distinct buildings to geocode.`);

  for (const { building_name } of rows) {
    const address = `${building_name}, San Jose State University, San Jose, CA`;
    const loc = await geocode(address);

    if (!loc) {
      console.warn(`  could not geocode: ${building_name}`);
      continue;
    }

    await conn.execute(
      'UPDATE locations SET lat = ?, lng = ? WHERE building_name = ?',
      [loc.lat, loc.lng, building_name]
    );
    console.log(`  ${building_name} -> ${loc.lat}, ${loc.lng}`);

    await new Promise((r) => setTimeout(r, 200));
  }

  console.log('Done.');
  await conn.end();
}

main().catch((err) => {
  console.error('Geocoding failed:', err.message);
  process.exit(1);
});