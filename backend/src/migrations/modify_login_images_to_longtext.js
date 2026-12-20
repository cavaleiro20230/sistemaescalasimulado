const db = require('../config/db');

async function runMigration() {
    try {
        await db.query(`
            ALTER TABLE app_settings
            MODIFY COLUMN login_logo_url LONGTEXT DEFAULT NULL,
            MODIFY COLUMN login_background_url LONGTEXT DEFAULT NULL
        `);
        console.log('[Migration] Modified login_logo_url and login_background_url to LONGTEXT.');
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for app_settings login images LONGTEXT:', error);
    }
}

module.exports = { runMigration };
