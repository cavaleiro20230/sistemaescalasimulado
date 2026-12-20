const dns = require('dns').promises;
const net = require('net');
const db = require('../config/db');
const emailService = require('./emailService');
const auditService = require('./auditService');

let heartbeatInterval = null;
let serverBootTime = new Date();
let lastDetectedDowntimeMinutes = 0;
let lastDetectedShutdownReason = null;

// Estados do Monitor de Rede
let currentNetworkStatus = 'ONLINE';
let networkOutageStartedAt = null;
let consecutiveNetworkFailures = 0;
let lastNetworkDowntimeMinutes = 0;
let lastNetworkRestoredAt = null;

/**
 * Testa conectividade de rede externa via DNS e socket TCP.
 */
async function probeNetworkConnectivity(smtpHost = null) {
    const startTime = Date.now();
    const domainsToTest = [];
    if (smtpHost && !smtpHost.includes('localhost') && !smtpHost.includes('127.0.0.1')) {
        domainsToTest.push(smtpHost);
    }
    domainsToTest.push('dns.google', '1.1.1.1');

    for (const domain of domainsToTest) {
        try {
            await Promise.race([
                dns.lookup(domain),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout DNS')), 3500))
            ]);
            const latencyMs = Date.now() - startTime;
            return { connected: true, target: domain, latencyMs };
        } catch (e) {
            // Tenta o próximo alvo
        }
    }

    // Fallback: Conexão direta por Socket TCP na porta 53 (Google DNS / Cloudflare)
    const socketPromise = new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(3000);
        socket.on('connect', () => {
            socket.destroy();
            resolve(true);
        });
        socket.on('error', () => {
            socket.destroy();
            resolve(false);
        });
        socket.on('timeout', () => {
            socket.destroy();
            resolve(false);
        });
        socket.connect(53, '8.8.8.8');
    });

    const isConnected = await socketPromise;
    const latencyMs = Date.now() - startTime;
    return { connected: isConnected, target: '8.8.8.8:53', latencyMs };
}

const isFlagEnabled = (val) => val === 1 || val === true || val === '1';

/**
 * Coleta a lista de e-mails destinatários de acordo com as preferências configuradas.
 */
async function getRecipientsList(settings = null) {
    if (!settings) {
        const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        settings = rows[0] || {};
    }

    const emailSet = new Set();
    const details = {
        admins: [],
        managers: [],
        hr: settings.hrEmail || '',
        additional: []
    };

    // 1. Notificar Administradores e SuperAdmins
    if (isFlagEnabled(settings.system_recovery_notify_admins)) {
        try {
            const [adminUsers] = await db.query(`
                SELECT DISTINCT u.email, u.name 
                FROM users u
                LEFT JOIN user_permissions up ON u.id = up.user_id
                LEFT JOIN permissions p ON up.permission_id = p.id
                WHERE u.email IS NOT NULL AND u.email != '' 
                  AND (u.username = 'super.admin' OR p.name IN ('settings:manage:smtp', 'system:backup', 'settings:read'))
            `);
            for (const admin of adminUsers) {
                if (admin.email && admin.email.includes('@')) {
                    const cleanEmail = admin.email.trim().toLowerCase();
                    emailSet.add(cleanEmail);
                    details.admins.push({ email: cleanEmail, name: admin.name });
                }
            }
        } catch (err) {
            console.error('[SystemRecovery] Erro ao buscar administradores:', err.message);
        }
    }

    // 2. Notificar Gestores / Coordenadores de Setores
    if (isFlagEnabled(settings.system_recovery_notify_managers)) {
        try {
            // E-mails cadastrados nos setores
            const [deptRows] = await db.query(`
                SELECT name, manager_email 
                FROM departments 
                WHERE manager_email IS NOT NULL AND manager_email != ''
            `);
            for (const d of deptRows) {
                const emails = (d.manager_email || '').split(/[,;]/);
                for (const em of emails) {
                    const clean = em.trim().toLowerCase();
                    if (clean && clean.includes('@')) {
                        emailSet.add(clean);
                        details.managers.push({ email: clean, department: d.name });
                    }
                }
            }

            // Usuários com permissão de chefia / aprovação de escala
            const [managerUsers] = await db.query(`
                SELECT DISTINCT u.email, u.name, u.department 
                FROM users u
                INNER JOIN user_permissions up ON u.id = up.user_id
                INNER JOIN permissions p ON up.permission_id = p.id
                WHERE u.email IS NOT NULL AND u.email != '' 
                  AND p.name IN ('schedule:publish', 'schedule:request-approval', 'schedule:edit:all')
            `);
            for (const m of managerUsers) {
                if (m.email && m.email.includes('@')) {
                    const cleanEmail = m.email.trim().toLowerCase();
                    emailSet.add(cleanEmail);
                    if (!details.managers.some(item => item.email === cleanEmail)) {
                        details.managers.push({ email: cleanEmail, name: m.name, department: m.department });
                    }
                }
            }
        } catch (err) {
            console.error('[SystemRecovery] Erro ao buscar gestores:', err.message);
        }
    }

    // 3. E-mail do RH
    if (isFlagEnabled(settings.system_recovery_notify_hr) && settings.hrEmail) {
        const hrClean = settings.hrEmail.trim().toLowerCase();
        if (hrClean.includes('@')) {
            emailSet.add(hrClean);
        }
    }

    // 4. E-mails Adicionais
    if (settings.system_recovery_additional_emails) {
        const additionalList = settings.system_recovery_additional_emails.split(/[,;\n]/);
        for (const item of additionalList) {
            const clean = item.trim().toLowerCase();
            if (clean && clean.includes('@')) {
                emailSet.add(clean);
                details.additional.push(clean);
            }
        }
    }

    return {
        recipients: Array.from(emailSet),
        details,
        total: emailSet.size
    };
}

/**
 * Inicializa o monitoramento de recuperação de sistema e queda de rede.
 */
async function init() {
    serverBootTime = new Date();
    console.log('[SystemRecovery] Inicializando monitor de disponibilidade, energia e conectividade de rede...');

    try {
        // Garantir que a tabela e registro inicial existam
        await db.query(`
            CREATE TABLE IF NOT EXISTS system_heartbeat (
                id INT NOT NULL AUTO_INCREMENT,
                last_heartbeat DATETIME NOT NULL,
                server_status VARCHAR(50) NOT NULL DEFAULT 'ONLINE',
                network_status VARCHAR(50) NOT NULL DEFAULT 'ONLINE',
                network_outage_started_at DATETIME DEFAULT NULL,
                last_network_notification_sent_at DATETIME DEFAULT NULL,
                boot_timestamp DATETIME NOT NULL,
                shutdown_timestamp DATETIME DEFAULT NULL,
                shutdown_reason VARCHAR(255) DEFAULT NULL,
                last_notification_sent_at DATETIME DEFAULT NULL,
                PRIMARY KEY (id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        const [hbRows] = await db.query('SELECT * FROM system_heartbeat WHERE id = 1');
        
        if (hbRows.length > 0) {
            const previousRecord = hbRows[0];
            const previousHeartbeat = new Date(previousRecord.last_heartbeat);
            const now = new Date();

            const downtimeMs = now.getTime() - previousHeartbeat.getTime();
            const downtimeMinutes = Math.max(0, Math.round(downtimeMs / 60000));
            lastDetectedDowntimeMinutes = downtimeMinutes;

            const isUngracefulShutdown = previousRecord.server_status === 'ONLINE';
            const reason = isUngracefulShutdown 
                ? 'Interrupção repentina de energia elétrica ou parada inesperada do servidor (Desligamento não gracioso)'
                : (previousRecord.shutdown_reason || 'Reinicialização programada ou manutenção do servidor');
            
            lastDetectedShutdownReason = reason;

            console.log(`[SystemRecovery] Diagnóstico de inicialização do servidor:`);
            console.log(`  - Último batimento ativo registrado: ${previousHeartbeat.toLocaleString('pt-BR')}`);
            console.log(`  - Momento do retorno: ${now.toLocaleString('pt-BR')}`);
            console.log(`  - Tempo fora do ar detectado: ~${downtimeMinutes} minuto(s)`);
            console.log(`  - Natureza da interrupção: ${reason}`);

            // Buscar configurações de e-mail de recuperação
            const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
            const settings = settingsRows[0] || {};

            const isRecoveryEmailEnabled = isFlagEnabled(settings.system_recovery_email_enabled);

            const parsedMinDowntime = parseInt(settings.system_recovery_min_downtime_minutes, 10);
            const minDowntime = Number.isFinite(parsedMinDowntime) ? parsedMinDowntime : 2;

            if (isRecoveryEmailEnabled && downtimeMinutes >= minDowntime) {
                console.log(`[SystemRecovery] Disparando notificação automática de retorno pós-queda (${downtimeMinutes} min fora do ar >= limite de ${minDowntime} min)...`);
                
                try {
                    const { recipients } = await getRecipientsList(settings);

                    if (recipients.length > 0) {
                        const restoredDate = now.toLocaleString('pt-BR');
                        const lastActiveDate = previousHeartbeat.toLocaleString('pt-BR');

                        await emailService.sendSystemRecoveryAlertEmail({
                            settings,
                            recipients,
                            downtimeMinutes,
                            lastActiveDate,
                            restoredDate,
                            reason,
                            customMessage: settings.system_recovery_custom_message,
                            isTest: false,
                            outageType: 'POWER'
                        });

                        await db.query(`
                            UPDATE app_settings 
                            SET system_recovery_last_notified_at = NOW(),
                                system_recovery_last_downtime_minutes = ?
                            WHERE id = 1
                        `, [downtimeMinutes]);

                        await db.query(`
                            UPDATE system_heartbeat 
                            SET last_notification_sent_at = NOW() 
                            WHERE id = 1
                        `);

                        await auditService.logAction(
                            null, 
                            'SYSTEM_RECOVERY_ALERT', 
                            `Notificação de restabelecimento do sistema disparada para ${recipients.length} destinatário(s) após inatividade de ~${downtimeMinutes} min. Motivo: ${reason}`
                        );

                        console.log(`[SystemRecovery] E-mail de restabelecimento enviado com sucesso para ${recipients.length} destinatários.`);
                    }
                } catch (emailErr) {
                    console.error('[SystemRecovery] Falha ao enviar e-mail de restabelecimento:', emailErr.message);
                }
            }

            // Atualizar o registro para ONLINE
            await db.query(`
                UPDATE system_heartbeat 
                SET last_heartbeat = NOW(),
                    server_status = 'ONLINE',
                    network_status = 'ONLINE',
                    boot_timestamp = NOW(),
                    shutdown_timestamp = NULL,
                    shutdown_reason = NULL
                WHERE id = 1
            `);
        } else {
            await db.query(`
                INSERT INTO system_heartbeat (id, last_heartbeat, server_status, network_status, boot_timestamp)
                VALUES (1, NOW(), 'ONLINE', 'ONLINE', NOW())
            `);
        }

        // Timer de batimento cardíaco E verificação de rede (a cada 30 segundos)
        // Executa apenas quando pelo menos uma das notificações (energia ou rede) estiver explicitamente habilitada.
        if (heartbeatInterval) clearInterval(heartbeatInterval);
        heartbeatInterval = setInterval(async () => {
            try {
                const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
                const settings = settingsRows[0] || {};
                const isPowerAlertEnabled = isFlagEnabled(settings.system_recovery_email_enabled);
                const isNetworkAlertEnabled = isFlagEnabled(settings.system_recovery_network_email_enabled);

                if (!isPowerAlertEnabled && !isNetworkAlertEnabled) {
                    consecutiveNetworkFailures = 0;
                    currentNetworkStatus = 'ONLINE';
                    networkOutageStartedAt = null;
                    return;
                }

                await db.query('UPDATE system_heartbeat SET last_heartbeat = NOW() WHERE id = 1');

                if (!isNetworkAlertEnabled) {
                    consecutiveNetworkFailures = 0;
                    currentNetworkStatus = 'ONLINE';
                    networkOutageStartedAt = null;
                    return;
                }

                // Verificação de conectividade de rede externa (somente quando habilitada pelo SUPER_ADMIN)
                const netCheck = await probeNetworkConnectivity(settings.smtpHost);

                if (!netCheck.connected) {
                    consecutiveNetworkFailures++;
                    // Se falhar 2 vezes consecutivas (1 minuto sem rede), confirma queda de rede
                    if (consecutiveNetworkFailures >= 2 && currentNetworkStatus === 'ONLINE') {
                        currentNetworkStatus = 'OFFLINE';
                        networkOutageStartedAt = new Date();
                        console.warn(`[NetworkMonitor] ⚠️ ALERTA: Perda de conectividade de rede detectada às ${networkOutageStartedAt.toLocaleString('pt-BR')}.`);

                        try {
                            await db.query(`
                                UPDATE system_heartbeat 
                                SET network_status = 'OFFLINE',
                                    network_outage_started_at = NOW()
                                WHERE id = 1
                            `);
                        } catch (e) {}
                    }
                } else {
                    // Rede está respondendo
                    if (currentNetworkStatus === 'OFFLINE' && networkOutageStartedAt) {
                        // A REDE VOLTOU!
                        const now = new Date();
                        const outageMs = now.getTime() - networkOutageStartedAt.getTime();
                        const outageMinutes = Math.max(1, Math.round(outageMs / 60000));
                        lastNetworkDowntimeMinutes = outageMinutes;
                        lastNetworkRestoredAt = now;

                        console.log(`[NetworkMonitor] 🟢 RESTABELECIMENTO: Conexão de rede voltou após ~${outageMinutes} minuto(s) fora do ar.`);

                        currentNetworkStatus = 'ONLINE';
                        consecutiveNetworkFailures = 0;

                        try {
                            await db.query(`
                                UPDATE system_heartbeat 
                                SET network_status = 'ONLINE',
                                    network_outage_started_at = NULL,
                                    last_network_notification_sent_at = NOW()
                                WHERE id = 1
                            `);
                        } catch (e) {}

                        const parsedNetMin = parseInt(settings.system_recovery_min_downtime_minutes, 10);
                        const minDowntime = Number.isFinite(parsedNetMin) ? parsedNetMin : 2;

                        if (isNetworkAlertEnabled && outageMinutes >= minDowntime) {
                            try {
                                const { recipients } = await getRecipientsList(settings);
                                if (recipients.length > 0) {
                                    await emailService.sendSystemRecoveryAlertEmail({
                                        settings,
                                        recipients,
                                        downtimeMinutes: outageMinutes,
                                        lastActiveDate: networkOutageStartedAt.toLocaleString('pt-BR'),
                                        restoredDate: now.toLocaleString('pt-BR'),
                                        reason: 'Interrupção temporária de conexão de rede ou link de internet',
                                        customMessage: settings.system_recovery_custom_message,
                                        isTest: false,
                                        outageType: 'NETWORK'
                                    });

                                    await auditService.logAction(
                                        null,
                                        'NETWORK_RECOVERY_ALERT',
                                        `Notificação de restabelecimento de rede enviada para ${recipients.length} destinatários. Duração fora do ar: ~${outageMinutes} min.`
                                    );
                                    console.log(`[NetworkMonitor] E-mail de retorno de rede enviado para ${recipients.length} destinatários.`);
                                }
                            } catch (netEmailErr) {
                                console.error('[NetworkMonitor] Erro ao enviar e-mail de retorno de rede:', netEmailErr.message);
                            }
                        }

                        networkOutageStartedAt = null;
                    } else {
                        consecutiveNetworkFailures = 0;
                    }
                }
            } catch (err) {
                // Silencioso para erros passageiros
            }
        }, 30000);

        // Registrar hooks de saída graciosa (SIGINT / SIGTERM)
        const handleShutdown = async (signal) => {
            console.log(`[SystemRecovery] Recebido sinal de término (${signal}). Marcando desligamento gracioso...`);
            if (heartbeatInterval) clearInterval(heartbeatInterval);
            try {
                await db.query(`
                    UPDATE system_heartbeat 
                    SET server_status = 'STOPPED_GRACEFULLY',
                        shutdown_timestamp = NOW(),
                        shutdown_reason = ?
                    WHERE id = 1
                `, [`Parada normal de processo (${signal})`]);
            } catch (err) {
                console.error('[SystemRecovery] Erro ao registrar parada graciosa:', err.message);
            }
        };

        process.once('SIGINT', () => handleShutdown('SIGINT'));
        process.once('SIGTERM', () => handleShutdown('SIGTERM'));

        console.log('[SystemRecovery] Monitor de disponibilidade e rede operacional.');
    } catch (error) {
        console.error('[SystemRecovery] Erro na inicialização do serviço de recuperação:', error.message);
    }
}

/**
 * Retorna o status atual de disponibilidade, heartbeat, rede e destinatários.
 */
async function getRecoveryStatus() {
    try {
        const [hbRows] = await db.query('SELECT * FROM system_heartbeat WHERE id = 1');
        const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        
        const hb = hbRows[0] || {};
        const settings = settingsRows[0] || {};
        const powerAlertEnabled = isFlagEnabled(settings.system_recovery_email_enabled);
        const networkAlertEnabled = isFlagEnabled(settings.system_recovery_network_email_enabled);
        const recipientsInfo = await getRecipientsList(settings);

        // Apenas executa probe automático de rede quando a notificação de rede estiver habilitada
        const liveNet = networkAlertEnabled
            ? await probeNetworkConnectivity(settings.smtpHost)
            : { connected: true, target: '', latencyMs: 0 };

        return {
            isOnline: true,
            powerAlertEnabled,
            networkAlertEnabled,
            uptimeSeconds: Math.floor(process.uptime()),
            bootTimestamp: hb.boot_timestamp ? new Date(hb.boot_timestamp).toISOString() : serverBootTime.toISOString(),
            lastHeartbeat: hb.last_heartbeat ? new Date(hb.last_heartbeat).toISOString() : new Date().toISOString(),
            lastDowntimeMinutes: lastDetectedDowntimeMinutes || settings.system_recovery_last_downtime_minutes || 0,
            lastNotificationSentAt: hb.last_notification_sent_at || settings.system_recovery_last_notified_at || null,
            lastShutdownReason: lastDetectedShutdownReason || hb.shutdown_reason || 'Operacional normal',
            serverStatus: hb.server_status || 'ONLINE',
            networkStatus: !networkAlertEnabled ? 'DISABLED' : (liveNet.connected ? 'ONLINE' : 'OFFLINE'),
            networkLatencyMs: liveNet.latencyMs,
            networkTestedTarget: liveNet.target,
            lastNetworkDowntimeMinutes: lastNetworkDowntimeMinutes || 0,
            lastNetworkNotificationSentAt: hb.last_network_notification_sent_at || null,
            recipientsCount: {
                total: recipientsInfo.total,
                admins: recipientsInfo.details.admins.length,
                managers: recipientsInfo.details.managers.length,
                hr: !!(isFlagEnabled(settings.system_recovery_notify_hr) && settings.hrEmail),
                additional: recipientsInfo.details.additional.length
            },
            sampleRecipients: recipientsInfo.recipients.slice(0, 10),
            allRecipients: recipientsInfo.recipients
        };
    } catch (err) {
        console.error('[SystemRecovery] Erro ao obter status:', err.message);
        return {
            isOnline: true,
            uptimeSeconds: Math.floor(process.uptime()),
            bootTimestamp: serverBootTime.toISOString(),
            lastHeartbeat: new Date().toISOString(),
            lastDowntimeMinutes: 0,
            lastNotificationSentAt: null,
            lastShutdownReason: 'Monitor ativo',
            serverStatus: 'ONLINE',
            networkStatus: 'ONLINE',
            networkLatencyMs: 25,
            networkTestedTarget: 'DNS',
            lastNetworkDowntimeMinutes: 0,
            lastNetworkNotificationSentAt: null,
            recipientsCount: { total: 0, admins: 0, managers: 0, hr: false, additional: 0 },
            sampleRecipients: [],
            allRecipients: []
        };
    }
}

/**
 * Dispara notificação manual ou teste de notificação de retorno (Energia ou Rede).
 */
async function sendManualRecoveryNotification({ isTest = true, customRecipient = null, customMessage = null, triggeredByUserId = null, outageType = 'POWER' }) {
    const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const settings = settingsRows[0] || {};

    let recipients = [];
    if (customRecipient) {
        recipients = [customRecipient.trim().toLowerCase()];
    } else {
        const info = await getRecipientsList(settings);
        recipients = info.recipients;
    }

    if (recipients.length === 0) {
        throw new Error('Nenhum destinatário selecionado ou configurado para receber o e-mail.');
    }

    const now = new Date();
    const restoredDate = now.toLocaleString('pt-BR');
    const lastActiveDate = new Date(now.getTime() - 35 * 60000).toLocaleString('pt-BR');

    const defaultReason = outageType === 'NETWORK'
        ? 'Simulação / Teste de notificação de restabelecimento de conectividade de rede e internet'
        : 'Simulação / Teste de notificação de restabelecimento após interrupção de energia';

    await emailService.sendSystemRecoveryAlertEmail({
        settings,
        recipients,
        downtimeMinutes: (outageType === 'NETWORK' ? lastNetworkDowntimeMinutes : lastDetectedDowntimeMinutes) || 35,
        lastActiveDate,
        restoredDate,
        reason: defaultReason,
        customMessage: customMessage || settings.system_recovery_custom_message,
        isTest,
        outageType
    });

    if (triggeredByUserId) {
        await auditService.logAction(
            triggeredByUserId,
            outageType === 'NETWORK' ? 'NETWORK_RECOVERY_TEST' : 'SYSTEM_RECOVERY_TEST',
            `Disparo de teste da notificação de restabelecimento (${outageType}) enviado para ${recipients.length} destinatário(s) (${recipients.join(', ')}).`
        );
    }

    return {
        success: true,
        message: `Notificação de retorno ${outageType === 'NETWORK' ? 'de rede' : 'operacional'} enviada com sucesso para ${recipients.length} destinatário(s)!`,
        recipientsCount: recipients.length,
        recipients,
        outageType
    };
}

module.exports = {
    init,
    getRecoveryStatus,
    getRecipientsList,
    sendManualRecoveryNotification,
    probeNetworkConnectivity
};
