const db = require('../config/db');

async function runMigration() {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'intranet_url'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN intranet_url VARCHAR(500) DEFAULT 'http://intranet.fundacaofemar.org.br'
            `);
            console.log('[Migration] Added intranet_url to app_settings.');
        } else {
            console.log('[Migration] intranet_url column already exists in app_settings.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for app_settings intranet_url:', error);
    }
}

module.exports = { runMigration };
