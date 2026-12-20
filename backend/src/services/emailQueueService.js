const nodemailer = require('nodemailer');
const db = require('../config/db');
const auditService = require('./auditService');

let queueInterval = null;
let isProcessing = false;

/**
 * Cria um transporter SMTP dedicado para verificação/envio na fila (com timeouts seguros).
 */
function createQueueTransporter(settings) {
    const smtpHost = settings.smtpHost || process.env.EMAIL_SERVICE_HOST || 'smtp.gmail.com';
    const smtpPort = settings.smtpPort || process.env.EMAIL_SERVICE_PORT || 587;
    const smtpUser = settings.smtpUser || process.env.EMAIL_SERVICE_USER;
    const smtpPass = settings.smtpPass || process.env.EMAIL_SERVICE_PASS;
    const smtpEncryption = settings.smtpEncryption || process.env.EMAIL_SERVICE_ENCRYPTION;
    const smtpAuthType = settings.smtpAuthType || 'password';

    const isSecure = Number(smtpPort) === 465;

    let authObj = {};
    if (smtpAuthType === 'oauth2') {
        authObj = {
            type: 'OAuth2',
            user: smtpUser,
            clientId: settings.smtpOAuthClientId || process.env.SMTP_OAUTH_CLIENT_ID,
            clientSecret: settings.smtpOAuthClientSecret || process.env.SMTP_OAUTH_CLIENT_SECRET,
            refreshToken: settings.smtpOAuthRefreshToken || process.env.SMTP_OAUTH_REFRESH_TOKEN,
            accessToken: settings.smtpOAuthAccessToken || process.env.SMTP_OAUTH_ACCESS_TOKEN || undefined,
        };
        if (settings.smtpOAuthTenantId) {
            authObj.tenantId = settings.smtpOAuthTenantId;
        }
    } else {
        authObj = {
            user: smtpUser,
            pass: smtpPass,
        };
    }

    const transporterOptions = {
        host: smtpHost,
        port: Number(smtpPort),
        secure: isSecure,
        auth: authObj,
        tls: {
            rejectUnauthorized: false
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 25000
    };

    if (smtpAuthType === 'oauth2' && settings.smtpOAuthProvider === 'google') {
        transporterOptions.service = 'gmail';
    }

    if (!isSecure && (smtpEncryption === 'starttls' || settings.smtpEncryption === 'starttls')) {
        transporterOptions.tls.minVersion = 'TLSv1.2';
    }

    return nodemailer.createTransport(transporterOptions);
}

/**
 * Carrega as configurações atuais do banco (com fallback de variáveis de ambiente).
 */
async function getActiveSettings(providedSettings = null) {
    if (providedSettings && providedSettings.smtpHost && providedSettings.smtpUser) {
        return providedSettings;
    }
    const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const dbSettings = rows[0] || {};
    return {
        ...dbSettings,
        smtpHost: dbSettings.smtpHost || process.env.EMAIL_SERVICE_HOST,
        smtpPort: dbSettings.smtpPort || process.env.EMAIL_SERVICE_PORT || 587,
        smtpUser: dbSettings.smtpUser || process.env.EMAIL_SERVICE_USER,
        smtpPass: dbSettings.smtpPass || process.env.EMAIL_SERVICE_PASS,
        smtpEncryption: dbSettings.smtpEncryption || process.env.EMAIL_SERVICE_ENCRYPTION || 'starttls',
    };
}

/**
 * Serializa anexos do nodemailer para JSON seguro no banco.
 */
function serializeAttachments(attachments) {
    if (!Array.isArray(attachments) || attachments.length === 0) return null;
    try {
        const serialized = attachments.map(att => {
            const copy = { ...att };
            if (Buffer.isBuffer(copy.content)) {
                copy.content = copy.content.toString('base64');
                copy.encoding = 'base64';
            }
            return copy;
        });
        return JSON.stringify(serialized);
    } catch (e) {
        console.error('[EmailQueue] Erro ao serializar anexos:', e.message);
        return null;
    }
}

/**
 * Desserializa anexos salvos na fila.
 */
function deserializeAttachments(attachmentsJson) {
    if (!attachmentsJson) return [];
    try {
        const parsed = JSON.parse(attachmentsJson);
        if (!Array.isArray(parsed)) return [];
        return parsed.map(att => {
            if (att.encoding === 'base64' && typeof att.content === 'string') {
                return {
                    ...att,
                    content: Buffer.from(att.content, 'base64')
                };
            }
            return att;
        });
    } catch (e) {
        console.error('[EmailQueue] Erro ao desserializar anexos:', e.message);
        return [];
    }
}

/**
 * Atualiza o status de saúde do SMTP em app_settings.
 */
async function updateSmtpHealthState(status, errorMessage = null) {
    try {
        await db.query(`
            UPDATE app_settings 
            SET email_queue_last_smtp_status = ?,
                email_queue_last_smtp_check = NOW(),
                email_queue_last_error = ?
            WHERE id = 1
        `, [status, errorMessage ? String(errorMessage).slice(0, 2000) : null]);
    } catch (err) {
        // Silencioso caso a coluna ainda não exista em ambiente sem migração
    }
}

/**
 * Verifica ativamente se o servidor SMTP (ex: Outlook 365 / Gmail) está estável e aceitando conexões/autenticação.
 */
async function verifySmtpHealth(providedSettings = null) {
    const start = Date.now();
    const settings = await getActiveSettings(providedSettings);

    if (!settings.smtpHost || !settings.smtpUser) {
        const msg = 'Servidor SMTP ou usuário remetente não configurado.';
        await updateSmtpHealthState('UNKNOWN', msg);
        return { online: false, status: 'UNKNOWN', latencyMs: 0, host: settings.smtpHost || '', error: msg };
    }

    const transporter = createQueueTransporter(settings);
    try {
        await transporter.verify();
        const latencyMs = Date.now() - start;
        await updateSmtpHealthState('ONLINE', null);
        return {
            online: true,
            status: 'ONLINE',
            latencyMs,
            host: settings.smtpHost,
            error: null
        };
    } catch (error) {
        const latencyMs = Date.now() - start;
        await updateSmtpHealthState('UNSTABLE', error.message);
        return {
            online: false,
            status: 'UNSTABLE',
            latencyMs,
            host: settings.smtpHost,
            error: error.message
        };
    } finally {
        try {
            transporter.close();
        } catch (e) {}
    }
}

/**
 * Coloca um e-mail na fila de reenvio automático após falha no provedor SMTP.
 */
async function enqueueEmail({
    settings = null,
    mailOptions,
    emailType = 'GENERAL',
    contextLabel = null,
    error,
    triggeredByUserId = null
}) {
    const activeSettings = await getActiveSettings(settings);
    const retryInterval = Math.max(1, parseInt(activeSettings.email_queue_retry_interval_minutes, 10) || 5);
    const maxAttempts = activeSettings.email_queue_max_retries !== undefined && activeSettings.email_queue_max_retries !== null
        ? parseInt(activeSettings.email_queue_max_retries, 10)
        : 72;

    const toStr = Array.isArray(mailOptions.to) ? mailOptions.to.join(', ') : (mailOptions.to || '');
    const ccStr = Array.isArray(mailOptions.cc) ? mailOptions.cc.join(', ') : (mailOptions.cc || null);
    const attachmentsJson = serializeAttachments(mailOptions.attachments);
    const errorMsg = error ? (error.message || String(error)) : 'Falha temporária de comunicação SMTP';

    const [result] = await db.query(`
        INSERT INTO email_queue (
            email_type, context_label, recipient_to, recipient_cc, reply_to,
            subject, html_body, attachments_json, status, attempts, max_attempts,
            last_error, next_retry_at, triggered_by_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 1, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?)
    `, [
        emailType,
        contextLabel || mailOptions.subject,
        toStr,
        ccStr,
        mailOptions.replyTo || null,
        mailOptions.subject || 'Notificação do Sistema de Escalas',
        mailOptions.html || mailOptions.text || '',
        attachmentsJson,
        maxAttempts,
        errorMsg.slice(0, 4000),
        retryInterval,
        triggeredByUserId || null
    ]);

    await updateSmtpHealthState('UNSTABLE', errorMsg);

    await auditService.logAction(
        triggeredByUserId || null,
        'EMAIL_QUEUED',
        `E-mail (${emailType}) enfileirado para reenvio automático devido a instabilidade SMTP (${errorMsg}). Destinatário: ${toStr}`
    );

    console.warn(`[EmailQueue] E-mail #${result.insertId} (${emailType}) adicionado à fila de contingência. Próxima verificação em ${retryInterval} min.`);

    return {
        queued: true,
        queueId: result.insertId,
        retryIntervalMinutes: retryInterval,
        error: errorMsg
    };
}

/**
 * Processa os e-mails pendentes na fila caso o serviço SMTP esteja estabilizado.
 */
async function processQueue({ force = false, specificId = null, triggeredByUserId = null } = {}) {
    if (isProcessing) {
        return { processed: 0, sent: 0, failed: 0, busy: true, message: 'Processamento da fila já em andamento.' };
    }

    isProcessing = true;
    try {
        const settings = await getActiveSettings();

        let query = `
            SELECT * FROM email_queue
            WHERE status IN ('PENDING', 'RETRYING')
        `;
        const params = [];

        if (specificId) {
            query = `SELECT * FROM email_queue WHERE id = ? AND status != 'SENT'`;
            params.push(specificId);
        } else if (!force) {
            query += ` AND (next_retry_at IS NULL OR next_retry_at <= NOW())`;
        }

        query += ` ORDER BY created_at ASC LIMIT 50`;

        const [pendingItems] = await db.query(query, params);
        if (pendingItems.length === 0) {
            return { processed: 0, sent: 0, failed: 0, smtpOnline: true, message: 'Nenhum e-mail pendente na fila para envio no momento.' };
        }

        // 1. Verificar primeiro se o provedor SMTP (ex: Outlook 365) já voltou à estabilidade
        const health = await verifySmtpHealth(settings);
        const retryInterval = Math.max(1, parseInt(settings.email_queue_retry_interval_minutes, 10) || 5);

        if (!health.online) {
            console.warn(`[EmailQueue] Provedor SMTP (${health.host}) ainda instável/inacessível: ${health.error}. Adiando ${pendingItems.length} e-mail(s) por ${retryInterval} min.`);

            for (const item of pendingItems) {
                const newAttempts = item.attempts + 1;
                const exceededMax = item.max_attempts > 0 && newAttempts >= item.max_attempts;
                await db.query(`
                    UPDATE email_queue
                    SET attempts = ?,
                        status = ?,
                        last_error = ?,
                        next_retry_at = ?
                    WHERE id = ?
                `, [
                    newAttempts,
                    exceededMax ? 'FAILED' : 'RETRYING',
                    health.error ? String(health.error).slice(0, 4000) : 'Servidor SMTP inacessível',
                    exceededMax ? null : new Date(Date.now() + retryInterval * 60000),
                    item.id
                ]);
            }

            return {
                processed: pendingItems.length,
                sent: 0,
                failed: 0,
                smtpOnline: false,
                error: health.error,
                message: `O servidor SMTP (${health.host}) ainda está instável (${health.error}). Os e-mails permanecem na fila para nova tentativa em ${retryInterval} min.`
            };
        }

        // 2. O provedor SMTP está estável! Processar a fila
        console.log(`[EmailQueue] 🟢 Provedor SMTP (${health.host}) estabilizado (${health.latencyMs}ms). Enviando ${pendingItems.length} e-mail(s) da fila...`);
        const transporter = createQueueTransporter(settings);

        let sentCount = 0;
        let failedCount = 0;

        for (const item of pendingItems) {
            try {
                const mailOptions = {
                    from: `"Sistema de Escalas FEMAR" <${settings.smtpUser}>`,
                    to: item.recipient_to,
                    subject: item.subject,
                    html: item.html_body,
                };

                if (item.recipient_cc) mailOptions.cc = item.recipient_cc;
                if (item.reply_to) mailOptions.replyTo = item.reply_to;

                const attachments = deserializeAttachments(item.attachments_json);
                if (attachments.length > 0) {
                    mailOptions.attachments = attachments;
                }

                await transporter.sendMail(mailOptions);

                await db.query(`
                    UPDATE email_queue
                    SET status = 'SENT',
                        sent_at = NOW(),
                        attempts = attempts + 1,
                        last_error = NULL,
                        next_retry_at = NULL
                    WHERE id = ?
                `, [item.id]);

                sentCount++;
                await auditService.logAction(
                    triggeredByUserId || item.triggered_by_user_id || null,
                    'EMAIL_QUEUE_SENT',
                    `E-mail da fila #${item.id} ("${item.subject}") enviado com sucesso após estabilização SMTP para ${item.recipient_to}.`
                );
            } catch (sendErr) {
                const newAttempts = item.attempts + 1;
                const exceededMax = item.max_attempts > 0 && newAttempts >= item.max_attempts;

                await db.query(`
                    UPDATE email_queue
                    SET attempts = ?,
                        status = ?,
                        last_error = ?,
                        next_retry_at = ?
                    WHERE id = ?
                `, [
                    newAttempts,
                    exceededMax ? 'FAILED' : 'RETRYING',
                    sendErr.message ? String(sendErr.message).slice(0, 4000) : 'Erro ao reenviar',
                    exceededMax ? null : new Date(Date.now() + retryInterval * 60000),
                    item.id
                ]);

                failedCount++;
                await updateSmtpHealthState('UNSTABLE', sendErr.message);
            }
        }

        try {
            transporter.close();
        } catch (e) {}

        return {
            processed: pendingItems.length,
            sent: sentCount,
            failed: failedCount,
            smtpOnline: true,
            message: `${sentCount} e-mail(s) reenviado(s) com sucesso${failedCount > 0 ? `, ${failedCount} mantido(s) para nova tentativa` : '!'}`
        };
    } catch (err) {
        console.error('[EmailQueue] Erro ao processar fila de e-mails:', err.message);
        return { processed: 0, sent: 0, failed: 0, error: err.message, message: err.message };
    } finally {
        isProcessing = false;
    }
}

/**
 * Retorna resumo e itens da fila para exibição nas Configurações.
 */
async function getQueueStatusAndItems() {
    try {
        const [settingsRows] = await db.query(`
            SELECT email_queue_enabled, email_queue_retry_interval_minutes, email_queue_max_retries,
                   email_queue_last_smtp_status, email_queue_last_smtp_check, email_queue_last_error,
                   smtpHost
            FROM app_settings LIMIT 1
        `);
        const settings = settingsRows[0] || {};

        const [countsRows] = await db.query(`
            SELECT 
                SUM(CASE WHEN status IN ('PENDING', 'RETRYING') THEN 1 ELSE 0 END) AS pendingCount,
                SUM(CASE WHEN status = 'SENT' THEN 1 ELSE 0 END) AS sentCount,
                SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failedCount
            FROM email_queue
        `);
        const counts = countsRows[0] || {};

        const [items] = await db.query(`
            SELECT id, email_type, context_label, recipient_to, recipient_cc, subject,
                   status, attempts, max_attempts, last_error, next_retry_at, created_at, sent_at,
                   CASE WHEN attachments_json IS NOT NULL AND attachments_json != '' THEN 1 ELSE 0 END AS has_attachments
            FROM email_queue
            ORDER BY 
                CASE WHEN status IN ('PENDING', 'RETRYING') THEN 0 WHEN status = 'FAILED' THEN 1 ELSE 2 END ASC,
                created_at DESC
            LIMIT 100
        `);

        return {
            smtpStatus: settings.email_queue_last_smtp_status || 'UNKNOWN',
            lastSmtpCheck: settings.email_queue_last_smtp_check || null,
            lastError: settings.email_queue_last_error || null,
            smtpHost: settings.smtpHost || '',
            pendingCount: Number(counts.pendingCount || 0),
            sentCount: Number(counts.sentCount || 0),
            failedCount: Number(counts.failedCount || 0),
            items
        };
    } catch (err) {
        console.error('[EmailQueue] Erro ao carregar fila de e-mails:', err.message);
        return {
            smtpStatus: 'UNKNOWN',
            lastSmtpCheck: null,
            lastError: null,
            smtpHost: '',
            pendingCount: 0,
            sentCount: 0,
            failedCount: 0,
            items: []
        };
    }
}

/**
 * Remove ou cancela um item específico da fila.
 */
async function deleteQueueItem(id) {
    await db.query('DELETE FROM email_queue WHERE id = ?', [id]);
}

/**
 * Limpa histórico de e-mails já enviados ou cancelados.
 */
async function clearCompletedItems() {
    const [res] = await db.query("DELETE FROM email_queue WHERE status IN ('SENT', 'CANCELLED')");
    return res.affectedRows || 0;
}

/**
 * Inicializa o worker periódico da fila de e-mails (verifica a cada 60 segundos).
 */
function init() {
    console.log('[EmailQueue] Inicializando monitor da Fila de Contingência SMTP / Reenvio Automático...');

    if (queueInterval) clearInterval(queueInterval);

    // Checagem inicial 15 segundos após boot para reenviar pendências de antes de um restart
    setTimeout(async () => {
        try {
            const [rows] = await db.query("SELECT email_queue_enabled FROM app_settings LIMIT 1");
            const enabled = rows[0] ? Boolean(rows[0].email_queue_enabled) : true;
            if (enabled) {
                await processQueue({ force: false });
            }
        } catch (e) {}
    }, 15000);

    // Worker a cada 60 segundos
    queueInterval = setInterval(async () => {
        try {
            const [rows] = await db.query("SELECT email_queue_enabled FROM app_settings LIMIT 1");
            const enabled = rows[0] ? Boolean(rows[0].email_queue_enabled) : true;
            if (!enabled) return;

            const [dueRows] = await db.query(`
                SELECT COUNT(*) as total FROM email_queue
                WHERE status IN ('PENDING', 'RETRYING')
                  AND (next_retry_at IS NULL OR next_retry_at <= NOW())
            `);
            if (dueRows[0] && dueRows[0].total > 0) {
                await processQueue({ force: false });
            }
        } catch (err) {
            // Silencioso para não poluir console caso banco esteja reiniciando
        }
    }, 60000);
}

module.exports = {
    init,
    verifySmtpHealth,
    enqueueEmail,
    processQueue,
    getQueueStatusAndItems,
    deleteQueueItem,
    clearCompletedItems
};
