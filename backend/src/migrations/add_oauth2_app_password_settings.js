const db = require('../config/db');

async function runMigration() {
    try {
        const columnsToAdd = [
            { name: 'smtpAuthType', type: "VARCHAR(50) DEFAULT 'password'" },
            { name: 'smtpOAuthProvider', type: "VARCHAR(50) DEFAULT 'google'" },
            { name: 'smtpOAuthClientId', type: "TEXT DEFAULT NULL" },
            { name: 'smtpOAuthClientSecret', type: "TEXT DEFAULT NULL" },
            { name: 'smtpOAuthRefreshToken', type: "TEXT DEFAULT NULL" },
            { name: 'smtpOAuthAccessToken', type: "TEXT DEFAULT NULL" },
            { name: 'smtpOAuthTenantId', type: "VARCHAR(255) DEFAULT NULL" }
        ];

        for (const col of columnsToAdd) {
            const [rows] = await db.query(`SHOW COLUMNS FROM app_settings LIKE '${col.name}'`);
            if (rows.length === 0) {
                await db.query(`ALTER TABLE app_settings ADD COLUMN ${col.name} ${col.type}`);
                console.log(`[Migration] Added column ${col.name} to app_settings.`);
            }
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for OAuth2 & App Password SMTP settings:', error);
    }
}

module.exports = { runMigration };
