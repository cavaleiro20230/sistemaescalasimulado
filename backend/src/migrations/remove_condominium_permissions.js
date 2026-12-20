const db = require('../config/db');

async function runMigration() {
    console.log('[Migration] Verificando remoção de permissões obsoletas de condomínio...');

    try {
        const [rows] = await db.query(
            `SELECT id, name FROM permissions
             WHERE name IN ('condominium:manage', 'condominium:broadcast')
                OR LOWER(name) LIKE 'condominium:%'`
        );

        if (rows.length === 0) {
            return;
        }

        const permIds = rows.map(r => r.id);
        const permNames = rows.map(r => r.name).join(', ');

        await db.query('DELETE FROM user_permissions WHERE permission_id IN (?)', [permIds]);
        const [delResult] = await db.query('DELETE FROM permissions WHERE id IN (?)', [permIds]);

        console.log(`[Migration] Permissões removidas (${delResult.affectedRows || 0} registro(s)): ${permNames}`);
    } catch (error) {
        console.error('[Migration] Erro na migration remove_condominium_permissions:', error.message);
    }
}

module.exports = { runMigration };
