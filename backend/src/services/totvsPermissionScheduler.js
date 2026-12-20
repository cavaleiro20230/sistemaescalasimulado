const cron = require('node-cron');
const db = require('../config/db');
const { sendTotvsPermissionPendingEmail } = require('./emailService');

/**
 * Service to automatically check TOTVS RM permission inconsistencies and notify administrators via email.
 */

const getTotvsPermissionsPendingList = async () => {
    // 1. Fetch system settings
    const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
    if (settingsRows.length === 0) return { checked: false, reason: 'Configurações do sistema não encontradas.', pendingList: [], settings: null };

    const settings = settingsRows[0];

    // 2. Query users with their assigned permissions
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

    const pendingList = [];

    users.forEach(user => {
        const userPerms = user.permissions ? user.permissions.split(',') : [];
        const hasManage = userPerms.includes('totvs:manage');
        const hasSync = userPerms.includes('totvs:sync');
        const isBlocked = !!user.is_blocked;

        // Scenario 1: User is blocked but still holds active TOTVS RM permissions
        if (isBlocked && (hasManage || hasSync)) {
            pendingList.push({
                id: user.id,
                name: user.name,
                username: user.username,
                email: user.email,
                department: user.department || 'Geral',
                issue: 'Usuário bloqueado no sistema, porém com permissão TOTVS RM ativa (Revogação pendente)'
            });
        }

        // Scenario 2: Active user in RH/TI/ADMIN/MANAGEMENT missing TOTVS permissions
        const isTargetDept = ['RH', 'RECURSOS HUMANOS', 'TI', 'TECNOLOGIA DA INFORMACAO', 'ADMINISTRATIVO', 'FINANCEIRO', 'DIRECAO'].includes((user.department || '').toUpperCase());
        if (!isBlocked && isTargetDept && !hasManage && !hasSync) {
            pendingList.push({
                id: user.id,
                name: user.name,
                username: user.username,
                email: user.email,
                department: user.department || 'Geral',
                issue: 'Usuário ativo do setor de gestão sem permissão de integração TOTVS RM configurada'
            });
        }
    });

    // 3. Query collaborators vs users to see if any active collaborator is missing a user permission
    const [collaborators] = await db.query('SELECT name, department FROM collaborators');
    const userNamesSet = new Set(users.filter(u => !u.is_blocked).map(u => u.name.trim().toLowerCase()));

    collaborators.forEach(collab => {
        if (!userNamesSet.has(collab.name.trim().toLowerCase())) {
            const exists = pendingList.some(p => p.name.trim().toLowerCase() === collab.name.trim().toLowerCase());
            if (!exists) {
                pendingList.push({
                    id: 0,
                    name: collab.name,
                    username: '--',
                    email: '--',
                    department: collab.department || 'Geral',
                    issue: 'Colaborador cadastrado na escala sem conta de usuário vinculada com acesso ao TOTVS'
                });
            }
        }
    });

    return {
        checked: true,
        pendingList,
        settings
    };
};

const checkTotvsPermissionsAndNotify = async (forceSend = false) => {
    try {
        const { checked, reason, pendingList, settings } = await getTotvsPermissionsPendingList();
        if (!checked || !settings) return { checked: false, reason };

        // Guard: Se a integração TOTVS RM estiver desativada, não executa o alerta
        if (!settings.totvs_enabled) {
            console.log('[TOTVS Cron] Integração TOTVS RM está desativada. Verificação de permissões abortada.');
            return { checked: false, reason: 'Integração TOTVS RM desativada', pendingCount: pendingList.length };
        }

        // Guard: Se o alerta de pendências de permissão do TOTVS RM estiver desativado e não for forçado
        if (!settings.totvs_permission_alerts_enabled && !forceSend) {
            console.log('[TOTVS Cron] Alertas automáticos de pendências de permissão TOTVS RM estão desativados nas configurações.');
            return { checked: false, reason: 'Alertas de permissões TOTVS RM desativados', pendingCount: pendingList.length };
        }

        const timezone = settings.timezone || 'America/Sao_Paulo';

        // Get current date string in configured timezone
        const now = new Date();
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            year: 'numeric', month: '2-digit', day: '2-digit'
        });
        const parts = formatter.formatToParts(now);
        const dp = {};
        parts.forEach(p => dp[p.type] = p.value);
        const todayStr = `${dp.year}-${dp.month}-${dp.day}`;

        if (pendingList.length === 0) {
            console.log('[TOTVS Cron] Nenhuma pendência de permissão encontrada no sistema.');
            return { checked: true, pendingCount: 0, emailSent: false, pendingList: [] };
        }

        console.log(`[TOTVS Cron] Identificados ${pendingList.length} usuários/colaboradores com pendências de permissão TOTVS RM.`);

        // Check if notification was already sent today (unless forced)
        if (!forceSend) {
            const [alreadySent] = await db.query(
                'SELECT id FROM audit_logs WHERE action_type = "TOTVS_PERMISSIONS_ALERT_SENT" AND DATE(timestamp) = ?',
                [todayStr]
            );

            if (alreadySent.length > 0) {
                console.log(`[TOTVS Cron] Alerta de pendências já foi enviado hoje (${todayStr}). Pulando envio duplicado.`);
                return { checked: true, pendingCount: pendingList.length, emailSent: false, reason: 'Alerta já enviado hoje', pendingList };
            }
        }

        // Build list of administrator email recipients
        const recipientSet = new Set();

        if (settings.hrEmail) {
            recipientSet.add(settings.hrEmail.trim());
        }

        if (settings.totvs_alert_emails) {
            const extraEmails = settings.totvs_alert_emails.split(/[,;]/).map(e => e.trim()).filter(Boolean);
            extraEmails.forEach(e => recipientSet.add(e));
        }

        // Also add SuperAdmins emails
        const [superAdmins] = await db.query("SELECT email FROM users WHERE department = 'SYSTEM' OR username = 'super.admin'");
        superAdmins.forEach(sa => {
            if (sa.email && sa.email.includes('@')) recipientSet.add(sa.email.trim());
        });

        const recipients = Array.from(recipientSet);

        if (recipients.length === 0) {
            console.warn('[TOTVS Cron] Não há e-mails de administradores cadastrados para receber o alerta de permissões.');
            return { checked: true, pendingCount: pendingList.length, emailSent: false, error: 'Nenhum e-mail de administrador configurado', pendingList };
        }

        // Send Email
        await sendTotvsPermissionPendingEmail(recipients, pendingList, settings);

        // Audit Log
        const logDetails = `Alerta de pendência de permissão TOTVS RM enviado via e-mail para ${recipients.join(', ')} (${pendingList.length} itens detectados).`;
        await db.query(
            'INSERT INTO audit_logs (user_id, action_type, details, timestamp) VALUES (NULL, "TOTVS_PERMISSIONS_ALERT_SENT", ?, NOW())',
            [logDetails]
        );

        console.log(`[TOTVS Cron] E-mail de alerta enviado com sucesso para ${recipients.length} destinatário(s).`);
        return { checked: true, pendingCount: pendingList.length, emailSent: true, recipients, pendingList };

    } catch (error) {
        console.error('[TOTVS Cron Error] Erro ao verificar pendências de permissão TOTVS:', error);
        return { checked: false, error: error.message };
    }
};

const init = () => {
    console.log('[TOTVS Cron] Agendador de verificação de permissões TOTVS RM inicializado.');

    // Roda diariamente às 09:00 AM (e também faz checagem de hora em hora caso haja divergência)
    cron.schedule('0 9 * * *', async () => {
        console.log('[TOTVS Cron] Executando verificação diária das 09:00 AM...');
        await checkTotvsPermissionsAndNotify();
    });

    // Também verifica a cada 6 horas para garantir resposta rápida
    cron.schedule('0 */6 * * *', async () => {
        await checkTotvsPermissionsAndNotify();
    });
};

module.exports = {
    init,
    checkTotvsPermissionsAndNotify,
    getTotvsPermissionsPendingList
};
