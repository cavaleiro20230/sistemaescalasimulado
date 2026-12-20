const db = require('../config/db');

const runMigration = async () => {
    try {
        const [rows] = await db.query("SHOW COLUMNS FROM approval_requests LIKE 'cc_emails'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE approval_requests
                ADD COLUMN cc_emails TEXT AFTER notes;
            `);
            console.log('[Migration] Added cc_emails to approval_requests.');
        } else {
            console.log('[Migration] cc_emails already exists in approval_requests.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for approval_requests cc_emails:', error);
    }
};

module.exports = { runMigration };
