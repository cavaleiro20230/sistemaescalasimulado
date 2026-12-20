const db = require('../config/db');
const bcrypt = require('bcryptjs');
const auditService = require('../services/auditService');
const emailService = require('../services/emailService');

const getAllUsers = async (req, res) => {
    try {
        const query = `
            SELECT u.*, GROUP_CONCAT(p.name) AS permissions
            FROM users u
            LEFT JOIN user_permissions up ON u.id = up.user_id
            LEFT JOIN permissions p ON up.permission_id = p.id
            GROUP BY u.id
            ORDER BY u.name;
        `;
        const [users] = await db.query(query);
        const processedUsers = users.map(user => {
            let managed_departments = [];
            if (user.managed_departments) {
                try {
                    managed_departments = JSON.parse(user.managed_departments);
                } catch (e) {
                    managed_departments = [];
                }
            }
            return {
                ...user,
                managed_departments,
                is_blocked: !!user.is_blocked,
                permissions: user.permissions
                    ? user.permissions.split(',').filter(p => !p.toLowerCase().startsWith('condominium:'))
                    : []
            };
        });
        res.json(processedUsers);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching users', error: error.message });
    }
};

const createUser = async (req, res) => {
    const { username, name, email, password, department, permissions = [], sendWelcomeEmail = false, managed_departments = [] } = req.body;

    if (!username || !name || !email || !department) {
        return res.status(400).json({ message: 'Campos obrigatórios ausentes.' });
    }

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const [existing] = await connection.query('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
        if (existing.length > 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Usuário ou E-mail já cadastrado.' });
        }

        const initialPassword = password || `femar${Math.floor(1000 + Math.random() * 9000)}`;
        const hashedPassword = await bcrypt.hash(initialPassword, 10);
        
        const managedDeptsStr = JSON.stringify(managed_departments);

        const [result] = await connection.query(
            'INSERT INTO users (username, name, email, password, department, managed_departments, must_change_password) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [username, name, email, hashedPassword, department, managedDeptsStr, 1]
        );
        const newUserId = result.insertId;

        const sanitizedPermissions = (permissions || []).filter(p => typeof p === 'string' && !p.toLowerCase().startsWith('condominium:'));

        if (sanitizedPermissions.length > 0) {
            const [permissionRows] = await connection.query('SELECT id FROM permissions WHERE name IN (?)', [sanitizedPermissions]);
            const permissionValues = permissionRows.map(p => [newUserId, p.id]);
            if (permissionValues.length > 0) {
                await connection.query('INSERT INTO user_permissions (user_id, permission_id) VALUES ?', [permissionValues]);
            }
        }
        
        // Commit transaction before external calls and audit logs
        await connection.commit();
        
        await auditService.logAction(req.user.id, 'USER_CREATE', `Created user '${username}' (ID: ${newUserId}). Email: ${email}`);
        
        // Disparar e-mail se solicitado
        if (sendWelcomeEmail) {
            try {
                // Buscamos as configurações SMTP atuais antes de enviar
                const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
                if (settingsRows.length > 0 && settingsRows[0].smtpHost && settingsRows[0].smtpUser) {
                    await emailService.sendWelcomeEmail({
                        settings: settingsRows[0],
                        userEmail: email,
                        userName: name,
                        username: username,
                        tempPassword: initialPassword
                    });
                } else {
                    console.warn("SMTP não configurado. E-mail de boas-vindas não enviado.");
                }
            } catch (emailErr) {
                console.error("Erro ao enviar e-mail de boas-vindas:", emailErr.message);
                await auditService.logAction(req.user.id, 'USER_CREATE_EMAIL_FAIL', `Welcome email failed for ${username}: ${emailErr.message}`);
            }
        }

        res.status(201).json({ id: newUserId, username, name, email, department, permissions });

    } catch (error) {
        if (connection) await connection.rollback();
        res.status(500).json({ message: 'Error creating user', error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

const updateUser = async (req, res) => {
    const { id } = req.params;
    const { name, email, department, permissions = [], managed_departments = [], is_blocked } = req.body;
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const managedDeptsStr = JSON.stringify(managed_departments);
        
        // Fetch target user previous details & permissions for detailed audit
        const [oldUserRows] = await connection.query(
            `SELECT u.id, u.name, u.username, u.email, GROUP_CONCAT(p.name) as permissions 
             FROM users u 
             LEFT JOIN user_permissions up ON u.id = up.user_id 
             LEFT JOIN permissions p ON up.permission_id = p.id 
             WHERE u.id = ? 
             GROUP BY u.id`,
            [id]
        );
        const oldUser = oldUserRows[0];
        const oldPermissions = oldUser && oldUser.permissions ? oldUser.permissions.split(',') : [];

        // Tentamos atualizar com is_blocked, se falhar (coluna não existe), atualizamos sem ela
        try {
            const isBlockedValue = is_blocked ? 1 : 0;
            await connection.query('UPDATE users SET name = ?, email = ?, department = ?, managed_departments = ?, is_blocked = ? WHERE id = ?', [name, email, department, managedDeptsStr, isBlockedValue, id]);
        } catch (err) {
            // Se o erro for de coluna inexistente (ER_BAD_FIELD_ERROR), tenta sem is_blocked
            if (err.code === 'ER_BAD_FIELD_ERROR') {
                await connection.query('UPDATE users SET name = ?, email = ?, department = ?, managed_departments = ? WHERE id = ?', [name, email, department, managedDeptsStr, id]);
            } else {
                throw err;
            }
        }

        const sanitizedPermissions = (permissions || []).filter(p => typeof p === 'string' && !p.toLowerCase().startsWith('condominium:'));

        await connection.query('DELETE FROM user_permissions WHERE user_id = ?', [id]);
        if (sanitizedPermissions.length > 0) {
            const [pRows] = await connection.query('SELECT id FROM permissions WHERE name IN (?)', [sanitizedPermissions]);
            const pVals = pRows.map(p => [id, p.id]);
            if(pVals.length > 0) await connection.query('INSERT INTO user_permissions (user_id, permission_id) VALUES ?', [pVals]);
        }
        await connection.commit();

        // Detailed Audit Log for Permission Changes
        const addedPerms = permissions.filter(p => !oldPermissions.includes(p));
        const removedPerms = oldPermissions.filter(p => !permissions.includes(p));

        if (addedPerms.length > 0 || removedPerms.length > 0) {
            const detailsArr = [];
            if (addedPerms.length > 0) detailsArr.push(`Concedidas (+): [${addedPerms.join(', ')}]`);
            if (removedPerms.length > 0) detailsArr.push(`Revogadas (-): [${removedPerms.join(', ')}]`);

            const targetName = oldUser ? `${oldUser.name} (@${oldUser.username})` : `ID ${id}`;
            await auditService.logAction(
                req.user.id,
                'PERMISSION_UPDATE',
                `Alteração detalhada de permissões do usuário ${targetName}. ${detailsArr.join(' | ')}`
            );
        } else {
            await auditService.logAction(req.user.id, 'USER_UPDATE', `Atualizou cadastro do usuário ID: ${id}`);
        }

        res.json({ message: 'User updated successfully' });
    } catch (error) {
        if (connection) await connection.rollback();
        res.status(500).json({ message: 'Error updating user', error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

const deleteUser = async (req, res) => {
    const { id } = req.params;
    try {
        await db.query('DELETE FROM users WHERE id = ?', [id]);
        await auditService.logAction(req.user.id, 'USER_DELETE', `Deleted user ID: ${id}`);
        res.json({ message: 'User deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Error deleting user', error: error.message });
    }
};

const resetUserPassword = async (req, res) => {
    const { id } = req.params;
    const newPassword = `femar${Math.floor(1000 + Math.random() * 9000)}`;
    try {
        const hashed = await bcrypt.hash(newPassword, 10);
        await db.query('UPDATE users SET password = ?, must_change_password = 1 WHERE id = ?', [hashed, id]);
        
        // Fetch user email and send reset email
        const [userRows] = await db.query('SELECT email FROM users WHERE id = ?', [id]);
        if (userRows.length > 0 && userRows[0].email) {
            const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
            if (settingsRows.length > 0 && settingsRows[0].smtpHost && settingsRows[0].smtpUser) {
                try {
                    await emailService.sendPasswordResetEmail({
                        settings: settingsRows[0],
                        userEmail: userRows[0].email,
                        tempPassword: newPassword
                    });
                } catch (emailErr) {
                    console.error("Erro ao enviar e-mail de reset de senha:", emailErr.message);
                }
            }
        }

        res.json({ message: 'Password reset successfully', newPassword });
    } catch (error) {
        res.status(500).json({ message: 'Error resetting password', error: error.message });
    }
};

module.exports = { getAllUsers, createUser, updateUser, deleteUser, resetUserPassword };