const db = require('../config/db');
const auditService = require('../services/auditService');

const getAllPermissions = async (req, res) => {
    try {
        const [permissions] = await db.query(
            `SELECT id, name, description, category
             FROM permissions
             WHERE LOWER(name) NOT LIKE 'condominium:%'
               AND name NOT IN ('condominium:manage', 'condominium:broadcast')
             ORDER BY category, id`
        );
        res.json(permissions);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching permissions', error: error.message });
    }
};

const getTotvsUsersPermissions = async (req, res) => {
    try {
        const query = `
            SELECT 
                u.id, 
                u.name, 
                u.username, 
                u.email, 
                u.department,
                u.is_blocked,
                GROUP_CONCAT(p.name) AS permissions
            FROM users u
            LEFT JOIN user_permissions up ON u.id = up.user_id
            LEFT JOIN permissions p ON up.permission_id = p.id
            WHERE u.department != 'PENDENTE_LDAP' OR u.department IS NULL
            GROUP BY u.id
            ORDER BY u.name;
        `;
        const [users] = await db.query(query);
        
        const result = users.map(user => {
            const userPerms = user.permissions ? user.permissions.split(',') : [];
            return {
                id: user.id,
                name: user.name,
                username: user.username,
                email: user.email,
                department: user.department || 'Geral',
                is_blocked: !!user.is_blocked,
                totvs_manage: userPerms.includes('totvs:manage'),
                totvs_sync: userPerms.includes('totvs:sync'),
                all_permissions: userPerms
            };
        });

        res.json(result);
    } catch (error) {
        console.error('Error fetching TOTVS users permissions:', error);
        res.status(500).json({ message: 'Erro ao buscar permissões TOTVS dos usuários.', error: error.message });
    }
};

const updateTotvsUserPermission = async (req, res) => {
    const { userId } = req.params;
    const { totvs_manage, totvs_sync } = req.body;

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        // Get target user details and old permissions for audit
        const [targetRows] = await connection.query(
            `SELECT u.name, u.username, GROUP_CONCAT(p.name) as permissions 
             FROM users u 
             LEFT JOIN user_permissions up ON u.id = up.user_id 
             LEFT JOIN permissions p ON up.permission_id = p.id 
             WHERE u.id = ? 
             GROUP BY u.id`,
            [userId]
        );
        const targetUser = targetRows[0];
        const oldPerms = targetUser && targetUser.permissions ? targetUser.permissions.split(',') : [];
        const oldManage = oldPerms.includes('totvs:manage');
        const oldSync = oldPerms.includes('totvs:sync');

        // 1. Get IDs of totvs:manage and totvs:sync permissions
        const [permRows] = await connection.query(
            "SELECT id, name FROM permissions WHERE name IN ('totvs:manage', 'totvs:sync')"
        );
        const permMap = {};
        permRows.forEach(p => { permMap[p.name] = p.id; });

        // 2. Remove existing totvs permissions for this user
        const targetPermIds = Object.values(permMap);
        if (targetPermIds.length > 0) {
            await connection.query(
                'DELETE FROM user_permissions WHERE user_id = ? AND permission_id IN (?)',
                [userId, targetPermIds]
            );
        }

        // 3. Insert newly enabled permissions
        const toInsert = [];
        if (totvs_manage && permMap['totvs:manage']) {
            toInsert.push([userId, permMap['totvs:manage']]);
        }
        if (totvs_sync && permMap['totvs:sync']) {
            toInsert.push([userId, permMap['totvs:sync']]);
        }

        if (toInsert.length > 0) {
            await connection.query('INSERT INTO user_permissions (user_id, permission_id) VALUES ?', [toInsert]);
        }

        await connection.commit();

        const changes = [];
        if (oldManage !== !!totvs_manage) {
            changes.push(`Gerenciamento TOTVS ('totvs:manage'): ${oldManage ? 'CONCEDIDO' : 'REVOGADO'} ➔ ${totvs_manage ? 'CONCEDIDO' : 'REVOGADO'}`);
        }
        if (oldSync !== !!totvs_sync) {
            changes.push(`Sincronização TOTVS ('totvs:sync'): ${oldSync ? 'CONCEDIDO' : 'REVOGADO'} ➔ ${totvs_sync ? 'CONCEDIDO' : 'REVOGADO'}`);
        }

        const userNameStr = targetUser ? `'${targetUser.name}' (@${targetUser.username})` : `ID ${userId}`;
        await auditService.logAction(
            req.user.id,
            'PERMISSION_UPDATE',
            `Alterou permissões TOTVS RM do colaborador ${userNameStr}: ${changes.length > 0 ? changes.join(' | ') : 'Sem alteração de estado'}`
        );

        res.json({ success: true, message: 'Permissões TOTVS atualizadas com sucesso.' });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error('Error updating TOTVS user permission:', error);
        res.status(500).json({ message: 'Erro ao salvar permissão do usuário.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

const bulkUpdateTotvsPermissions = async (req, res) => {
    const { userIds, totvs_manage, totvs_sync } = req.body;
    if (!Array.isArray(userIds) || userIds.length === 0) {
        return res.status(400).json({ message: 'Selecione pelo menos um usuário.' });
    }

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        // Get target users names for audit
        const [targetUsers] = await connection.query('SELECT name, username FROM users WHERE id IN (?)', [userIds]);
        const userNames = targetUsers.map(u => `${u.name} (@${u.username})`).join(', ');

        const [permRows] = await connection.query(
            "SELECT id, name FROM permissions WHERE name IN ('totvs:manage', 'totvs:sync')"
        );
        const permMap = {};
        permRows.forEach(p => { permMap[p.name] = p.id; });
        const targetPermIds = Object.values(permMap);

        for (const userId of userIds) {
            if (targetPermIds.length > 0) {
                await connection.query(
                    'DELETE FROM user_permissions WHERE user_id = ? AND permission_id IN (?)',
                    [userId, targetPermIds]
                );
            }

            const toInsert = [];
            if (totvs_manage && permMap['totvs:manage']) {
                toInsert.push([userId, permMap['totvs:manage']]);
            }
            if (totvs_sync && permMap['totvs:sync']) {
                toInsert.push([userId, permMap['totvs:sync']]);
            }

            if (toInsert.length > 0) {
                await connection.query('INSERT INTO user_permissions (user_id, permission_id) VALUES ?', [toInsert]);
            }
        }

        await connection.commit();

        await auditService.logAction(
            req.user.id,
            'PERMISSION_UPDATE',
            `Atualização em lote de permissões TOTVS RM para ${userIds.length} colaborador(es) [${userNames}]: totvs:manage=${totvs_manage ? 'SIM' : 'NÃO'}, totvs:sync=${totvs_sync ? 'SIM' : 'NÃO'}`
        );

        res.json({ success: true, message: `Permissões TOTVS atualizadas para ${userIds.length} usuários.` });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error('Error bulk updating TOTVS permissions:', error);
        res.status(500).json({ message: 'Erro ao atualizar permissões em lote.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

module.exports = {
    getAllPermissions,
    getTotvsUsersPermissions,
    updateTotvsUserPermission,
    bulkUpdateTotvsPermissions
};
