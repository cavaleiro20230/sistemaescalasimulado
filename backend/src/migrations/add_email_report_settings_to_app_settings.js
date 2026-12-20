const db = require('../config/db');

const runMigration = async () => {
    try {
        // Check if email_report_enabled column exists
        const [rows] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'email_report_enabled'");
        if (rows.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN email_report_enabled BOOLEAN DEFAULT FALSE,
                ADD COLUMN email_report_time TIME DEFAULT '08:00:00';
            `);
            console.log('[Migration] Added email_report_enabled and email_report_time to app_settings.');
        } else {
            console.log('[Migration] email_report_enabled and email_report_time columns already exist.');
        }

        // Add system_backup_email permission
        await db.query(`
            INSERT IGNORE INTO permissions (name, description, category) 
            VALUES ('system_backup_email', 'Enviar backup de relatório por e-mail', 'Sistema')
        `);
        
        // Assign to Super Admin (id 1)
        await db.query(`
            INSERT IGNORE INTO user_permissions (user_id, permission_id)
            SELECT 1, id FROM permissions WHERE name = 'system_backup_email'
        `);
        
        console.log('[Migration] system_backup_email permission added and assigned to Super Admin.');
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for app_settings:', error);
    }
};

module.exports = { runMigration };
