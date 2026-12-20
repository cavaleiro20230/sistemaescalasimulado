const db = require('../config/db');

async function runMigration() {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'login_logo_size'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN login_logo_size INT DEFAULT 192
            `);
            console.log('[Migration] Added login_logo_size to app_settings.');
        } else {
            console.log('[Migration] login_logo_size column already exists in app_settings.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for app_settings login_logo_size:', error);
    }
}

module.exports = { runMigration };
