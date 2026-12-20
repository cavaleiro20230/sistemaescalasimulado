const db = require('../config/db');

const runMigration = async () => {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'timezone'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN timezone VARCHAR(50) DEFAULT 'America/Sao_Paulo' AFTER hr_report_period_end_day;
            `);
            console.log('[Migration] Added timezone to app_settings.');
        } else {
            console.log('[Migration] timezone already exists in app_settings.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for app_settings timezone:', error);
    }
};

module.exports = { runMigration };
