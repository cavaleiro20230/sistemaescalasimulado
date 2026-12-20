const db = require('../config/db');

async function runMigration() {
    try {
        const columnsToAdd = [
            { name: 'totvs_enabled', type: "TINYINT(1) DEFAULT 0" },
            { name: 'totvs_server_url', type: "VARCHAR(500) DEFAULT 'http://localhost:8051'" },
            { name: 'totvs_user', type: "VARCHAR(150) DEFAULT 'mestre'" },
            { name: 'totvs_pass', type: "VARCHAR(255) DEFAULT ''" },
            { name: 'totvs_cod_coligada', type: "INT DEFAULT 1" },
            { name: 'totvs_cod_filial', type: "INT DEFAULT 1" },
            { name: 'totvs_dataserver_func', type: "VARCHAR(100) DEFAULT 'FOPFUNCData'" },
            { name: 'totvs_dataserver_secao', type: "VARCHAR(100) DEFAULT 'PSECAOData'" },
            { name: 'totvs_auto_sync', type: "TINYINT(1) DEFAULT 0" },
            { name: 'totvs_sync_frequency', type: "VARCHAR(20) DEFAULT 'daily'" },
            { name: 'totvs_last_sync', type: "DATETIME DEFAULT NULL" },
            { name: 'totvs_alert_emails', type: "TEXT DEFAULT NULL" },
            { name: 'totvs_send_email_on_error', type: "TINYINT(1) DEFAULT 1" },
            { name: 'totvs_last_email_alert', type: "DATETIME DEFAULT NULL" }
        ];

        for (const col of columnsToAdd) {
            const [rows] = await db.query(`SHOW COLUMNS FROM app_settings LIKE '${col.name}'`);
            if (rows.length === 0) {
                await db.query(`ALTER TABLE app_settings ADD COLUMN ${col.name} ${col.type}`);
                console.log(`[Migration] Added column ${col.name} to app_settings.`);
            }
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for TOTVS RM settings:', error);
    }
}

module.exports = { runMigration };
