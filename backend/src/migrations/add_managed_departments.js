const db = require('../config/db');

const runMigration = async () => {
    try {
        await db.query("ALTER TABLE users ADD COLUMN managed_departments TEXT DEFAULT NULL");
        console.log("Migration: Added managed_departments to users.");
    } catch (e) {
        if (e.code === 'ER_DUP_FIELDNAME') {
            console.log("Migration: managed_departments already exists.");
        } else {
            console.error("Migration Error:", e);
        }
    }
};

module.exports = { runMigration };
