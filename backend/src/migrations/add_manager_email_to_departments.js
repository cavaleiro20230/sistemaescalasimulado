const db = require('../config/db');

const runMigration = async () => {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM departments LIKE 'manager_email'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE departments
                ADD COLUMN manager_email VARCHAR(255) DEFAULT '' AFTER name;
            `);
            console.log('[Migration] Added manager_email to departments.');
        } else {
            console.log('[Migration] manager_email already exists in departments.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for departments manager_email:', error);
    }
};

module.exports = { runMigration };
