const db = require('./backend/src/config/db');

async function check() {
  try {
    const [rows] = await db.query('DESCRIBE departments');
    console.log('--- DEPARTMENTS COLUMNS ---');
    console.log(rows);
    
    const [apps] = await db.query('DESCRIBE app_settings');
    console.log('--- APP SETTINGS COLUMNS ---');
    console.log(apps);
    
    process.exit(0);
  } catch (error) {
    console.error('Database check error:', error);
    process.exit(1);
  }
}

check();
