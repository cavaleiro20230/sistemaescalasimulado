require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/authRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const auditRoutes = require('./routes/auditRoutes');
const userRoutes = require('./routes/userRoutes');
const permissionsRoutes = require('./routes/permissionsRoutes');
const statusRoutes = require('./routes/statusRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const proofPdfRoutes = require('./routes/proofPdfRoutes');
const backupRoutes = require('./routes/backupRoutes');
const holidayRoutes = require('./routes/holidayRoutes');
const vacationRoutes = require('./routes/vacationRoutes');
const backupScheduler = require('./services/backupScheduler');
const hrIncompleteAlertScheduler = require('./services/hrIncompleteAlertScheduler');
const { runMigration: runEmailMigration } = require('./migrations/add_email_report_settings_to_app_settings');
const { runMigration: runHRMigration } = require('./migrations/add_hr_monthly_report_settings');
const { runMigration: runHRPeriodMigration } = require('./migrations/add_hr_report_period_settings');
const { runMigration: runApprovalCCMigration } = require('./migrations/add_cc_emails_to_approval_requests');
const { runMigration: runTimezoneMigration } = require('./migrations/add_timezone_to_app_settings');
const { runMigration: runHRPeriodTypeMigration } = require('./migrations/add_hr_report_period_type');
const { runMigration: runHRSpecificDatesMigration } = require('./migrations/add_hr_report_specific_dates');
const { runMigration: runManagedDepartmentsMigration } = require('./migrations/add_managed_departments');
const { runMigration: runLoginImagesMigration } = require('./migrations/add_login_images_to_app_settings');
const { runMigration: runLoginImagesLongtextMigration } = require('./migrations/modify_login_images_to_longtext');
const { runMigration: runLoginLogoSizeMigration } = require('./migrations/add_login_logo_size_to_app_settings');
// const { runMigration: runNewScheduleStatusesMigration } = require('./migrations/add_new_schedule_statuses');
const { runMigration: runPayrollReportPermissionMigration } = require('./migrations/add_payroll_report_permission');
const { runMigration: runAbbreviationMigration } = require('./migrations/add_abbreviation_to_schedule_statuses');
const { runMigration: runDescriptionMigration } = require('./migrations/add_description_to_schedule_statuses');
const { runMigration: runSystemNameMigration } = require('./migrations/add_system_name_to_app_settings');
const { runMigration: runPublicSummaryCountsMigration } = require('./migrations/add_public_summary_counts_setting');
const { runMigration: runHolidaysMigration } = require('./migrations/add_holidays_table');
const { runMigration: runFeriadoStatusMigration } = require('./migrations/add_feriado_status');
const { runMigration: runRemoveLegacyStatusesMigration } = require('./migrations/remove_legacy_status_abbreviations');
const { runMigration: runDisableDefaultSystemRecoveryMigration } = require('./migrations/disable_default_system_recovery_notifications');
const { runMigration: runVacationsMigration } = require('./migrations/add_vacations_table');
const { runMigration: runRemoveCondominiumPermissionsMigration } = require('./migrations/remove_condominium_permissions');
const { runMigration: runPhase1BiAnalyticsMigration } = require('./migrations/add_phase1_bi_analytics_fields');
const { runMigration: runPhase2GovernanceMigration } = require('./migrations/add_phase2_governance_fields');
const { runMigration: runHrIncompleteAlertSettingsMigration } = require('./migrations/add_hr_incomplete_alert_settings');
const { runMigration: runManagerEmailMigration } = require('./migrations/add_manager_email_to_departments');
const { runMigration: runManagerDeadlineSettingsMigration } = require('./migrations/add_manager_schedule_deadline_settings');
const { runMigration: runEmailQueueSettingsMigration } = require('./migrations/add_email_queue_settings');
const { runMigration: runEnsureSystemRecoveryDefaultsDisabledMigration } = require('./migrations/ensure_system_recovery_defaults_disabled');

const app = express();

app.use(cors());
app.use(express.json({ limit: '50mb' })); // Increase limit for base64 PDF uploads
app.use(express.urlencoded({ limit: '50mb', extended: true }));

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
app.use('/api/holidays', holidayRoutes);
app.use('/api/vacations', vacationRoutes);


// Simple health check route
app.get('/', (req, res) => {
  res.send('Scheduler API is running!');
});

// Basic error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).send({ message: 'Something went wrong!', error: err.message });
});


const PORT = 3001;
app.listen(PORT, async () => {
  console.log(`Servidor Backend rodando na porta ${PORT}`);
  
  try {
    console.log('Verificando conexão com o banco de dados...');
    await require('./config/db').query('SELECT 1');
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
    await runAbbreviationMigration();
    await runDescriptionMigration();
    await runSystemNameMigration();
    await runPublicSummaryCountsMigration();
    await runHolidaysMigration();
    await runFeriadoStatusMigration();
    await runRemoveLegacyStatusesMigration();
    await runDisableDefaultSystemRecoveryMigration();
    await runVacationsMigration();
    await runRemoveCondominiumPermissionsMigration();
    await runPhase1BiAnalyticsMigration();
    await runPhase2GovernanceMigration();
    await runHrIncompleteAlertSettingsMigration();
    await runManagerEmailMigration();
    await runManagerDeadlineSettingsMigration();
    await runEmailQueueSettingsMigration();
    await runEnsureSystemRecoveryDefaultsDisabledMigration();
  } catch (error) {
    console.error('AVISO: Não foi possível conectar ao banco de dados MySQL.');
    console.error('O backend continuará rodando, mas as funcionalidades de banco estarão indisponíveis até que a conexão seja configurada.');
    console.error('Erro:', error.message);
  }

  // Initialize the schedulers
  backupScheduler.init();
  hrIncompleteAlertScheduler.init();
});
