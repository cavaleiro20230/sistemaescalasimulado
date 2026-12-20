const db = require('../config/db');

async function runMigration() {
    try {
        const permissions = [
            {
                name: 'totvs:manage',
                description: 'Acessar e Gerenciar Integração ERP TOTVS RM (Configurações e Alertas)',
                category: 'TOTVS RM'
            },
            {
                name: 'totvs:sync',
                description: 'Executar Sincronização de Colaboradores e Exportação para TOTVS RM',
                category: 'TOTVS RM'
            }
        ];

        for (const p of permissions) {
            const [rows] = await db.query('SELECT id FROM permissions WHERE name = ?', [p.name]);
            if (rows.length === 0) {
                await db.query(
                    'INSERT INTO permissions (name, description, category) VALUES (?, ?, ?)',
                    [p.name, p.description, p.category]
                );
                console.log(`[Migration] Permission '${p.name}' created.`);
            }
        }
    } catch (error) {
        console.error('[Migration Error] Failed to seed TOTVS permissions:', error.message);
    }
}

module.exports = { runMigration };
