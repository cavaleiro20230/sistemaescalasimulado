import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Import backend routes and services
// Note: We need to use createRequire to import CJS files if they use require internally
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const authRoutes = require('./backend/src/routes/authRoutes');
const scheduleRoutes = require('./backend/src/routes/scheduleRoutes');
const settingsRoutes = require('./backend/src/routes/settingsRoutes');
const auditRoutes = require('./backend/src/routes/auditRoutes');
const userRoutes = require('./backend/src/routes/userRoutes');
const permissionsRoutes = require('./backend/src/routes/permissionsRoutes');
const statusRoutes = require('./backend/src/routes/statusRoutes');
const departmentRoutes = require('./backend/src/routes/departmentRoutes');
const proofPdfRoutes = require('./backend/src/routes/proofPdfRoutes');
const backupRoutes = require('./backend/src/routes/backupRoutes');
const totvsRoutes = require('./backend/src/routes/totvsRoutes');
const holidayRoutes = require('./backend/src/routes/holidayRoutes');
const vacationRoutes = require('./backend/src/routes/vacationRoutes');
const backupScheduler = require('./backend/src/services/backupScheduler');
const totvsPermissionScheduler = require('./backend/src/services/totvsPermissionScheduler');
const managerReminderScheduler = require('./backend/src/services/managerReminderScheduler');
const systemRecoveryService = require('./backend/src/services/systemRecoveryService');
const emailQueueService = require('./backend/src/services/emailQueueService');

const { runMigration: runEmailMigration } = require('./backend/src/migrations/add_email_report_settings_to_app_settings');
const { runMigration: runHRMigration } = require('./backend/src/migrations/add_hr_monthly_report_settings');
const { runMigration: runHRPeriodMigration } = require('./backend/src/migrations/add_hr_report_period_settings');
const { runMigration: runApprovalCCMigration } = require('./backend/src/migrations/add_cc_emails_to_approval_requests');
const { runMigration: runTimezoneMigration } = require('./backend/src/migrations/add_timezone_to_app_settings');
const { runMigration: runHRPeriodTypeMigration } = require('./backend/src/migrations/add_hr_report_period_type');
const { runMigration: runHRSpecificDatesMigration } = require('./backend/src/migrations/add_hr_report_specific_dates');
const { runMigration: runManagedDepartmentsMigration } = require('./backend/src/migrations/add_managed_departments');
const { runMigration: runLoginImagesMigration } = require('./backend/src/migrations/add_login_images_to_app_settings');
const { runMigration: runLoginImagesLongtextMigration } = require('./backend/src/migrations/modify_login_images_to_longtext');
const { runMigration: runLoginLogoSizeMigration } = require('./backend/src/migrations/add_login_logo_size_to_app_settings');
// const { runMigration: runNewScheduleStatusesMigration } = require('./backend/src/migrations/add_new_schedule_statuses');
const { runMigration: runPayrollReportPermissionMigration } = require('./backend/src/migrations/add_payroll_report_permission');
const { runMigration: runManagerEmailDepartmentsMigration } = require('./backend/src/migrations/add_manager_email_to_departments');
const { runMigration: runIntranetUrlMigration } = require('./backend/src/migrations/add_intranet_url_to_app_settings');
const { runMigration: runTotvsMigration } = require('./backend/src/migrations/add_totvs_settings');
const { runMigration: runTotvsPermissionsMigration } = require('./backend/src/migrations/add_totvs_permissions');
const { runMigration: runOAuthAppPassMigration } = require('./backend/src/migrations/add_oauth2_app_password_settings');
const { runMigration: runManagerDeadlineMigration } = require('./backend/src/migrations/add_manager_schedule_deadline_settings');
const { runMigration: runTotvsSyncFiltersMigration } = require('./backend/src/migrations/add_totvs_sync_filters');
const { runMigration: runPublicSummaryCountsMigration } = require('./backend/src/migrations/add_public_summary_counts_setting');
const { runMigration: runSystemRecoveryMigration } = require('./backend/src/migrations/add_system_recovery_settings');
const { runMigration: runNetworkRecoveryMigration } = require('./backend/src/migrations/add_network_recovery_settings');
const { runMigration: runEmailQueueMigration } = require('./backend/src/migrations/add_email_queue_settings');
const { runMigration: runHolidaysMigration } = require('./backend/src/migrations/add_holidays_table');
const { runMigration: runFeriadoStatusMigration } = require('./backend/src/migrations/add_feriado_status');
const { runMigration: runRemoveLegacyStatusesMigration } = require('./backend/src/migrations/remove_legacy_status_abbreviations');
const { runMigration: runDisableDefaultSystemRecoveryMigration } = require('./backend/src/migrations/disable_default_system_recovery_notifications');
const { runMigration: runVacationsMigration } = require('./backend/src/migrations/add_vacations_table');
const { runMigration: runRemoveCondominiumPermissionsMigration } = require('./backend/src/migrations/remove_condominium_permissions');
const { runMigration: runPhase1BiAnalyticsMigration } = require('./backend/src/migrations/add_phase1_bi_analytics_fields');
const { runMigration: runPhase2GovernanceMigration } = require('./backend/src/migrations/add_phase2_governance_fields');
const { runMigration: runEnsureSystemRecoveryDefaultsDisabledMigration } = require('./backend/src/migrations/ensure_system_recovery_defaults_disabled');

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Trust proxy for Nginx
  app.set('trust proxy', 1);

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Request logging for debugging
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
  });

  const isSimulationMode = process.env.SIMULATION_MODE === 'true' || !process.env.DB_HOST;

  if (isSimulationMode) {
    const { createSimulationRouter } = require('./backend/src/simulation/simulationRouter');
    app.use('/api', createSimulationRouter());
    console.log('[SIMULAÇÃO] Modo simulação ATIVO — banco de dados em memória carregado.');
  } else {
    // API routes (MySQL real)
    app.use('/api/auth', authRoutes);
    app.use('/api', scheduleRoutes);
    app.use('/api/settings', settingsRoutes);
    app.use('/api/audit-logs', auditRoutes);
    app.use('/api/users', userRoutes);
    app.use('/api/permissions', permissionsRoutes);
    app.use('/api/statuses', statusRoutes);
    app.use('/api/departments', departmentRoutes);
    app.use('/api/proof-pdfs', proofPdfRoutes);
    app.use('/api/backup', backupRoutes);
    app.use('/api/totvs', totvsRoutes);
    app.use('/api/holidays', holidayRoutes);
    app.use('/api/vacations', vacationRoutes);

    // Health check
    app.get('/api/health', (req, res) => {
      res.json({ status: 'ok' });
    });
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    const indexPath = path.join(distPath, 'index.html');
    
    if (!require('fs').existsSync(indexPath)) {
      console.error(`[ERRO] Pasta 'dist' ou arquivo 'index.html' não encontrado em: ${indexPath}`);
      console.error('Certifique-se de rodar "npm run build" antes de iniciar em modo produção.');
    } else {
      console.log(`[Produção] Servindo arquivos estáticos de: ${distPath}`);
    }

    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (require('fs').existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Erro: Frontend não construído. Execute "npm run build".');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', async () => {
    console.log(`Server running on http://localhost:${PORT}`);
    if (isSimulationMode) {
      console.log('[SIMULAÇÃO] Pronto! Contas demo: super.admin, admin.user, gestor.ti, gestor.rh, consulta.dir (qualquer senha).');
      return;
    }
    
    try {
      console.log('Verificando conexão com o banco de dados...');
      const db = require('./backend/src/config/db');
      await db.query('SELECT 1');
      console.log('Conexão estabelecida. Iniciando migrações...');
      
      await runEmailMigration();
      await runHRMigration();
      await runHRPeriodMigration();
      await runApprovalCCMigration();
      await runTimezoneMigration();
      await runHRPeriodTypeMigration();
      await runHRSpecificDatesMigration();
      await runManagedDepartmentsMigration();
      await runLoginImagesMigration();
      await runLoginImagesLongtextMigration();
      await runLoginLogoSizeMigration();
      // await runNewScheduleStatusesMigration();
      await runPayrollReportPermissionMigration();
      await runManagerEmailDepartmentsMigration();
      await runIntranetUrlMigration();
      await runTotvsMigration();
      await runTotvsPermissionsMigration();
      await runOAuthAppPassMigration();
      await runManagerDeadlineMigration();
      await runTotvsSyncFiltersMigration();
      await runPublicSummaryCountsMigration();
      await runSystemRecoveryMigration();
      await runNetworkRecoveryMigration();
      await runEmailQueueMigration();
      await runHolidaysMigration();
      await runFeriadoStatusMigration();
      await runRemoveLegacyStatusesMigration();
      await runDisableDefaultSystemRecoveryMigration();
      await runVacationsMigration();
      await runRemoveCondominiumPermissionsMigration();
      await runPhase1BiAnalyticsMigration();
      await runPhase2GovernanceMigration();
      await runEnsureSystemRecoveryDefaultsDisabledMigration();
      
      // Initialize the backup scheduler, TOTVS permission scheduler, Manager reminder scheduler, System Recovery monitor, and Email Contingency Queue
      backupScheduler.init();
      totvsPermissionScheduler.init();
      managerReminderScheduler.init();
      systemRecoveryService.init();
      emailQueueService.init();
      console.log('Migrações concluídas, Schedulers, Monitor de Disponibilidade e Fila de E-mails iniciados.');
    } catch (error) {
      console.error('AVISO: Erro na inicialização do banco de dados ou migrações.');
      console.error('Erro:', error.message);
    }
  });
}

startServer();
