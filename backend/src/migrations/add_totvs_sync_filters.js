const db = require('../config/db');

async function runMigration() {
    try {
        const columnsToAdd = [
            { name: 'totvs_sync_scope', type: "VARCHAR(50) DEFAULT 'ONLY_REGISTERED'" }, // 'ONLY_REGISTERED' | 'FILTERED' | 'ALL'
            { name: 'totvs_sync_exclude_keywords', type: "VARCHAR(500) DEFAULT 'BOLSISTA, BOLSA, ESTAGIARIO, ESTAGIO, PROJETO, CONVENIO, AUTONOMO, TERCEIRIZADO, EXTERNO'" },
            { name: 'totvs_sync_allowed_departments', type: "TEXT DEFAULT NULL" },
            { name: 'totvs_sync_auto_create_collaborators', type: "TINYINT(1) DEFAULT 0" }
        ];

        for (const col of columnsToAdd) {
            const [rows] = await db.query(`SHOW COLUMNS FROM app_settings LIKE '${col.name}'`);
            if (rows.length === 0) {
                await db.query(`ALTER TABLE app_settings ADD COLUMN ${col.name} ${col.type}`);
                console.log(`[Migration] Added column ${col.name} to app_settings.`);
            }
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for TOTVS RM sync filters:', error);
    }
}

module.exports = { runMigration };
