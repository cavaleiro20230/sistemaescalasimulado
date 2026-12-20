const db = require('../config/db');

async function runMigration() {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'login_logo_url'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN login_logo_url TEXT DEFAULT NULL,
                ADD COLUMN login_background_url TEXT DEFAULT NULL
            `);
            console.log('[Migration] Added login_logo_url and login_background_url to app_settings.');
        } else {
            console.log('[Migration] login image columns already exist in app_settings.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for app_settings login images:', error);
    }
}

module.exports = { runMigration };
