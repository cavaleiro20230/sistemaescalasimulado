const nodemailer = require('nodemailer');
const db = require('../config/db');
const emailQueueService = require('./emailQueueService');

const WEEKDAYS = [
    { key: 'seg', label: 'Segunda', abbr: 'SEG' },
    { key: 'ter', label: 'Terça', abbr: 'TER' },
    { key: 'qua', label: 'Quarta', abbr: 'QUA' },
    { key: 'qui', label: 'Quinta', abbr: 'QUI' },
    { key: 'sex', label: 'Sexta', abbr: 'SEX' },
    { key: 'sab', label: 'Sábado', abbr: 'SAB' },
    { key: 'dom', label: 'Domingo', abbr: 'DOM' },
];

const COLORS = {
    primary: '#003366',
    secondary: '#3b82f6',
    bg: '#f1f5f9',
    text: '#1e293b',
    border: '#e2e8f0',
    white: '#ffffff'
};

const createTransporter = (settings) => {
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
        pool: true,
        maxConnections: 5,
        maxMessages: 100,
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
};

const sendMailWithQueue = async (settings, mailOptions, { emailType = 'GENERAL', contextLabel = null, triggeredByUserId = null, skipQueue = false } = {}) => {
    let effectiveSettings = settings || {};
    if (!effectiveSettings.smtpHost || !effectiveSettings.smtpUser || effectiveSettings.email_queue_enabled === undefined) {
        try {
            const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
            if (rows.length > 0) {
                effectiveSettings = { ...rows[0], ...effectiveSettings };
            }
        } catch (e) {}
    }

    const queueEnabled = !skipQueue && (
        effectiveSettings.email_queue_enabled === undefined ||
        effectiveSettings.email_queue_enabled === 1 ||
        effectiveSettings.email_queue_enabled === true ||
        effectiveSettings.email_queue_enabled === '1'
    );

    const smtpHost = effectiveSettings.smtpHost || process.env.EMAIL_SERVICE_HOST;
    const smtpUser = effectiveSettings.smtpUser || process.env.EMAIL_SERVICE_USER;

    if (!smtpHost || !smtpUser) {
        throw new Error('Configurações de servidor SMTP ou usuário remetente não estão preenchidas.');
    }

    const transporter = createTransporter(effectiveSettings);
    try {
        const info = await transporter.sendMail(mailOptions);
        if (effectiveSettings.email_queue_last_smtp_status && effectiveSettings.email_queue_last_smtp_status !== 'ONLINE') {
            db.query("UPDATE app_settings SET email_queue_last_smtp_status = 'ONLINE', email_queue_last_smtp_check = NOW(), email_queue_last_error = NULL WHERE id = 1").catch(() => {});
        }
        return { ...info, queued: false };
    } catch (error) {
        if (!queueEnabled) {
            throw error;
        }
        console.warn(`[EmailService] Falha ao enviar e-mail (${emailType}) via ${smtpHost}: ${error.message}. Acionando fila de contingência...`);
        return await emailQueueService.enqueueEmail({
            settings: effectiveSettings,
            mailOptions,
            emailType,
            contextLabel: contextLabel || mailOptions.subject,
            error,
            triggeredByUserId
        });
    }
};

const generateHtmlScheduleTable = (collaborators, activeWeekdays) => {
    const activeDaysKeys = (activeWeekdays || 'seg,ter,qua,qui,sex').split(',');
    const displayedWeekdays = WEEKDAYS.filter(day => activeDaysKeys.includes(day.key));

    let table = `
    <div style="overflow-x: auto; margin: 20px 0;">
        <table style="width: 100%; border-collapse: separate; border-spacing: 0; font-family: sans-serif; font-size: 13px; border: 1px solid ${COLORS.border}; border-radius: 8px; overflow: hidden;">
            <thead>
                <tr style="background-color: ${COLORS.primary}; color: ${COLORS.white};">
                    <th style="padding: 12px 15px; text-align: left; border-bottom: 1px solid ${COLORS.primary};">Colaborador</th>
                    ${displayedWeekdays.map(day => `<th style="padding: 12px 15px; text-align: center; border-bottom: 1px solid ${COLORS.primary};">${day.label}</th>`).join('')}
                </tr>
            </thead>
            <tbody>`;

    collaborators.forEach((c, index) => {
        const rowBg = index % 2 === 0 ? COLORS.white : '#f8fafc';
        table += `
                <tr style="background-color: ${rowBg};">
                    <td style="padding: 10px 15px; border-bottom: 1px solid ${COLORS.border}; font-weight: bold; color: ${COLORS.text};">${c.name}</td>
                    ${displayedWeekdays.map(day => {
                        const status = c.schedule[day.key] || '--';
                        const comment = c.schedule[`${day.key}_comment`];
                        let statusStyle = 'color: #64748b;';
                        if (status === 'HOME') statusStyle = 'color: #16a34a; font-weight: bold;';
                        if (status === 'FEMAR') statusStyle = `color: ${COLORS.primary}; font-weight: bold;`;
                        
                        return `
                        <td style="padding: 10px 15px; text-align: center; border-bottom: 1px solid ${COLORS.border};">
                            <div style="${statusStyle}">${status}</div>
                            ${comment ? `<div style="font-size: 10px; font-style: italic; color: #64748b; margin-top: 4px; line-height: 1.2;">${comment}</div>` : ''}
                        </td>`;
                    }).join('')}
                </tr>`;
    });

    table += `</tbody></table></div>`;
    return table;
};

const generateHtmlLegend = (statuses) => {
    if (!statuses || statuses.length === 0) return '';

    let legend = `
    <div style="margin-top: 30px; padding: 20px; background-color: #f8fafc; border: 1px solid ${COLORS.border}; border-radius: 12px;">
        <h3 style="margin: 0 0 15px 0; color: ${COLORS.primary}; font-size: 16px; border-bottom: 1px solid ${COLORS.border}; padding-bottom: 10px;">Dicionário de Siglas e Legenda</h3>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 15px;">`;

    statuses.forEach(status => {
        if (status.name === '--') return;
        
        legend += `
            <div style="display: flex; align-items: center; padding: 8px; background-color: ${COLORS.white}; border-radius: 8px; border: 1px solid ${COLORS.border};">
                <div style="min-width: 45px; height: 24px; display: flex; align-items: center; justify-content: center; background-color: ${status.backgroundColor || '#f1f5f9'}; color: ${status.textColor || COLORS.text}; border: 1px solid ${status.borderColor || COLORS.border}; border-radius: 4px; font-size: 11px; font-weight: bold; margin-right: 10px;">
                    ${status.abbreviation || status.name}
                </div>
                <div style="font-size: 12px; color: ${COLORS.text}; font-weight: 500;">
                    ${status.name}
                    ${status.description ? `<div style="font-size: 10px; color: #64748b; font-style: italic; font-weight: normal; margin-top: 2px;">${status.description}</div>` : ''}
                </div>
            </div>`;
    });

    legend += `
        </div>
        <div style="margin-top: 15px; padding-top: 10px; border-top: 1px solid ${COLORS.border}; font-size: 11px; color: #64748b; font-style: italic;">
            * As siglas acima representam os diferentes status de escala utilizados no sistema.
        </div>
    </div>`;
    return legend;
};

const emailLayout = (content, title) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: ${COLORS.bg}; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: ${COLORS.text};">
    <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
            <td style="padding: 40px 0 20px 0; text-align: center;">
                <h1 style="margin: 0; color: ${COLORS.primary}; font-size: 24px; letter-spacing: 1px;">SISTEMA DE ESCALAS</h1>
            </td>
        </tr>
        <tr>
            <td style="padding: 0 20px 40px 20px;">
                <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 650px; background-color: ${COLORS.white}; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); overflow: hidden; border: 1px solid ${COLORS.border};">
                    <tr>
                        <td style="padding: 40px;">
                            ${content}
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 20px 40px; background-color: #f8fafc; border-top: 1px solid ${COLORS.border}; text-align: center;">
                            <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                                Esta é uma mensagem automática gerada pelo sistema. Por favor, não responda diretamente a este e-mail.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
        <tr>
            <td style="padding-bottom: 40px; text-align: center;">
                <p style="margin: 0; font-size: 12px; color: #64748b;">
                    &copy; ${new Date().getFullYear()} Fundação de Estudos do Mar - FEMAR
                </p>
            </td>
        </tr>
    </table>
</body>
</html>
`;

const sendPublishNotification = async ({ settings, user, collaborators, weekStartDate, weekEndDate, ccEmails, notes }) => {
    const content = `
        <h2 style="margin-top: 0; color: ${COLORS.primary};">Nova Escala Publicada</h2>
        <p style="font-size: 16px; line-height: 1.6;">Olá, a escala semanal foi atualizada e publicada oficialmente por <strong>${user.name}</strong>.</p>
        
        <div style="margin: 25px 0; padding: 15px; border-left: 4px solid ${COLORS.secondary}; background-color: #eff6ff; border-radius: 0 8px 8px 0;">
            <p style="margin: 0; font-weight: bold; color: ${COLORS.primary};">Período da Escala:</p>
            <p style="margin: 5px 0 0 0; font-size: 18px;">${weekStartDate} até ${weekEndDate}</p>
        </div>

        ${generateHtmlScheduleTable(collaborators, settings.activeWeekdays)}

        ${notes ? `
            <div style="margin-top: 25px;">
                <p style="margin-bottom: 8px; font-weight: bold; color: ${COLORS.text};">Observações da Chefia:</p>
                <div style="padding: 15px; background-color: #f1f5f9; border-radius: 8px; font-style: italic; color: #475569; border: 1px solid ${COLORS.border};">
                    ${notes.replace(/\n/g, '<br>')}
                </div>
            </div>
        ` : ''}

        <div style="margin-top: 35px; text-align: center;">
            <a href="${process.env.APP_FRONTEND_URL || 'http://localhost:3000'}" style="display: inline-block; padding: 14px 30px; background-color: ${COLORS.primary}; color: ${COLORS.white}; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px;">Ver Escala Completa no Sistema</a>
        </div>
    `;

    const mailOptions = {
        from: `"Escalas FEMAR" <${settings.smtpUser}>`,
        to: settings.hrEmail,
        subject: `[OFICIAL] Escala de Trabalho: ${weekStartDate} a ${weekEndDate}`,
        html: emailLayout(content, 'Escala Publicada'),
    };
    
    if (ccEmails) mailOptions.cc = ccEmails;
    return sendMailWithQueue(settings, mailOptions, {
        emailType: 'PUBLISH_NOTIFICATION',
        contextLabel: `Escala Publicada (${weekStartDate} a ${weekEndDate})`,
        triggeredByUserId: user && user.id ? user.id : null
    });
};

const sendWelcomeEmail = async ({ settings, userEmail, userName, username, tempPassword }) => {
    let appUrl = (process.env.APP_FRONTEND_URL || process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, "");

    const content = `
        <h2 style="margin-top: 0; color: ${COLORS.primary};">Seja bem-vindo(a), ${userName}!</h2>
        <p style="font-size: 16px; line-height: 1.6;">Sua conta para o <strong>Sistema de Gestão de Escalas</strong> foi criada com sucesso. Agora você pode gerenciar ou consultar seus agendamentos de forma centralizada.</p>
        
        <div style="margin: 30px 0; padding: 25px; background-color: #f8fafc; border: 1px solid ${COLORS.border}; border-radius: 12px; text-align: center;">
            <p style="margin: 0 0 15px 0; color: #64748b; font-size: 14px; text-transform: uppercase; letter-spacing: 1px;">Suas Credenciais de Acesso</p>
            <table align="center" border="0" cellpadding="0" cellspacing="0" style="margin: auto;">
                <tr>
                    <td style="padding: 5px 10px; text-align: right; color: #64748b;">Usuário:</td>
                    <td style="padding: 5px 10px; text-align: left; font-family: monospace; font-weight: bold; font-size: 18px;">${username}</td>
                </tr>
                <tr>
                    <td style="padding: 5px 10px; text-align: right; color: #64748b;">Senha Temporária:</td>
                    <td style="padding: 5px 10px; text-align: left; font-family: monospace; font-weight: bold; font-size: 18px; color: ${COLORS.secondary};">${tempPassword}</td>
                </tr>
            </table>
        </div>

        <p style="font-size: 14px; color: #ef4444; text-align: center; margin-bottom: 30px;">
            <strong>Importante:</strong> Por segurança, você deverá alterar esta senha no seu primeiro acesso.
        </p>

        <div style="text-align: center;">
            <a href="${appUrl}" style="display: inline-block; padding: 16px 40px; background-color: ${COLORS.primary}; color: ${COLORS.white}; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 10px rgba(0,51,102,0.2);">Acessar Sistema Agora</a>
        </div>
    `;

    return sendMailWithQueue(settings, {
        from: `"Suporte Escalas" <${settings.smtpUser}>`,
        to: userEmail,
        subject: 'Bem-vindo ao Sistema de Escalas - Suas Credenciais',
        html: emailLayout(content, 'Bem-vindo ao Sistema'),
    }, {
        emailType: 'WELCOME_EMAIL',
        contextLabel: `Boas-vindas: ${userName} (${username})`
    });
};

const sendApprovalRequest = async ({ settings, managerEmail, managerName, coordinator, notes, collaborators, weekStartDate, weekEndDate, approvalLink }) => {
    const content = `
        <h2 style="margin-top: 0; color: ${COLORS.primary};">Solicitação de Aprovação</h2>
        <p style="font-size: 16px; line-height: 1.6;">Olá${managerName ? `, <strong>${managerName}</strong>` : ''},</p>
        <p style="font-size: 16px; line-height: 1.6;">O coordenador <strong>${coordinator.name}</strong> submeteu uma proposta de escala para o setor <strong>${coordinator.department}</strong> para sua revisão e aprovação.</p>
        
        <div style="margin: 20px 0; padding: 15px; border-left: 4px solid #f59e0b; background-color: #fffbeb; border-radius: 4px;">
            <p style="margin: 0; font-weight: bold;">Período:</p>
            <p style="margin: 0;">${weekStartDate} a ${weekEndDate}</p>
        </div>

        <h3 style="color: ${COLORS.text}; font-size: 16px; margin-bottom: 10px;">Prévia da Escala:</h3>
        ${generateHtmlScheduleTable(collaborators, settings.activeWeekdays)}

        ${notes ? `
            <p style="margin: 20px 0 5px 0; font-weight: bold;">Mensagem do Coordenador:</p>
            <div style="padding: 12px; background-color: #f1f5f9; border-radius: 6px; font-size: 14px; border: 1px solid ${COLORS.border};">
                ${notes}
            </div>
        ` : ''}

        <div style="margin: 40px 0; text-align: center;">
            <p style="margin-bottom: 15px; font-size: 14px; color: #64748b;">Se tudo estiver correto, clique no botão abaixo para publicar:</p>
            <a href="${approvalLink}" style="display: inline-block; padding: 16px 40px; background-color: #16a34a; color: ${COLORS.white}; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 10px rgba(22,163,74,0.2);">Aprovar e Publicar Agora</a>
        </div>
        
        <p style="font-size: 12px; color: #94a3b8; text-align: center;">
            Caso deseje alterações, responda diretamente a este e-mail informando o que deve ser ajustado.
        </p>
    `;

    return sendMailWithQueue(settings, {
        from: `"Aprovação de Escalas" <${settings.smtpUser}>`,
        to: managerEmail,
        replyTo: coordinator.email,
        subject: `[APROVAÇÃO PENDENTE] Escala Setorial - ${coordinator.department}`,
        html: emailLayout(content, 'Solicitação de Aprovação'),
    }, {
        emailType: 'APPROVAL_REQUEST',
        contextLabel: `Solicitação de Aprovação (${coordinator.department})`,
        triggeredByUserId: coordinator && coordinator.id ? coordinator.id : null
    });
};

const sendPasswordResetEmail = async ({ settings, userEmail, tempPassword }) => {
    const content = `
        <h2 style="margin-top: 0; color: ${COLORS.primary};">Recuperação de Senha</h2>
        <p style="font-size: 16px; line-height: 1.6;">Você solicitou a recuperação de acesso ao sistema. Geramos uma nova senha temporária para você.</p>
        
        <div style="margin: 30px 0; padding: 30px; background-color: #f8fafc; border: 2px dashed ${COLORS.border}; border-radius: 12px; text-align: center;">
            <p style="margin: 0 0 10px 0; color: #64748b;">Sua nova senha é:</p>
            <span style="font-family: monospace; font-size: 32px; font-weight: bold; color: ${COLORS.primary}; letter-spacing: 2px;">${tempPassword}</span>
        </div>

        <p style="font-size: 14px; color: #64748b; text-align: center;">
            Após entrar no sistema com esta senha, altere-a imediatamente no menu de perfil.
        </p>

        <div style="margin-top: 30px; text-align: center;">
            <a href="${process.env.APP_FRONTEND_URL || 'http://localhost:3000'}" style="display: inline-block; padding: 14px 30px; background-color: ${COLORS.primary}; color: ${COLORS.white}; text-decoration: none; border-radius: 8px; font-weight: bold;">Ir para a Tela de Login</a>
        </div>
    `;

    return sendMailWithQueue(settings, {
        from: `"Suporte Escalas" <${settings.smtpUser}>`,
        to: userEmail,
        subject: 'Recuperação de Acesso ao Sistema',
        html: emailLayout(content, 'Recuperação de Senha'),
    }, {
        emailType: 'PASSWORD_RESET',
        contextLabel: `Recuperação de Senha: ${userEmail}`
    });
};

const sendTestEmail = async ({ settings, recipientEmail, senderName }) => {
    const transporter = createTransporter(settings);
    const content = `
        <h2 style="margin-top: 0; color: #16a34a;">Teste de Conexão Bem-sucedido!</h2>
        <p style="font-size: 16px; line-height: 1.6;">Olá, <strong>${senderName}</strong>!</p>
        <p>Este é um e-mail de teste disparado para validar as configurações de SMTP no Sistema de Escalas.</p>
        <p>Se você está lendo isso, a comunicação entre o servidor e o provedor de e-mail está funcionando perfeitamente.</p>
        
        <div style="margin-top: 30px; padding: 15px; background-color: #f0fdf4; border-radius: 8px; border: 1px solid #bbf7d0; color: #166534; font-size: 14px;">
            <strong>Configurações validadas em:</strong> ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </div>
    `;

    return transporter.sendMail({
        from: `"Teste de Sistema" <${settings.smtpUser}>`,
        to: recipientEmail,
        subject: '✓ Teste de Configuração SMTP - Sistema de Escalas',
        html: emailLayout(content, 'Teste de SMTP'),
    });
};

const sendBackupEmail = async ({ settings, adminEmail, subject, htmlContent, attachments }) => {
    const content = `
        <h2 style="margin-top: 0; color: ${COLORS.primary};">${subject}</h2>
        <p style="font-size: 16px; line-height: 1.6;">Prezado(a) administrador(a),</p>
        <p style="font-size: 16px; line-height: 1.6;">Segue em anexo o backup do relatório do sistema.</p>
        ${htmlContent}
        <div style="margin-top: 30px; padding: 15px; background-color: #f0fdf4; border-radius: 8px; border: 1px solid #bbf7d0; color: #166534; font-size: 14px;">
            <strong>Relatório gerado em:</strong> ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </div>
    `;

    return sendMailWithQueue(settings, {
        from: `"Sistema de Escalas" <${settings.smtpUser}>`,
        to: adminEmail,
        subject: subject,
        html: emailLayout(content, subject),
        attachments: attachments,
    }, {
        emailType: 'BACKUP_EMAIL',
        contextLabel: subject
    });
};

const sendReportPdf = async ({ settings, pdfBase64, filename, user, message }) => {
    const content = `
        <h2 style="margin-top: 0; color: #003366;">Relatório Operacional</h2>
        <p style="font-size: 16px; line-height: 1.6;">Olá, um novo relatório foi enviado por <strong>${user.name}</strong>.</p>
        
        ${message ? `
            <div style="margin-top: 25px;">
                <p style="margin-bottom: 8px; font-weight: bold; color: #1e293b;">Mensagem:</p>
                <div style="padding: 15px; background-color: #f1f5f9; border-radius: 8px; font-style: italic; color: #475569; border: 1px solid #e2e8f0;">
                    ${message.replace(/\n/g, '<br>')}
                </div>
            </div>
        ` : ''}

        <p style="margin-top: 25px; font-size: 14px; color: #64748b;">O relatório em PDF está anexado a este e-mail.</p>
    `;

    const mailOptions = {
        from: `"Sistema de Escalas" <${settings.smtpUser}>`,
        to: settings.hrEmail,
        subject: `[Relatório] Enviado por ${user.name}`,
        html: emailLayout(content, 'Relatório Operacional'),
        attachments: [
            {
                filename: filename || 'relatorio.pdf',
                content: pdfBase64,
                encoding: 'base64',
                contentType: 'application/pdf'
            }
        ]
    };
    
    return sendMailWithQueue(settings, mailOptions, {
        emailType: 'REPORT_PDF',
        contextLabel: `Relatório PDF enviado por ${user.name}`,
        triggeredByUserId: user && user.id ? user.id : null
    });
};

const sendTotvsErrorAlertEmail = async (recipients, messageText, totvsServerUrl) => {
    const [rows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const settings = rows[0] || {};
    
    if (!settings.smtpUser || !settings.smtpHost) {
        throw new Error('As configurações de SMTP do sistema de e-mail não estão preenchidas no painel de Configurações -> E-mail e PDF.');
    }

    const recipientList = Array.isArray(recipients) ? recipients.join(', ') : recipients;

    const content = `
        <h2 style="margin-top: 0; color: #dc2626;">🚨 Alerta de Integração ERP TOTVS RM</h2>
        <p style="font-size: 16px; line-height: 1.6;">O sistema identificou um alerta ou instabilidade na comunicação com o servidor do TOTVS RM.</p>
        
        <div style="margin: 20px 0; padding: 15px; background-color: #fef2f2; border-left: 4px solid #ef4444; border-radius: 4px; color: #991b1b;">
            <p style="margin: 0; font-weight: bold; font-size: 14px;">Endereço do Servidor TOTVS RM:</p>
            <p style="margin: 4px 0 10px 0; font-family: monospace; font-size: 14px;">${totvsServerUrl || 'http://localhost:8051'}</p>
            <p style="margin: 0; font-weight: bold; font-size: 14px;">Mensagem de Diagnóstico:</p>
            <p style="margin: 4px 0 0 0; font-size: 13px; line-height: 1.5;">${messageText}</p>
        </div>

        <div style="margin-top: 25px; padding: 12px; background-color: #f8fafc; border: 1px solid ${COLORS.border}; border-radius: 8px; font-size: 12px; color: #64748b;">
            <strong>Data e Hora do Disparo:</strong> ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')}
        </div>

        <div style="margin-top: 30px; text-align: center;">
            <a href="${process.env.APP_FRONTEND_URL || 'http://localhost:3000'}" style="display: inline-block; padding: 12px 25px; background-color: ${COLORS.primary}; color: ${COLORS.white}; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">Acessar Configurações no Sistema</a>
        </div>
    `;

    return sendMailWithQueue(settings, {
        from: `"Alerta TOTVS RM" <${settings.smtpUser}>`,
        to: recipientList,
        subject: '🚨 [ALERTA] Integração TOTVS RM - Falha de Comunicação',
        html: emailLayout(content, 'Alerta TOTVS RM'),
    }, {
        emailType: 'TOTVS_ERROR_ALERT',
        contextLabel: 'Alerta de Falha TOTVS RM'
    });
};

const sendTotvsPermissionPendingEmail = async (recipients, pendingUsersList, settings) => {
    if (!settings || !settings.smtpUser || !settings.smtpHost) {
        throw new Error('As configurações de SMTP do sistema de e-mail não estão preenchidas no painel de Configurações.');
    }

    const recipientList = Array.isArray(recipients) ? recipients.join(', ') : recipients;

    const rowsHtml = pendingUsersList.map(u => `
        <tr style="border-bottom: 1px solid ${COLORS.border}; font-size: 13px;">
            <td style="padding: 10px 12px; font-weight: bold; color: ${COLORS.text};">${u.name}</td>
            <td style="padding: 10px 12px; color: #64748b;">${u.email || u.username || '--'}</td>
            <td style="padding: 10px 12px; color: ${COLORS.text};">${u.department || 'Geral'}</td>
            <td style="padding: 10px 12px; color: #d97706; font-weight: bold;">${u.issue}</td>
        </tr>
    `).join('');

    const content = `
        <h2 style="margin-top: 0; color: ${COLORS.primary};">🔒 Pendências de Permissões de Acesso - ERP TOTVS RM</h2>
        <p style="font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
            A verificação automática agendada identificou <strong>${pendingUsersList.length} colaborador(es)/usuário(s)</strong> no sistema com pendências de permissão para sincronização ou gerenciamento do TOTVS RM.
        </p>

        <div style="margin: 20px 0; overflow-x: auto;">
            <table style="width: 100%; border-collapse: collapse; border: 1px solid ${COLORS.border}; border-radius: 8px;">
                <thead>
                    <tr style="background-color: ${COLORS.primary}; color: ${COLORS.white}; font-size: 13px;">
                        <th style="padding: 10px 12px; text-align: left;">Nome</th>
                        <th style="padding: 10px 12px; text-align: left;">E-mail / Usuário</th>
                        <th style="padding: 10px 12px; text-align: left;">Setor</th>
                        <th style="padding: 10px 12px; text-align: left;">Diagnóstico da Permissão</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
        </div>

        <div style="margin-top: 20px; padding: 12px; background-color: #fef3c7; border: 1px solid #fcd34d; border-radius: 8px; font-size: 13px; color: #92400e;">
            <strong>Ação Recomendada:</strong> Acesse o painel de <em>Configurações -> Permissões TOTVS RM</em> para conceder ou ajustar o acesso dos colaboradores e garantir a integridade da sincronização de pontos e escalas.
        </div>

        <div style="margin-top: 25px; text-align: center;">
            <a href="${process.env.APP_FRONTEND_URL || 'http://localhost:3000'}" style="display: inline-block; padding: 12px 25px; background-color: ${COLORS.primary}; color: ${COLORS.white}; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 14px;">Acessar Painel de Permissões TOTVS</a>
        </div>
    `;

    return sendMailWithQueue(settings, {
        from: `"Sistema de Escalas FEMAR" <${settings.smtpUser}>`,
        to: recipientList,
        subject: `🔒 [ALERTA DE PERMISSÕES TOTVS RM] ${pendingUsersList.length} Usuário(s) com Acesso Pendente`,
        html: emailLayout(content, 'Relatório de Permissões TOTVS'),
    }, {
        emailType: 'TOTVS_PERMISSION_ALERT',
        contextLabel: `Pendências TOTVS (${pendingUsersList.length} usuários)`
    });
};

const sendManagerScheduleDeadlineEmail = async ({
    settings,
    managerEmail,
    managerName,
    deadlineDate,
    deadlineTime,
    departmentNames = [],
    referenceMonth,
    customMessage,
    daysLeftText,
    isPendingAlert = true,
    upcomingHolidays = []
}) => {
    if (!settings || !settings.smtpUser || !settings.smtpHost) {
        throw new Error('As configurações de SMTP não estão preenchidas no painel de Configurações.');
    }

    const deptsListHtml = departmentNames && departmentNames.length > 0
        ? `<div style="margin: 18px 0; padding: 14px 18px; background-color: #fffbeb; border-radius: 8px; border-left: 4px solid #d97706; border: 1px solid #fde68a;">
            <strong style="color: #b45309; font-size: 14px; display: block; margin-bottom: 6px;">⚠️ Setor(es) com Escala NÃO Preenchida:</strong>
            <ul style="margin: 0; padding-left: 20px; color: #78350f; font-size: 13px;">
                ${departmentNames.map(d => `<li style="margin-bottom: 4px;"><strong>${d}</strong></li>`).join('')}
            </ul>
           </div>`
        : '';

    const customMessageHtml = customMessage ? `
        <div style="margin: 20px 0; padding: 15px; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px;">
            <p style="margin: 0 0 6px 0; font-weight: bold; color: #1e40af; font-size: 13px;">📢 Orientações da Administração:</p>
            <p style="margin: 0; font-size: 13px; color: #1e3a8a; line-height: 1.5; font-style: italic;">
                "${customMessage.replace(/\n/g, '<br>')}"
            </p>
        </div>
    ` : '';

    const upcomingHolidaysHtml = Array.isArray(upcomingHolidays) && upcomingHolidays.length > 0 ? `
        <div style="margin: 20px 0; padding: 15px 18px; background-color: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 8px;">
            <p style="margin: 0 0 8px 0; font-weight: bold; color: #5b21b6; font-size: 13px;">📅 Atenção aos Feriados do Próximo Período:</p>
            <ul style="margin: 0; padding-left: 18px; color: #4c1d95; font-size: 13px; line-height: 1.6;">
                ${upcomingHolidays.map(h => {
                    const formattedDate = h.holiday_date ? h.holiday_date.split('-').reverse().join('/') : '';
                    return `<li><strong>${formattedDate}</strong> — ${h.name} <span style="font-size: 11px; color: #6d28d9;">(${h.scope})</span></li>`;
                }).join('')}
            </ul>
            <p style="margin: 8px 0 0 0; font-size: 11px; color: #6d28d9;">Lembre-se de atribuir o status adequado (ex.: FERIADO) nos dias de feriado ao montar a escala.</p>
        </div>
    ` : '';

    const content = `
        <div style="text-align: center; margin-bottom: 20px;">
            <div style="display: inline-block; background-color: #fee2e2; color: #991b1b; padding: 6px 16px; border-radius: 20px; font-weight: bold; font-size: 12px; border: 1px solid #fca5a5; text-transform: uppercase; letter-spacing: 1px;">
                ⚠️ Escala Pendente de Preenchimento
            </div>
            <h2 style="margin: 12px 0 6px 0; color: ${COLORS.primary}; font-size: 22px;">Aviso de Pendência: Prazo para Envio da Escala</h2>
            ${referenceMonth ? `<p style="margin: 0; color: #64748b; font-size: 14px; font-weight: 600;">Período de Referência: ${referenceMonth}</p>` : ''}
        </div>

        <p style="font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
            Olá, <strong>${managerName || 'Responsável pelo Envio da Escala'}</strong>!
        </p>

        <p style="font-size: 14px; line-height: 1.6; color: ${COLORS.text};">
            Identificamos em nosso sistema que a escala de trabalho e home office dos colaboradores do(s) setor(es) sob sua responsabilidade / permissão de envio <strong>ainda não foi preenchida</strong> para o próximo período.
        </p>

        ${deptsListHtml}

        <!-- Card de Destaque da Data e Hora Limite -->
        <div style="margin: 25px 0; padding: 20px; background-color: #f8fafc; border: 2px solid ${COLORS.primary}; border-radius: 12px; text-align: center;">
            <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: bold; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">
                📅 Data e Horário Limite para Conclusão
            </p>
            <div style="font-size: 24px; font-weight: 800; color: ${COLORS.primary}; margin-bottom: 6px;">
                ${deadlineDate} ${deadlineTime ? `às ${deadlineTime}` : ''}
            </div>
            ${daysLeftText ? `
                <div style="display: inline-block; padding: 4px 14px; background-color: #fee2e2; color: #991b1b; border-radius: 12px; font-size: 12px; font-weight: bold; margin-top: 4px; border: 1px solid #f87171;">
                    ${daysLeftText}
                </div>
            ` : ''}
        </div>

        ${upcomingHolidaysHtml}

        ${customMessageHtml}

        <div style="margin: 20px 0; padding: 14px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 13px; color: #166534;">
            <strong>✓ Importante:</strong> O envio tempestivo da escala é essencial para o processamento das folhas, conciliação de frequência e integração automatizada com o ERP TOTVS RM.
        </div>

        <div style="margin-top: 30px; text-align: center;">
            <a href="${process.env.APP_FRONTEND_URL || 'http://localhost:3000'}" style="display: inline-block; padding: 14px 32px; background-color: ${COLORS.primary}; color: ${COLORS.white}; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 15px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
                Acessar o Sistema e Preencher a Escala ➔
            </a>
        </div>
    `;

    const subject = `⚠️ [ESCALA PENDENTE] Prazo até ${deadlineDate} ${deadlineTime ? `às ${deadlineTime}` : ''}${referenceMonth ? ` - ${referenceMonth}` : ''}`;

    return sendMailWithQueue(settings, {
        from: `"Sistema de Escalas FEMAR" <${settings.smtpUser}>`,
        to: managerEmail,
        subject: subject,
        html: emailLayout(content, 'Aviso de Escala Pendente'),
    }, {
        emailType: 'MANAGER_REMINDER',
        contextLabel: `Lembrete Gestor: ${managerName || managerEmail}`
    });
};

const sendSystemRecoveryAlertEmail = async ({
    settings,
    recipients,
    downtimeMinutes = 0,
    lastActiveDate,
    restoredDate,
    reason,
    customMessage,
    isTest = false,
    outageType = 'POWER' // 'POWER' ou 'NETWORK'
}) => {
    if (!settings || !settings.smtpUser || !settings.smtpHost) {
        throw new Error('As configurações de SMTP do sistema de e-mail não estão preenchidas no painel de Configurações -> E-mail e PDF.');
    }

    const isNetworkOutage = outageType === 'NETWORK';

    if (!isTest) {
        const flagField = isNetworkOutage ? 'system_recovery_network_email_enabled' : 'system_recovery_email_enabled';
        const isEnabled = settings[flagField] === 1 || settings[flagField] === true || settings[flagField] === '1';
        if (!isEnabled) {
            console.log(`[EmailService] Alerta automático de ${isNetworkOutage ? 'rede' : 'energia'} ignorado (desabilitado nas configurações).`);
            return { skipped: true, queued: false };
        }
    }

    const recipientList = Array.isArray(recipients) ? recipients.join(', ') : recipients;

    const downtimeFormatted = downtimeMinutes < 60 
        ? `${downtimeMinutes} minuto(s)` 
        : `${Math.floor(downtimeMinutes / 60)} hora(s) e ${downtimeMinutes % 60} minuto(s)`;

    let defaultSubject = '';
    if (isTest) {
        defaultSubject = isNetworkOutage
            ? `🧪 [TESTE] Notificação de Restabelecimento de Rede - Sistema de Escalas`
            : `🧪 [TESTE] Notificação de Retorno Operacional - Sistema de Escalas`;
    } else {
        defaultSubject = isNetworkOutage
            ? `🌐 [REDE RESTABELECIDA] Conexão de Rede e Internet Normalizada - Sistema de Escalas FEMAR`
            : `🟢 [SISTEMA RESTABELECIDO] Sistema de Escalas FEMAR Online e Operacional`;
    }

    const subject = (settings.system_recovery_email_subject && !isTest)
        ? settings.system_recovery_email_subject
        : defaultSubject;

    const customMessageHtml = customMessage ? `
        <div style="margin: 20px 0; padding: 15px; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px;">
            <p style="margin: 0 0 6px 0; font-weight: bold; color: #1e40af; font-size: 13px;">📢 Comunicado / Orientações da Administração e TI:</p>
            <p style="margin: 0; font-size: 13px; color: #1e3a8a; line-height: 1.5; font-style: italic;">
                "${customMessage.replace(/\n/g, '<br>')}"
            </p>
        </div>
    ` : '';

    const badgeText = isTest
        ? (isNetworkOutage ? 'TESTE DE REDE • CONECTIVIDADE RESTAURADA' : 'TESTE DE NOTIFICAÇÃO • DISPONIBILIDADE')
        : (isNetworkOutage ? 'REDE RESTABELECIDA • INTERNET OPERACIONAL' : 'SISTEMA RESTABELECIDO • OPERACIONAL');

    const headerTitle = isTest
        ? (isNetworkOutage ? 'Simulação de Notificação de Retorno de Rede' : 'Simulação de Notificação de Retorno Operacional')
        : (isNetworkOutage ? 'Conexão de Rede e Internet Normalizada' : 'Sistema de Escalas Online e Operacional');

    const headerSubtitle = isTest
        ? 'Este é um e-mail de simulação para validar o canal de avisos de restabelecimento.'
        : (isNetworkOutage 
            ? 'A conexão de rede/internet do servidor foi restaurada com êxito e os serviços de comunicação externa estão operando normalmente.'
            : 'O servidor do Sistema de Gestão de Escalas da FEMAR foi restabelecido e está totalmente acessível.');

    const bodyParagraph = isNetworkOutage
        ? 'Informamos que a conectividade de rede e acesso à internet do servidor foram restabelecidos com êxito. Todos os serviços que dependem de rede externa (envio de e-mails, sincronização com o ERP TOTVS RM e acesso remoto) estão plenamente operacionais.'
        : 'Informamos que os serviços da aplicação foram restabelecidos com êxito. O sistema está disponível para preenchimento de escalas, submissão de aprovações, emissão de folhas em PDF e integração com o ERP TOTVS RM.';

    const content = `
        <div style="text-align: center; margin-bottom: 25px;">
            <div style="display: inline-block; background-color: #dcfce7; color: #15803d; padding: 6px 18px; border-radius: 20px; font-weight: bold; font-size: 13px; border: 1px solid #86efac; text-transform: uppercase; letter-spacing: 1px;">
                🟢 ${badgeText}
            </div>
            <h2 style="margin: 14px 0 6px 0; color: ${COLORS.primary}; font-size: 23px;">
                ${headerTitle}
            </h2>
            <p style="margin: 0; color: #64748b; font-size: 14px;">
                ${headerSubtitle}
            </p>
        </div>

        <p style="font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
            Prezados(as) Gestores(as), Coordenadores(as) e Usuários(as),
        </p>

        <p style="font-size: 14px; line-height: 1.6; color: ${COLORS.text};">
            ${bodyParagraph}
        </p>

        <!-- Card com Detalhes da Ocorrência e Diagnóstico -->
        <div style="margin: 25px 0; padding: 20px; background-color: #f8fafc; border: 1px solid ${COLORS.border}; border-radius: 12px;">
            <h3 style="margin: 0 0 14px 0; color: ${COLORS.primary}; font-size: 15px; border-bottom: 1px solid ${COLORS.border}; padding-bottom: 8px;">
                📊 Diagnóstico do Retorno
            </h3>

            <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                <tr>
                    <td style="padding: 7px 0; color: #64748b; width: 42%;"><strong>Estado Atual:</strong></td>
                    <td style="padding: 7px 0; color: #16a34a; font-weight: bold;">● Online / Serviços Operacionais</td>
                </tr>
                <tr>
                    <td style="padding: 7px 0; color: #64748b;"><strong>Horário de Restabelecimento:</strong></td>
                    <td style="padding: 7px 0; color: ${COLORS.text}; font-weight: 600;">${restoredDate || new Date().toLocaleString('pt-BR')}</td>
                </tr>
                ${lastActiveDate ? `
                <tr>
                    <td style="padding: 7px 0; color: #64748b;"><strong>Último Registro Ativo Antes da Queda:</strong></td>
                    <td style="padding: 7px 0; color: ${COLORS.text};">${lastActiveDate}</td>
                </tr>
                ` : ''}
                <tr>
                    <td style="padding: 7px 0; color: #64748b;"><strong>Tempo Estimado Fora do Ar:</strong></td>
                    <td style="padding: 7px 0; color: ${COLORS.text}; font-weight: 600;">~${downtimeFormatted}</td>
                </tr>
                <tr>
                    <td style="padding: 7px 0; color: #64748b;"><strong>Motivo Identificado:</strong></td>
                    <td style="padding: 7px 0; color: #334155;">${reason || 'Interrupção temporária de energia elétrica ou reinicialização do servidor'}</td>
                </tr>
            </table>
        </div>

        ${customMessageHtml}

        <!-- Orientações Importantes -->
        <div style="margin: 20px 0; padding: 16px; background-color: #fefce8; border-left: 4px solid #eab308; border-radius: 0 8px 8px 0; font-size: 13px; color: #854d0e;">
            <p style="margin: 0 0 6px 0; font-weight: bold; font-size: 14px;">⚠️ Orientações aos Gestores e Usuários:</p>
            <ul style="margin: 0; padding-left: 20px; line-height: 1.5;">
                <li style="margin-bottom: 4px;">Todos os dados previamente gravados e históricos foram preservados com integridade no banco de dados.</li>
                <li style="margin-bottom: 4px;">Caso você estivesse editando uma escala no exato momento da queda de energia ou interrupção, recomendamos entrar no sistema para revisar se os últimos cliques foram salvos.</li>
                <li>As aprovações pendentes e links de confirmação continuam válidos.</li>
            </ul>
        </div>

        <div style="margin-top: 35px; text-align: center;">
            <a href="${process.env.APP_FRONTEND_URL || process.env.APP_URL || 'http://localhost:3000'}" style="display: inline-block; padding: 15px 36px; background-color: ${COLORS.primary}; color: ${COLORS.white}; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 15px; box-shadow: 0 4px 10px rgba(0, 51, 102, 0.25);">
                Acessar o Sistema de Escalas ➔
            </a>
        </div>
    `;

    return sendMailWithQueue(settings, {
        from: `"Sistema de Escalas FEMAR" <${settings.smtpUser}>`,
        to: recipientList,
        subject: subject,
        html: emailLayout(content, 'Restabelecimento do Sistema'),
    }, {
        emailType: isNetworkOutage ? 'NETWORK_RECOVERY' : 'SYSTEM_RECOVERY',
        contextLabel: isTest ? 'Teste de Retorno do Sistema' : 'Comunicado de Restabelecimento',
        skipQueue: isTest
    });
};

module.exports = { 
    sendPublishNotification, 
    sendWelcomeEmail, 
    sendTestEmail, 
    sendPasswordResetEmail, 
    sendApprovalRequest, 
    sendBackupEmail, 
    generateHtmlScheduleTable, 
    generateHtmlLegend, 
    createTransporter, 
    sendMailWithQueue,
    emailLayout, 
    sendReportPdf, 
    sendTotvsErrorAlertEmail, 
    sendTotvsPermissionPendingEmail,
    sendManagerScheduleDeadlineEmail,
    sendSystemRecoveryAlertEmail
};