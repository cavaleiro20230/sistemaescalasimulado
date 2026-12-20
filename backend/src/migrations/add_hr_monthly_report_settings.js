const db = require('../config/db');

const runMigration = async () => {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'hr_monthly_report_enabled'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN hr_monthly_report_enabled BOOLEAN DEFAULT FALSE,
                ADD COLUMN hr_monthly_report_time TIME DEFAULT '09:00:00',
                ADD COLUMN hr_monthly_report_day INT DEFAULT 1;
            `);
            console.log('[Migration] Added HR monthly report settings to app_settings.');
        } else {
            console.log('[Migration] HR monthly report settings already exist.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for HR monthly report settings:', error);
    }
};

module.exports = { runMigration };
