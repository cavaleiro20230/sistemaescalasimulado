const db = require('../config/db');

const runMigration = async () => {
    try {
        await db.query("ALTER TABLE app_settings ADD COLUMN hr_report_period_type ENUM('same_month', 'custom_days') DEFAULT 'custom_days'");
        console.log("Migration: Added hr_report_period_type to app_settings.");
    } catch (e) {
        if (e.code === 'ER_DUP_FIELDNAME') {
            console.log("Migration: hr_report_period_type already exists.");
        } else {
            console.error("Migration Error:", e);
        }
    }
};

module.exports = { runMigration };
