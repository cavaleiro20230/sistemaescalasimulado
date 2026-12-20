const db = require('../config/db');

const runMigration = async () => {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'show_public_summary_counts'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE app_settings 
                ADD COLUMN show_public_summary_counts TINYINT(1) NOT NULL DEFAULT 1
            `);
            console.log('[Migration] Added show_public_summary_counts column to app_settings.');
        } else {
            console.log('[Migration] show_public_summary_counts column already exists in app_settings.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for show_public_summary_counts:', error);
    }
};

module.exports = { runMigration };
