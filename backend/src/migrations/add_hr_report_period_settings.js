const db = require('../config/db');

const runMigration = async () => {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'hr_report_period_start_day'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN hr_report_period_start_day INT DEFAULT 21,
                ADD COLUMN hr_report_period_end_day INT DEFAULT 20;
            `);
            console.log('[Migration] Added HR report period settings to app_settings.');
        } else {
            console.log('[Migration] HR report period settings already exist.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for HR report period settings:', error);
    }
};

module.exports = { runMigration };
