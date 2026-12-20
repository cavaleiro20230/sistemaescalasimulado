const archiver = require('archiver');
const AdmZip = require('adm-zip');
const fs = require('fs');
const path = require('path');
const { PassThrough } = require('stream');
const db = require('../config/db');
const auditService = require('../services/auditService');

const BACKUP_DIR = path.join(__dirname, '..', '..', 'backups');

if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

// Helper para calcular a segunda-feira da semana atual (usado na migração de backups antigos)
const getCurrentMonday = () => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    return monday.toISOString().split('T')[0];
};

const _generateBackupArchive = async (backupType, outputStream, userEmail) => {
    const archive = archiver('zip', { zlib: { level: 9 } });

    return new Promise(async (resolve, reject) => {
        archive.on('warning', (err) => {
            if (err.code !== 'ENOENT') console.warn(err);
            else reject(err);
        });
        archive.on('error', (err) => reject(err));
        archive.on('end', () => resolve());

        archive.pipe(outputStream);

        try {
            const [tables] = await db.query('SHOW TABLES');
            const tableNames = tables.map(t => t[Object.keys(t)[0]]);
            const tablesToBackup = tableNames.filter(name => name !== 'permissions');

            for (const tableName of tablesToBackup) {
                const [rows] = await db.query(`SELECT * FROM \`${tableName}\``);
                archive.append(JSON.stringify(rows, null, 2), { name: `database/${tableName}.json` });
            }

            const summary = {
                backup_generated_at: new Date().toISOString(),
                generated_by: userEmail,
                type: backupType,
                tables_included: tablesToBackup
            };
            archive.append(JSON.stringify(summary, null, 2), { name: 'summary.json' });

            await archive.finalize();
        } catch (err) {
            reject(err);
        }
    });
};

const _generateBackupBuffer = async (backupType, userEmail) => {
    const archive = archiver('zip', { zlib: { level: 9 } });
    const chunks = [];

    return new Promise(async (resolve, reject) => {
        archive.on('data', (chunk) => chunks.push(chunk));
        archive.on('warning', (err) => {
            if (err.code !== 'ENOENT') console.warn(err);
            else reject(err);
        });
        archive.on('error', (err) => reject(err));
        archive.on('end', () => resolve(Buffer.concat(chunks)));

        try {
            const [tables] = await db.query('SHOW TABLES');
            const tableNames = tables.map(t => t[Object.keys(t)[0]]);
            const tablesToBackup = tableNames.filter(name => name !== 'permissions');

            for (const tableName of tablesToBackup) {
                const [rows] = await db.query(`SELECT * FROM \`${tableName}\``);
                archive.append(JSON.stringify(rows, null, 2), { name: `database/${tableName}.json` });
            }

            const summary = {
                backup_generated_at: new Date().toISOString(),
                generated_by: userEmail,
                type: backupType,
                tables_included: tablesToBackup
            };
            archive.append(JSON.stringify(summary, null, 2), { name: 'summary.json' });

            await archive.finalize();
        } catch (err) {
            reject(err);
        }
    });
};

const createBackup = async (req, res) => {
    const today = new Date().toISOString().split('T')[0];
    const fileName = `backup-manual-${today}.zip`;

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

    try {
        await _generateBackupArchive('complete', res, req.user.email);
        await auditService.logAction(req.user.id, 'SYSTEM_BACKUP_CREATE', `Backup manual baixado.`);
    } catch (error) {
        console.error('Manual backup failed:', error);
        if (!res.headersSent) res.status(500).json({ message: 'Falha ao gerar backup.' });
    }
};

const runManualServerBackup = async (req, res) => {
    const timestamp = new Date().toISOString().replace(/:/g, '-').slice(0, 19);
    const fileName = `backup-manual-servidor-${timestamp}.zip`;
    const filePath = path.join(BACKUP_DIR, fileName);
    const outputStream = fs.createWriteStream(filePath);

    try {
        await _generateBackupArchive('complete', outputStream, req.user.email);
        await auditService.logAction(req.user.id, 'SYSTEM_BACKUP_SERVER', `Backup manual criado no servidor: ${fileName}`);
        res.json({ message: 'Backup criado com sucesso no servidor!', filename: fileName });
    } catch (error) {
        console.error('Manual server backup failed:', error);
        res.status(500).json({ message: 'Falha ao gravar backup no servidor.', error: error.message });
    }
};

const performScheduledBackup = async (settings) => {
    const timestamp = new Date().toISOString().replace(/:/g, '-').slice(0, 19);
    const fileName = `backup-auto-${settings.backup_type}-${timestamp}.zip`;
    const filePath = path.join(BACKUP_DIR, fileName);
    const outputStream = fs.createWriteStream(filePath);

    try {
        await _generateBackupArchive(settings.backup_type, outputStream, 'sistema-automatico');
        await auditService.logAction(null, 'SYSTEM_BACKUP_SCHEDULED', `Backup automático criado: ${fileName}`);
        console.log(`[Backup] Backup agendado concluído: ${fileName}`);
    } catch (error) {
        console.error('[Backup] Erro no backup agendado:', error);
        await auditService.logAction(null, 'SYSTEM_BACKUP_ERROR', `Falha no backup automático: ${error.message}`);
    }
};

const restoreBackup = async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'Nenhum arquivo enviado.' });

    const connection = await db.getConnection();
    try {
        const zip = new AdmZip(req.file.buffer);
        const zipEntries = zip.getEntries();
        const dbEntries = zipEntries.filter(entry => entry.entryName.startsWith('database/') && entry.entryName.endsWith('.json'));

        await connection.beginTransaction();
        await connection.query('SET FOREIGN_KEY_CHECKS=0;');

        for (const entry of dbEntries) {
            const tableName = entry.entryName.replace('database/', '').replace('.json', '');
            if (tableName === 'permissions') continue;

            // Obter estrutura real da tabela no banco de destino
            const [tableInfo] = await connection.query(`DESCRIBE \`${tableName}\``);
            const validColumns = tableInfo.map(info => info.Field);
            const dateColumns = tableInfo
                .filter(info => info.Type.includes('date') || info.Type.includes('timestamp'))
                .map(info => ({ field: info.Field, type: info.Type.toLowerCase() }));

            let jsonData = JSON.parse(entry.getData().toString('utf8'));

            await connection.query(`TRUNCATE TABLE \`${tableName}\``);
            
            if (jsonData.length > 0) {
                const keysInBackup = Object.keys(jsonData[0]);
                let columnsToInsert = keysInBackup.filter(key => validColumns.includes(key));
                
                // COMPATIBILIDADE: Se o backup for antigo (sem week_start_date) mas a tabela nova exigir, injetamos a data
                if (tableName === 'schedules' && !columnsToInsert.includes('week_start_date')) {
                    const defaultMonday = getCurrentMonday();
                    columnsToInsert.push('week_start_date');
                    jsonData = jsonData.map(row => ({
                        ...row,
                        week_start_date: defaultMonday
                    }));
                    console.log(`[Restore] Migrando tabela 'schedules' antiga. Injetando data: ${defaultMonday}`);
                }

                if (columnsToInsert.length === 0) continue;

                const values = jsonData.map(row => {
                    return columnsToInsert.map(col => {
                        let value = row[col];
                        
                        const dateInfo = dateColumns.find(d => d.field === col);
                        
                        if (dateInfo && value) {
                            try {
                                const d = new Date(value);
                                if (!isNaN(d.getTime())) {
                                    if (dateInfo.type === 'date') {
                                        return d.toISOString().split('T')[0];
                                    }
                                    return d.toISOString().slice(0, 19).replace('T', ' ');
                                }
                            } catch (e) {
                                return value;
                            }
                        }
                        
                        if (typeof value === 'boolean') {
                            return value ? 1 : 0;
                        }

                        return value;
                    });
                });

                if (values.length > 0) {
                    const sql = `INSERT INTO \`${tableName}\` (${columnsToInsert.map(c => `\`${c}\``).join(', ')}) VALUES ?`;
                    await connection.query(sql, [values]);
                }
            }
        }

        await connection.query('SET FOREIGN_KEY_CHECKS=1;');
        await connection.commit();
        await auditService.logAction(req.user.id, 'SYSTEM_BACKUP_RESTORE', 'Sistema restaurado via backup (com auto-migração se necessário).');
        res.json({ message: 'Backup restaurado com sucesso!' });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error('Restore failed:', error);
        res.status(500).json({ message: 'Erro na restauração.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

const listServerBackups = async (req, res) => {
    try {
        if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
        const files = fs.readdirSync(BACKUP_DIR);
        const details = files
            .filter(f => f.endsWith('.zip'))
            .map(f => {
                const stats = fs.statSync(path.join(BACKUP_DIR, f));
                return { filename: f, size: `${(stats.size / 1024).toFixed(2)} KB`, createdAt: stats.birthtime.toISOString() };
            })
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        res.json(details);
    } catch (error) {
        res.status(500).json({ message: 'Erro ao listar backups.' });
    }
};

const downloadServerBackup = (req, res) => {
    const filePath = path.join(BACKUP_DIR, path.basename(req.params.filename));
    if (!fs.existsSync(filePath)) return res.status(404).json({ message: 'Arquivo não encontrado.' });
    res.download(filePath);
};

const deleteServerBackup = (req, res) => {
    const filePath = path.join(BACKUP_DIR, path.basename(req.params.filename));
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.status(204).send();
};

const restoreFromServerFile = async (req, res) => {
    const { filename } = req.body;
    if (!filename || typeof filename !== 'string') {
        return res.status(400).json({ message: 'Nome do arquivo inválido ou não fornecido.' });
    }

    const filePath = path.join(BACKUP_DIR, path.basename(filename));
    if (!fs.existsSync(filePath)) return res.status(404).json({ message: 'Arquivo de backup não encontrado no servidor.' });

    const connection = await db.getConnection();
    try {
        const zip = new AdmZip(filePath);
        const zipEntries = zip.getEntries();
        const dbEntries = zipEntries.filter(entry => entry.entryName.startsWith('database/') && entry.entryName.endsWith('.json'));

        await connection.beginTransaction();
        await connection.query('SET FOREIGN_KEY_CHECKS=0;');

        for (const entry of dbEntries) {
            const tableName = entry.entryName.replace('database/', '').replace('.json', '');
            if (tableName === 'permissions') continue;

            const [tableInfo] = await connection.query(`DESCRIBE \`${tableName}\``);
            const validColumns = tableInfo.map(info => info.Field);
            const dateColumns = tableInfo
                .filter(info => info.Type.includes('date') || info.Type.includes('timestamp'))
                .map(info => ({ field: info.Field, type: info.Type.toLowerCase() }));

            let jsonData = JSON.parse(entry.getData().toString('utf8'));

            await connection.query(`TRUNCATE TABLE \`${tableName}\``);
            
            if (jsonData.length > 0) {
                const keysInBackup = Object.keys(jsonData[0]);
                let columnsToInsert = keysInBackup.filter(key => validColumns.includes(key));
                
                if (tableName === 'schedules' && !columnsToInsert.includes('week_start_date')) {
                    const defaultMonday = getCurrentMonday();
                    columnsToInsert.push('week_start_date');
                    jsonData = jsonData.map(row => ({
                        ...row,
                        week_start_date: defaultMonday
                    }));
                }

                if (columnsToInsert.length === 0) continue;

                const values = jsonData.map(row => {
                    return columnsToInsert.map(col => {
                        let value = row[col];
                        const dateInfo = dateColumns.find(d => d.field === col);
                        if (dateInfo && value) {
                            try {
                                const d = new Date(value);
                                if (!isNaN(d.getTime())) {
                                    if (dateInfo.type === 'date') return d.toISOString().split('T')[0];
                                    return d.toISOString().slice(0, 19).replace('T', ' ');
                                }
                            } catch (e) { return value; }
                        }
                        if (typeof value === 'boolean') return value ? 1 : 0;
                        return value;
                    });
                });

                if (values.length > 0) {
                    const sql = `INSERT INTO \`${tableName}\` (${columnsToInsert.map(c => `\`${c}\``).join(', ')}) VALUES ?`;
                    await connection.query(sql, [values]);
                }
            }
        }

        await connection.query('SET FOREIGN_KEY_CHECKS=1;');
        await connection.commit();
        await auditService.logAction(req.user.id, 'SYSTEM_BACKUP_RESTORE_SERVER', `Sistema restaurado via arquivo do servidor: ${filename}`);
        res.json({ message: 'Backup restaurado com sucesso!' });
    } catch (error) {
        if (connection) await connection.rollback();
        console.error('Server file restore failed:', error);
        res.status(500).json({ message: 'Erro na restauração.', error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

const emailService = require('../services/emailService');

const sendBackup = async (req, res) => {
    try {
        const { pdfBase64, subject, htmlContent } = req.body;
        const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
        const appSettings = settingsRows[0] || {};
        
        // Super Admin email for backup
        const [superAdminRows] = await db.query('SELECT email FROM users WHERE id = 1');
        const superAdminEmail = (superAdminRows.length > 0 ? superAdminRows[0].email : null) || process.env.ADMIN_EMAIL;
        
        // Target email (can be the one requesting or the super admin)
        let targetEmail = req.user.email;
        const isSuperAdmin = Number(req.user.id) === 1;

        if (!targetEmail && !superAdminEmail) {
            return res.status(500).json({ success: false, message: 'Admin email not configured.' });
        }

        if (!pdfBase64) {
            return res.status(400).json({ success: false, message: 'PDF data is required.' });
        }

        const settings = {
            smtpHost: appSettings.smtpHost || process.env.EMAIL_SERVICE_HOST,
            smtpPort: appSettings.smtpPort || process.env.EMAIL_SERVICE_PORT,
            smtpUser: appSettings.smtpUser || process.env.EMAIL_SERVICE_USER,
            smtpPass: appSettings.smtpPass || process.env.EMAIL_SERVICE_PASS,
        };

        const attachments = [
            {
                filename: 'relatorio_escala.pdf',
                content: pdfBase64,
                encoding: 'base64',
                contentType: 'application/pdf',
            }
        ];

        // ONLY Super Admin receives the database backup ZIP
        if (isSuperAdmin) {
            try {
                const today = new Date().toISOString().split('T')[0];
                const backupFileName = `backup-dados-${today}.zip`;
                
                // Generate buffer and await it
                const backupBuffer = await _generateBackupBuffer('complete', req.user.email);
                
                attachments.push({
                    filename: backupFileName,
                    content: backupBuffer,
                    contentType: 'application/zip',
                });
                console.log(`[Backup Email] ZIP attached for Super Admin: ${targetEmail}`);
            } catch (backupErr) {
                console.error('[Backup Email] Failed to generate ZIP attachment:', backupErr);
                // Continue without ZIP if it fails, or we could fail the whole request
            }
        }

        const emailSubject = subject || 'Relatório do Sistema de Escalas';
        const emailHtmlContent = htmlContent || 'Segue em anexo o relatório de escalas.';

        await emailService.sendBackupEmail({
            settings,
            adminEmail: targetEmail,
            subject: emailSubject,
            htmlContent: emailHtmlContent,
            attachments,
        });

        await auditService.logAction(req.user.id, 'EMAIL_REPORT_SENT', `Relatório enviado para ${targetEmail} (ZIP: ${isSuperAdmin})`);
        return res.status(200).json({ success: true, message: 'Relatório enviado com sucesso!' });

    } catch (error) {
        console.error('Error in sendBackup:', error);
        return res.status(500).json({ success: false, message: 'Erro interno do servidor ao enviar relatório.' });
    }
};

const sendScheduledReportEmail = async () => {
    try {
        const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
        if (settingsRows.length === 0) return { success: false, message: 'Settings not found' };
        
        const appSettings = settingsRows[0];
        
        // Database backup ALWAYS goes to Super Admin (id 1)
        const [superAdminRows] = await db.query('SELECT email FROM users WHERE id = 1');
        if (superAdminRows.length === 0) {
            console.error('[Scheduled Report] Super Admin email not found.');
            return { success: false, message: 'Super Admin email not found.' };
        }
        const superAdminEmail = superAdminRows[0].email || process.env.ADMIN_EMAIL;
        if (!superAdminEmail) {
            console.error('[Scheduled Report] Super Admin email not found and no fallback configured.');
            return { success: false, message: 'Super Admin email not found.' };
        }

        const settings = {
            smtpHost: appSettings.smtpHost || process.env.EMAIL_SERVICE_HOST,
            smtpPort: appSettings.smtpPort || process.env.EMAIL_SERVICE_PORT,
            smtpUser: appSettings.smtpUser || process.env.EMAIL_SERVICE_USER,
            smtpPass: appSettings.smtpPass || process.env.EMAIL_SERVICE_PASS,
        };

        // Fetch data for the report
        const [totalCollaboratorsResult] = await db.query('SELECT COUNT(*) AS total FROM collaborators');
        const totalCollaborators = totalCollaboratorsResult[0].total;

        const [totalSchedulesResult] = await db.query('SELECT COUNT(*) AS total FROM schedules');
        const totalSchedules = totalSchedulesResult[0].total;

        const subject = 'Backup Semanal e Relatório de Escalas (Super Admin)';
        const htmlContent = `
            <h1>Relatório e Backup de Segurança</h1>
            <p>Este é um envio automatizado contendo o backup do banco de dados e o resumo das escalas.</p>
            <table border="1" style="width:100%; border-collapse: collapse;">
                <thead>
                    <tr>
                        <th style="padding: 8px; text-align: left;">Métrica</th>
                        <th style="padding: 8px; text-align: left;">Valor</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td style="padding: 8px; text-align: left;">Total de Colaboradores</td>
                        <td style="padding: 8px; text-align: left;">${totalCollaborators}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px; text-align: left;">Total de Agendamentos</td>
                        <td style="padding: 8px; text-align: left;">${totalSchedules}</td>
                    </tr>
                </tbody>
            </table>
            <p>Gerado em: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
        `;

        const today = new Date().toISOString().split('T')[0];
        const backupFileName = `backup-seguranca-${today}.zip`;

        // Generate buffer and await it
        const backupBuffer = await _generateBackupBuffer('complete', 'sistema-automatico');

        await emailService.sendBackupEmail({
            settings,
            adminEmail: superAdminEmail,
            subject,
            htmlContent,
            attachments: [
                {
                    filename: backupFileName,
                    content: backupBuffer,
                    contentType: 'application/zip',
                }
            ],
        });

        await auditService.logAction(null, 'SYSTEM_BACKUP_EMAIL_SENT', `Backup automático enviado para Super Admin: ${superAdminEmail}`);
        console.log('[Scheduled Report] Backup e relatório enviado para o Super Admin.');
        return { success: true, message: 'Backup enviado com sucesso!' };
    } catch (error) {
        console.error('[Scheduled Report] Erro ao enviar backup:', error);
        return { success: false, message: 'Erro ao enviar backup.', error };
    }
};

const sendHRMonthlyReportEmail = async () => {
    try {
        const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
        if (settingsRows.length === 0) return { success: false, message: 'Settings not found' };
        
        const appSettings = settingsRows[0];
        const hrEmail = appSettings.hrEmail;
        
        if (!hrEmail) {
            console.warn('[HR Report] HR email not configured. Skipping monthly report.');
            return { success: false, message: 'HR email not configured.' };
        }

        const settings = {
            smtpHost: appSettings.smtpHost || process.env.EMAIL_SERVICE_HOST,
            smtpPort: appSettings.smtpPort || process.env.EMAIL_SERVICE_PORT,
            smtpUser: appSettings.smtpUser || process.env.EMAIL_SERVICE_USER,
            smtpPass: appSettings.smtpPass || process.env.EMAIL_SERVICE_PASS,
        };

        // Calculate Period
        const periodType = appSettings.hr_report_period_type || 'custom_days';
        const periodStartDay = appSettings.hr_report_period_start_day || 21;
        const periodEndDay = appSettings.hr_report_period_end_day || 20;
        const timezone = appSettings.timezone || 'America/Sao_Paulo';
        
        // Get current date in the configured timezone
        const nowRaw = new Date();
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            year: 'numeric', month: 'numeric', day: 'numeric'
        });
        const parts = formatter.formatToParts(nowRaw);
        const dp = {};
        parts.forEach(p => dp[p.type] = p.value);
        
        const now = new Date(parseInt(dp.year), parseInt(dp.month) - 1, parseInt(dp.day));
        
        let startDate, endDate;

        if (periodType === 'specific_dates') {
            if (!appSettings.hr_report_period_start_date || !appSettings.hr_report_period_end_date) {
                return { success: false, message: 'Datas específicas não configuradas para o relatório.' };
            }
            startDate = new Date(appSettings.hr_report_period_start_date);
            endDate = new Date(appSettings.hr_report_period_end_date);
        } else if (periodType === 'same_month') {
            let targetYear = now.getFullYear();
            let targetMonth = now.getMonth();
            
            // Se o relatório for gerado no início do mês (ex: dia 1 a 15), provavelmente é referente ao mês anterior.
            // Se for gerado no final do mês (ex: dia 25 a 31), é referente ao mês atual.
            if (now.getDate() < 15) {
                targetMonth -= 1;
                if (targetMonth < 0) {
                    targetMonth = 11;
                    targetYear -= 1;
                }
            }
            
            startDate = new Date(Date.UTC(targetYear, targetMonth, 1));
            // Get last day of the month
            endDate = new Date(Date.UTC(targetYear, targetMonth + 1, 0));
        } else {
            // Custom days logic
            let endYear = now.getFullYear();
            let endMonth = now.getMonth();
            
            // If today is before the end day, the most recent period ended in the previous month
            if (now.getDate() < periodEndDay) {
                endMonth -= 1;
            }
            
            endDate = new Date(Date.UTC(endYear, endMonth, periodEndDay));
            startDate = new Date(Date.UTC(endYear, endMonth - 1, periodStartDay));
        }
        
        // Ensure dates are valid
        if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
             return { success: false, message: 'Datas calculadas para o relatório são inválidas.' };
        }

        // Adjust for timezone offset to prevent off-by-one day errors when formatting
        const startDateStr = new Date(startDate.getTime() + startDate.getTimezoneOffset() * 60000).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
        const endDateStr = new Date(endDate.getTime() + endDate.getTimezoneOffset() * 60000).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
        const startDateIso = startDate.toISOString().split('T')[0];
        const endDateIso = endDate.toISOString().split('T')[0];

        // Fetch metrics for HR
        const [totalCollaboratorsResult] = await db.query('SELECT COUNT(*) AS total FROM collaborators');
        const totalCollaborators = totalCollaboratorsResult[0].total;

        // Count schedules in the period
        const [totalSchedulesResult] = await db.query(
            'SELECT COUNT(*) AS total FROM schedules WHERE week_start_date BETWEEN ? AND ?',
            [startDateIso, endDateIso]
        );
        const totalSchedules = totalSchedulesResult[0].total;

        // Fetch all collaborators with their schedules in the period
        // We'll get the most recent schedule within the period for each collaborator for the table
        const [collaborators] = await db.query(`
            SELECT 
                c.id, c.name, c.department,
                s.seg, s.ter, s.qua, s.qui, s.sex, s.sab, s.dom,
                s.seg_comment, s.ter_comment, s.qua_comment, s.qui_comment, s.sex_comment, s.sab_comment, s.dom_comment,
                s.week_start_date
            FROM collaborators c
            LEFT JOIN schedules s ON c.id = s.collaborator_id AND s.week_start_date = (
                SELECT MAX(week_start_date) 
                FROM schedules 
                WHERE collaborator_id = c.id AND week_start_date BETWEEN ? AND ?
            )
            ORDER BY c.name
        `, [startDateIso, endDateIso]);

        // Prepare data for the schedule table
        const formattedCollaborators = collaborators.map(c => ({
            id: c.id,
            name: c.name,
            department: c.department,
            schedule: {
                seg: c.seg || '--', ter: c.ter || '--', qua: c.qua || '--', qui: c.qui || '--', sex: c.sex || '--', sab: c.sab || '--', dom: c.dom || '--',
                seg_comment: c.seg_comment, ter_comment: c.ter_comment, qua_comment: c.qua_comment, qui_comment: c.qui_comment, sex_comment: c.sex_comment, sab_comment: c.sab_comment, dom_comment: c.dom_comment,
            }
        }));

        const scheduleTableHtml = emailService.generateHtmlScheduleTable(formattedCollaborators, appSettings.activeWeekdays);
        
        // Fetch statuses for the legend
        const [statuses] = await db.query('SELECT * FROM schedule_statuses ORDER BY id');
        const legendHtml = emailService.generateHtmlLegend(statuses);
        
        const subject = `Relatório Analítico Mensal de Escalas (${startDateStr} - ${endDateStr})`;
        const htmlContent = `
            <h1>Relatório Mensal de Escalas - RH</h1>
            <p>Prezada Gerência de Recursos Humanos,</p>
            <p>Segue o relatório analítico mensal das atividades de escala do sistema para o período de <strong>${startDateStr}</strong> a <strong>${endDateStr}</strong>.</p>
            <ul>
                <li>Total de Colaboradores Ativos: ${totalCollaborators}</li>
                <li>Total de Agendamentos no Período: ${totalSchedules}</li>
            </ul>

            <h2 style="margin-top: 30px; color: #003366;">Última Escala Registrada no Período</h2>
            ${scheduleTableHtml}

            ${legendHtml}

            <p>Para detalhes completos e histórico de todas as semanas, acesse o painel administrativo do sistema.</p>
            <p>Gerado em: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
        `;

        const mailOptions = {
            from: `"Sistema de Escalas" <${settings.smtpUser}>`,
            to: hrEmail,
            subject: subject,
            html: emailService.emailLayout(htmlContent, subject),
            attachments: [],
        };

        await emailService.sendMailWithQueue(settings, mailOptions, {
            emailType: 'HR_MONTHLY_REPORT',
            contextLabel: subject
        });

        await auditService.logAction(null, 'HR_MONTHLY_REPORT_SENT', `Relatório mensal enviado para o RH: ${hrEmail}`);
        console.log('[HR Report] Relatório mensal enviado para o RH.');
        return { success: true };
    } catch (error) {
        console.error('[HR Report] Erro ao enviar relatório para o RH:', error);
        return { success: false, error };
    }
};

const sendHRReportOnDemand = async (startDate, endDate, userId, isScheduled = false) => {
    try {
        const [settingsRows] = await db.query('SELECT * FROM app_settings WHERE id = 1');
        if (settingsRows.length === 0) return { success: false, message: 'Settings not found' };
        
        const appSettings = settingsRows[0];
        const hrEmail = appSettings.hrEmail;
        
        if (!hrEmail) {
            console.warn('[HR Report] HR email not configured. Skipping report.');
            return { success: false, message: 'HR email not configured.' };
        }

        const settings = {
            smtpHost: appSettings.smtpHost || process.env.EMAIL_SERVICE_HOST,
            smtpPort: appSettings.smtpPort || process.env.EMAIL_SERVICE_PORT,
            smtpUser: appSettings.smtpUser || process.env.EMAIL_SERVICE_USER,
            smtpPass: appSettings.smtpPass || process.env.EMAIL_SERVICE_PASS,
        };

        // Fetch all collaborators
        const [collaboratorsData] = await db.query(`SELECT id, name, department FROM collaborators ORDER BY name`);

        // Fetch all relevant schedules for the given date range
        // We need to find all week_start_dates that overlap with the requested period
        const [schedulesRaw] = await db.query(`
            SELECT
                s.collaborator_id, s.week_start_date,
                s.seg, s.ter, s.qua, s.qui, s.sex, s.sab, s.dom,
                s.seg_comment, s.ter_comment, s.qua_comment, s.qui_comment, s.sex_comment, s.sab_comment, s.dom_comment
            FROM schedules s
            WHERE s.week_start_date <= ? AND DATE_ADD(s.week_start_date, INTERVAL 6 DAY) >= ?
            ORDER BY s.collaborator_id, s.week_start_date
        `, [endDate, startDate]);

        // Group schedules by collaborator and week_start_date
        const schedulesByCollaboratorAndWeek = schedulesRaw.reduce((acc, s) => {
            if (!acc[s.collaborator_id]) acc[s.collaborator_id] = {};
            acc[s.collaborator_id][s.week_start_date.toISOString().split('T')[0]] = s;
            return acc;
        }, {});

        // Generate a list of all dates in the report period
        const getDatesInRange = (start, end) => {
            const dates = [];
            let currentDate = new Date(start);
            while (currentDate <= new Date(end)) {
                dates.push(currentDate.toISOString().split('T')[0]);
                currentDate.setUTCDate(currentDate.getUTCDate() + 1);
            }
            return dates;
        };
        const allDatesInPeriod = getDatesInRange(startDate, endDate);
        const activeDaysKeys = (appSettings?.activeWeekdays || 'seg,ter,qua,qui,sex').split(',');
        const WEEKDAYS_MAP = {
            'seg': 0, 'ter': 1, 'qua': 2, 'qui': 3, 'sex': 4, 'sab': 5, 'dom': 6
        };
        const WEEKDAYS_KEYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

        const formattedCollaborators = collaboratorsData.map(c => {
            const collaboratorSchedule = { ...c, schedule: {} };
            
            allDatesInPeriod.forEach(dateStr => {
                const date = new Date(dateStr);
                const dayOfWeekKey = WEEKDAYS_KEYS[date.getUTCDay()];
                const mondayOfThatWeek = new Date(date);
                mondayOfThatWeek.setUTCDate(date.getUTCDate() - date.getUTCDay() + (date.getUTCDay() === 0 ? -6 : 1));
                const mondayOfThatWeekStr = mondayOfThatWeek.toISOString().split('T')[0];

                const scheduleForWeek = schedulesByCollaboratorAndWeek[c.id]?.[mondayOfThatWeekStr];
                
                if (scheduleForWeek && activeDaysKeys.includes(dayOfWeekKey)) {
                    collaboratorSchedule.schedule[dateStr] = scheduleForWeek[dayOfWeekKey] || '--';
                    collaboratorSchedule.schedule[`${dateStr}_comment`] = scheduleForWeek[`${dayOfWeekKey}_comment`];
                } else {
                    collaboratorSchedule.schedule[dateStr] = '--';
                }
            });
            return collaboratorSchedule;
        });

        // Generate HTML table for the custom period
        const generateHtmlScheduleTableForPeriod = (collabs, periodStartDate, periodEndDate, activeDays) => {
            const activeDaysKeys = (activeDays || 'seg,ter,qua,qui,sex').split(',');
            const displayedDates = getDatesInRange(periodStartDate, periodEndDate).filter(dateStr => {
                const date = new Date(dateStr);
                const dayOfWeekKey = WEEKDAYS_KEYS[date.getUTCDay()];
                return activeDaysKeys.includes(dayOfWeekKey);
            });

            let table = `
            <div style="overflow-x: auto; margin: 20px 0;">
                <table style="width: 100%; border-collapse: separate; border-spacing: 0; font-family: sans-serif; font-size: 13px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                    <thead>
                        <tr style="background-color: #003366; color: #ffffff;">
                            <th style="padding: 12px 15px; text-align: left; border-bottom: 1px solid #003366;">Colaborador</th>
                            <th style="padding: 12px 15px; text-align: left; border-bottom: 1px solid #003366;">Setor</th>
                            ${displayedDates.map(date => `<th style="padding: 12px 15px; text-align: center; border-bottom: 1px solid #003366;">${new Date(date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })}</th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>`;
        
            collabs.forEach((c, index) => {
                const rowBg = index % 2 === 0 ? '#ffffff' : '#f8fafc';
                table += `
                        <tr style="background-color: ${rowBg};">
                            <td style="padding: 10px 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #1e293b;">${c.name}</td>
                            <td style="padding: 10px 15px; border-bottom: 1px solid #e2e8f0; color: #1e293b;">${c.department}</td>
                            ${displayedDates.map(dateStr => {
                                const status = c.schedule[dateStr] || '--';
                                const comment = c.schedule[`${dateStr}_comment`];
                                let statusStyle = 'color: #64748b;';
                                if (status === 'HOME') statusStyle = 'color: #16a34a; font-weight: bold;';
                                if (status === 'FEMAR') statusStyle = 'color: #003366; font-weight: bold;';
                                
                                return `
                                <td style="padding: 10px 15px; text-align: center; border-bottom: 1px solid #e2e8f0;">
                                    <div style="${statusStyle}">${status}</div>
                                    ${comment ? `<div style="font-size: 10px; font-style: italic; color: #64748b; margin-top: 4px; line-height: 1.2;">${comment}</div>` : ''}
                                </td>`;
                            }).join('')}
                        </tr>`;
            });
        
            table += `</tbody></table></div>`;
            return table;
        };

        const scheduleTableHtml = generateHtmlScheduleTableForPeriod(formattedCollaborators, startDate, endDate, appSettings.activeWeekdays);
        
        // Fetch statuses for the legend
        const [statuses] = await db.query('SELECT * FROM schedule_statuses ORDER BY id');
        const legendHtml = emailService.generateHtmlLegend(statuses);

        const formatDateUTC = (dateStr) => {
            if (!dateStr) return '';
            const [y, m, d] = dateStr.split('-').map(Number);
            return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
        };

        const subject = `Relatório de Escalas - Período: ${formatDateUTC(startDate)} a ${formatDateUTC(endDate)}`;
        const htmlContent = `
            <h1>Relatório de Escalas - RH</h1>
            <p>Prezada Gerência de Recursos Humanos,</p>
            <p>Segue o relatório de escalas para o período de <strong>${formatDateUTC(startDate)}</strong> a <strong>${formatDateUTC(endDate)}</strong>.</p>

            <h2 style="margin-top: 30px; color: #003366;">Detalhes da Escala por Colaborador</h2>
            ${scheduleTableHtml}

            ${legendHtml}

            <p>Para detalhes completos, acesse o painel administrativo do sistema.</p>
            <p>Gerado em: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
        `;

        const mailOptions = {
            from: `"Sistema de Escalas" <${settings.smtpUser}>`,
            to: hrEmail,
            subject: subject,
            html: emailService.emailLayout(htmlContent, subject),
            attachments: [],
        };

        await emailService.sendMailWithQueue(settings, mailOptions, {
            emailType: 'HR_REPORT_ON_DEMAND',
            contextLabel: subject,
            triggeredByUserId: userId || null
        });

        if (userId) {
            await auditService.logAction(userId, 'HR_REPORT_ON_DEMAND_SENT', `Relatório de RH sob demanda enviado para ${hrEmail} para o período ${startDate} a ${endDate}`);
        } else if (isScheduled) {
            await auditService.logAction(null, 'HR_MONTHLY_REPORT_SENT', `Relatório mensal agendado enviado para o RH: ${hrEmail}`);
        }
        
        console.log('[HR Report] Relatório enviado para o RH.');
        return { success: true };
    } catch (error) {
        console.error('[HR Report] Erro ao enviar relatório para o RH:', error);
        return { success: false, error };
    }
};

module.exports = { 
    createBackup, restoreBackup, performScheduledBackup, 
    listServerBackups, downloadServerBackup, deleteServerBackup, runManualServerBackup,
    restoreFromServerFile,
    sendBackup,
    sendScheduledReportEmail,
    sendHRMonthlyReportEmail,
    sendHRReportOnDemand
};
