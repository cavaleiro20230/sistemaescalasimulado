const db = require('../config/db');

const runMigration = async () => {
    try {
        await db.query("ALTER TABLE app_settings MODIFY COLUMN hr_report_period_type ENUM('same_month', 'custom_days', 'specific_dates') DEFAULT 'custom_days'");
        console.log("Migration: Modified hr_report_period_type to include specific_dates.");
    } catch (error) {
        console.log("Migration: hr_report_period_type modification failed or already done.", error.message);
    }

    try {
        await db.query("ALTER TABLE app_settings ADD COLUMN hr_report_period_start_date DATE");
        console.log("Migration: Added hr_report_period_start_date to app_settings.");
    } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') {
            console.error("Error adding hr_report_period_start_date:", error);
        } else {
            console.log("Migration: hr_report_period_start_date already exists.");
        }
    }

    try {
        await db.query("ALTER TABLE app_settings ADD COLUMN hr_report_period_end_date DATE");
        console.log("Migration: Added hr_report_period_end_date to app_settings.");
    } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') {
            console.error("Error adding hr_report_period_end_date:", error);
        } else {
            console.log("Migration: hr_report_period_end_date already exists.");
        }
    }
};

module.exports = { runMigration };