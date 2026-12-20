-- MariaDB/MySQL Schema atualizado
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `collaborator_vacations`;
DROP TABLE IF EXISTS `holidays`;
DROP TABLE IF EXISTS `email_queue`;
DROP TABLE IF EXISTS `system_heartbeat`;
DROP TABLE IF EXISTS `audit_logs`;
DROP TABLE IF EXISTS `approval_requests`;
DROP TABLE IF EXISTS `proof_pdfs`;
DROP TABLE IF EXISTS `schedule_version_data`;
DROP TABLE IF EXISTS `schedule_versions`;
DROP TABLE IF EXISTS `schedules`;
DROP TABLE IF EXISTS `schedule_statuses`;
DROP TABLE IF EXISTS `collaborators`;
DROP TABLE IF EXISTS `departments`;
DROP TABLE IF EXISTS `app_settings`;
DROP TABLE IF EXISTS `user_permissions`;
DROP TABLE IF EXISTS `permissions`;
DROP TABLE IF EXISTS `users`;

CREATE TABLE `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` varchar(150) NOT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `department` varchar(150) NOT NULL,
  `managed_departments` text,
  `is_blocked` tinyint(1) DEFAULT 0,
  `must_change_password` tinyint(1) DEFAULT 0,
  `saved_cc_emails` text,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `permissions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `description` text,
  `category` varchar(100) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `user_permissions` (
  `user_id` INT NOT NULL,
  `permission_id` INT NOT NULL,
  PRIMARY KEY (`user_id`,`permission_id`),
  CONSTRAINT `user_permissions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `user_permissions_ibfk_2` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `app_settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `hrEmail` varchar(255) DEFAULT 'rh@fundacaofemar.org.br',
  `hr_monthly_report_enabled` tinyint(1) DEFAULT 0,
  `hr_monthly_report_time` time DEFAULT NULL,
  `hr_monthly_report_day` int(2) DEFAULT NULL,
  `hr_report_period_start_day` int(2) DEFAULT 21,
  `hr_report_period_end_day` int(2) DEFAULT 20,
  `hr_report_period_type` enum('same_month', 'custom_days', 'specific_dates') DEFAULT 'custom_days',
  `hr_report_period_start_date` date DEFAULT NULL,
  `hr_report_period_end_date` date DEFAULT NULL,
  `email_report_enabled` tinyint(1) DEFAULT 0,
  `email_report_time` time DEFAULT '08:00:00',
  `timezone` varchar(50) DEFAULT 'America/Sao_Paulo',
  `smtpHost` varchar(255) DEFAULT '',
  `smtpPort` INT DEFAULT 587,
  `smtpEncryption` enum('none','ssl','starttls') DEFAULT 'none',
  `smtpUser` varchar(255) DEFAULT '',
  `smtpPass` varchar(255) DEFAULT '',
  `smtpAuthType` varchar(50) DEFAULT 'password',
  `smtpOAuthProvider` varchar(50) DEFAULT 'google',
  `smtpOAuthClientId` text DEFAULT NULL,
  `smtpOAuthClientSecret` text DEFAULT NULL,
  `smtpOAuthRefreshToken` text DEFAULT NULL,
  `smtpOAuthAccessToken` text DEFAULT NULL,
  `smtpOAuthTenantId` varchar(255) DEFAULT NULL,
  `ldapHost` varchar(255) DEFAULT '',
  `ldapPort` INT DEFAULT 389,
  `ldapUseSsl` tinyint(1) DEFAULT 0,
  `ldapBindDn` varchar(255) DEFAULT '',
  `ldapBindPass` varchar(255) DEFAULT '',
  `ldapBaseDn` varchar(255) DEFAULT '',
  `ldapSearchFilter` varchar(255) DEFAULT '(objectClass=user)',
  `ldapAttrUsername` varchar(255) DEFAULT 'sAMAccountName',
  `ldapAttrFullName` varchar(255) DEFAULT 'displayName',
  `ldapAttrEmail` varchar(255) DEFAULT 'mail',
  `syncEnabled` tinyint(1) DEFAULT 0,
  `syncFrequency` enum('daily','weekly') DEFAULT 'weekly',
  `pdfExportMode` enum('complete','individual') DEFAULT 'complete',
  `backup_mode` enum('manual','automatic') NOT NULL DEFAULT 'manual',
  `backup_type` enum('complete','incremental') NOT NULL DEFAULT 'complete',
  `backup_frequency` enum('daily','weekly') DEFAULT NULL,
  `backup_day_of_week` int(1) DEFAULT NULL,
  `backup_time` time DEFAULT NULL,
  `fixedFemarDay` varchar(3) NOT NULL DEFAULT 'qua',
  `activeWeekdays` varchar(50) NOT NULL DEFAULT 'seg,ter,qua,qui,sex',
  `warnOnMondayFridayHome` tinyint(1) NOT NULL DEFAULT 1,
  `warnOnSingleMondayOrFridayHome` tinyint(1) NOT NULL DEFAULT 1,
  `warnOnWorkInHoliday` tinyint(1) NOT NULL DEFAULT 1,
  `auto_fill_holidays` tinyint(1) NOT NULL DEFAULT 1,
  `holiday_default_uf` varchar(2) DEFAULT 'RJ',
  `holiday_default_city` varchar(150) DEFAULT 'Rio de Janeiro',
  `holiday_default_status` varchar(50) DEFAULT 'FERIADO',
  `holiday_api_provider` varchar(30) NOT NULL DEFAULT 'auto',
  `holiday_apibrasil_url` varchar(500) DEFAULT 'https://feriados.apibrasil.pro/feriados',
  `holiday_apibrasil_token` text DEFAULT NULL,
  `holiday_apibrasil_device_token` varchar(255) DEFAULT NULL,
  `holiday_apibrasil_include_local` tinyint(1) NOT NULL DEFAULT 0,
  `login_logo_url` text,
  `login_background_url` text,
  `login_logo_size` INT DEFAULT 192,
  `intranet_url` varchar(500) DEFAULT 'http://intranet.fundacaofemar.org.br',
  `totvs_enabled` tinyint(1) DEFAULT 0,
  `totvs_server_url` varchar(500) DEFAULT 'http://localhost:8051',
  `totvs_user` varchar(150) DEFAULT 'mestre',
  `totvs_pass` varchar(255) DEFAULT '',
  `totvs_cod_coligada` INT DEFAULT 1,
  `totvs_cod_filial` INT DEFAULT 1,
  `totvs_dataserver_func` varchar(100) DEFAULT 'FOPFUNCData',
  `totvs_dataserver_secao` varchar(100) DEFAULT 'PSECAOData',
  `totvs_auto_sync` tinyint(1) DEFAULT 0,
  `totvs_sync_frequency` varchar(20) DEFAULT 'daily',
  `totvs_last_sync` datetime DEFAULT NULL,
  `totvs_alert_emails` text DEFAULT NULL,
  `totvs_send_email_on_error` tinyint(1) DEFAULT 1,
  `totvs_last_email_alert` datetime DEFAULT NULL,
  `system_recovery_email_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `system_recovery_network_email_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `system_recovery_min_downtime_minutes` int(11) DEFAULT 2,
  `system_recovery_notify_admins` tinyint(1) NOT NULL DEFAULT 0,
  `system_recovery_notify_managers` tinyint(1) NOT NULL DEFAULT 0,
  `system_recovery_notify_hr` tinyint(1) NOT NULL DEFAULT 0,
  `system_recovery_additional_emails` text DEFAULT NULL,
  `system_recovery_email_subject` varchar(255) DEFAULT NULL,
  `system_recovery_custom_message` text DEFAULT NULL,
  `system_recovery_last_notified_at` datetime DEFAULT NULL,
  `system_recovery_last_downtime_minutes` int(11) DEFAULT 0,
  `email_queue_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `email_queue_retry_interval_minutes` int(11) NOT NULL DEFAULT 5,
  `email_queue_max_retries` int(11) NOT NULL DEFAULT 72,
  `email_queue_last_smtp_status` varchar(30) DEFAULT 'UNKNOWN',
  `email_queue_last_smtp_check` datetime DEFAULT NULL,
  `email_queue_last_error` text DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `email_queue` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `email_type` VARCHAR(100) NOT NULL DEFAULT 'GENERAL',
  `context_label` VARCHAR(255) DEFAULT NULL,
  `recipient_to` TEXT NOT NULL,
  `recipient_cc` TEXT DEFAULT NULL,
  `reply_to` VARCHAR(255) DEFAULT NULL,
  `subject` VARCHAR(500) NOT NULL,
  `html_body` LONGTEXT NOT NULL,
  `attachments_json` LONGTEXT DEFAULT NULL,
  `status` ENUM('PENDING', 'RETRYING', 'SENT', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  `attempts` INT NOT NULL DEFAULT 0,
  `max_attempts` INT NOT NULL DEFAULT 72,
  `last_error` TEXT DEFAULT NULL,
  `next_retry_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sent_at` DATETIME DEFAULT NULL,
  `triggered_by_user_id` INT DEFAULT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_email_queue_status_retry` (`status`, `next_retry_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `system_heartbeat` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `last_heartbeat` DATETIME NOT NULL,
  `server_status` VARCHAR(50) NOT NULL DEFAULT 'ONLINE',
  `network_status` VARCHAR(50) NOT NULL DEFAULT 'ONLINE',
  `network_outage_started_at` DATETIME DEFAULT NULL,
  `last_network_notification_sent_at` DATETIME DEFAULT NULL,
  `boot_timestamp` DATETIME NOT NULL,
  `shutdown_timestamp` DATETIME DEFAULT NULL,
  `shutdown_reason` VARCHAR(255) DEFAULT NULL,
  `last_notification_sent_at` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `holidays` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `holiday_date` DATE NOT NULL,
  `name` VARCHAR(150) NOT NULL,
  `scope` ENUM('NACIONAL', 'ESTADUAL', 'MUNICIPAL', 'FACULTATIVO') NOT NULL DEFAULT 'NACIONAL',
  `state_uf` VARCHAR(2) DEFAULT NULL,
  `city_name` VARCHAR(150) DEFAULT NULL,
  `is_recurring` TINYINT(1) NOT NULL DEFAULT 0,
  `default_status` VARCHAR(50) NOT NULL DEFAULT 'FERIADO',
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_holiday_date_name` (`holiday_date`, `name`),
  INDEX `idx_holiday_date` (`holiday_date`),
  INDEX `idx_holiday_scope` (`scope`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `departments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `manager_email` varchar(255) DEFAULT '',
  `physical_capacity` INT NULL,
  `deadline_mode` VARCHAR(20) NOT NULL DEFAULT 'inherit',
  `deadline_weekday` VARCHAR(10) DEFAULT NULL,
  `deadline_day` INT DEFAULT NULL,
  `deadline_time` VARCHAR(10) DEFAULT NULL,
  `deadline_week_offset` TINYINT NOT NULL DEFAULT -1,
  `deadline_shift_on_holiday` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `collaborators` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `department` varchar(255) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `collaborator_vacations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `collaborator_id` INT NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `status_name` VARCHAR(50) NOT NULL DEFAULT 'FÉRIAS',
  `notes` VARCHAR(500) DEFAULT NULL,
  `overwrite_existing` TINYINT(1) NOT NULL DEFAULT 1,
  `include_weekends` TINYINT(1) NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by_user_id` INT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_vacations_collab_dates` (`collaborator_id`, `start_date`, `end_date`),
  INDEX `idx_vacations_dates` (`start_date`, `end_date`),
  CONSTRAINT `fk_vacations_collaborator` FOREIGN KEY (`collaborator_id`) REFERENCES `collaborators` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_vacations_creator` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `schedule_statuses` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `abbreviation` varchar(10) DEFAULT '',
  `description` varchar(255) DEFAULT '',
  `backgroundColor` varchar(50) NOT NULL,
  `textColor` varchar(50) NOT NULL,
  `borderColor` varchar(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `schedules` (
  `collaborator_id` INT NOT NULL,
  `week_start_date` date NOT NULL,
  `seg` varchar(50) DEFAULT '--',
  `ter` varchar(50) DEFAULT '--',
  `qua` varchar(50) DEFAULT '--',
  `qui` varchar(50) DEFAULT '--',
  `sex` varchar(50) DEFAULT '--',
  `sab` varchar(50) DEFAULT '--',
  `dom` varchar(50) DEFAULT '--',
  `seg_comment` text,
  `ter_comment` text,
  `qua_comment` text,
  `qui_comment` text,
  `sex_comment` text,
  `sab_comment` text,
  `dom_comment` text,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by_user_id` INT DEFAULT NULL,
  PRIMARY KEY (`collaborator_id`, `week_start_date`),
  CONSTRAINT `schedules_ibfk_1` FOREIGN KEY (`collaborator_id`) REFERENCES `collaborators` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `schedule_versions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `published_by_user_id` INT NULL,
  `published_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `submitted_at` datetime DEFAULT NULL,
  `deadline_at` datetime DEFAULT NULL,
  `is_late_submission` tinyint(1) DEFAULT NULL,
  `delay_minutes` INT DEFAULT NULL,
  `revision_number` INT NOT NULL DEFAULT 1,
  `supersedes_version_id` INT DEFAULT NULL,
  `week_start_date` date NOT NULL,
  `week_end_date` date NOT NULL,
  `department` varchar(255) NOT NULL,
  `notes` text,
  PRIMARY KEY (`id`),
  INDEX `idx_sv_dept_week` (`department`, `week_start_date`),
  CONSTRAINT `schedule_versions_ibfk_1` FOREIGN KEY (`published_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `schedule_version_data` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `version_id` INT NOT NULL,
  `collaborator_id` INT DEFAULT NULL,
  `collaborator_name` varchar(255) NOT NULL,
  `collaborator_department` varchar(255) NOT NULL,
  `seg` varchar(50) DEFAULT '--',
  `ter` varchar(50) DEFAULT '--',
  `qua` varchar(50) DEFAULT '--',
  `qui` varchar(50) DEFAULT '--',
  `sex` varchar(50) DEFAULT '--',
  `sab` varchar(50) DEFAULT '--',
  `dom` varchar(50) DEFAULT '--',
  `seg_comment` text,
  `ter_comment` text,
  `qua_comment` text,
  `qui_comment` text,
  `sex_comment` text,
  `sab_comment` text,
  `dom_comment` text,
  PRIMARY KEY (`id`),
  INDEX `idx_svd_collaborator_id` (`collaborator_id`),
  CONSTRAINT `schedule_version_data_ibfk_1` FOREIGN KEY (`version_id`) REFERENCES `schedule_versions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `proof_pdfs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `file_name` varchar(255) NOT NULL,
  `data_url` LONGTEXT NOT NULL,
  `generated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `user_id` INT DEFAULT NULL,
  `department` varchar(255) NOT NULL,
  `week_start_date` date NOT NULL,
  `week_end_date` date NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `proof_pdfs_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `approval_requests` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `token` varchar(64) NOT NULL,
  `coordinator_id` INT NOT NULL,
  `manager_email` varchar(255) NOT NULL,
  `department` varchar(255) NOT NULL,
  `week_start_date` date NOT NULL,
  `week_end_date` date NOT NULL,
  `schedule_snapshot` LONGTEXT NOT NULL,
  `notes` text,
  `cc_emails` text,
  `status` enum('pending','approved','rejected') DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `token` (`token`),
  CONSTRAINT `approval_requests_ibfk_1` FOREIGN KEY (`coordinator_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `audit_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT DEFAULT NULL,
  `action_type` varchar(255) NOT NULL,
  `details` text,
  `entity_type` varchar(50) DEFAULT NULL,
  `entity_id` INT DEFAULT NULL,
  `department` varchar(150) DEFAULT NULL,
  `week_start_date` date DEFAULT NULL,
  `timestamp` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_entity_week` (`action_type`, `week_start_date`, `department`),
  CONSTRAINT `audit_logs_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `schedule_post_publish_changes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `week_start_date` DATE NOT NULL,
  `department` VARCHAR(150) NOT NULL,
  `collaborator_id` INT NULL,
  `collaborator_name` VARCHAR(255) NOT NULL,
  `day_key` VARCHAR(10) NOT NULL,
  `field_changed` VARCHAR(50) NOT NULL,
  `old_value` VARCHAR(255) NULL,
  `new_value` VARCHAR(255) NULL,
  `change_reason` VARCHAR(500) NULL,
  `changed_by_user_id` INT NULL,
  `changed_by_name` VARCHAR(255) NULL,
  `version_id_at_change` INT NULL,
  `changed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_sppc_week_dept` (`week_start_date`, `department`),
  INDEX `idx_sppc_changed_at` (`changed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `users` (`id`, `username`, `name`, `email`, `password`, `department`, `must_change_password`) VALUES
(1, 'super.admin', 'Super Admin', 'superadmin@fundacaofemar.org.br', '$2a$10$f/U3.q0.uDwV2n2.C/fePeR.jYPIx5iS2h.93IYq1oBEiJcq3d11W', 'SYSTEM', 0),
(2, 'admin.user', 'Administrador', 'admin@fundacaofemar.org.br', '$2a$10$f/U3.q0.uDwV2n2.C/fePeR.jYPIx5iS2h.93IYq1oBEiJcq3d11W', 'ADMINISTRATIVO', 0);

INSERT INTO `permissions` (`id`, `name`, `description`, `category`) VALUES
(1, 'schedule:read:own', 'Ver escala do próprio setor', 'Escala'),
(2, 'schedule:read:all', 'Ver escala de todos os setores', 'Escala'),
(3, 'schedule:edit:own', 'Editar escala do próprio setor', 'Escala'),
(4, 'schedule:edit:all', 'Editar escala de todos os setores', 'Escala'),
(5, 'schedule:publish', 'Publicar escala oficial', 'Escala'),
(6, 'users:manage', 'Gerenciar usuários e permissões', 'Usuários'),
(7, 'settings:read', 'Acessar tela de configurações', 'Configurações'),
(8, 'settings:manage:hr', 'Gerenciar e-mail do RH', 'Configurações'),
(9, 'settings:manage:smtp', 'Configurar SMTP (E-mail)', 'Configurações'),
(10, 'settings:manage:ldap', 'Configurar AD/LDAP', 'Configurações'),
(11, 'settings:sync:ldap', 'Sincronizar usuários com AD', 'Configurações'),
(12, 'settings:manage:statuses', 'Gerenciar status e cores', 'Configurações'),
(13, 'settings:manage:departments', 'Gerenciar setores', 'Configurações'),
(14, 'audit:read:system', 'Ver histórico de auditoria', 'Sistema'),
(15, 'system:backup', 'Gerenciar backups', 'Sistema'),
(16, 'system:restore', 'Restaurar sistema', 'Sistema'),
(17, 'schedule:generate:ai', 'Usar Agente de IA', 'Escala'),
(18, 'reports:read', 'Ver relatórios gerenciais', 'Relatórios'),
(19, 'schedule:request-approval', 'Solicitar aprovação por e-mail', 'Escala'),
(20, 'schedule:read:all-viewonly', 'Ver todos os setores (Somente Leitura)', 'Escala'),
(21, 'system_backup_email', 'Enviar backup de relatório por e-mail', 'Sistema'),
(22, 'reports:read:payroll_only', 'Acessar relatórios para envio à Folha de Pagamento', 'Relatórios'),
(23, 'totvs:manage', 'Acessar e Gerenciar Integração ERP TOTVS RM (Configurações e Alertas)', 'TOTVS RM'),
(24, 'totvs:sync', 'Executar Sincronização de Colaboradores e Exportação para TOTVS RM', 'TOTVS RM');

INSERT INTO `user_permissions` (`user_id`, `permission_id`) VALUES 
(1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6), (1, 7), (1, 8), (1, 9), (1, 10), 
(1, 11), (1, 12), (1, 13), (1, 14), (1, 15), (1, 16), (1, 17), (1, 18), (1, 19), (1, 20), (1, 21), (1, 22), (1, 23), (1, 24);

INSERT INTO `user_permissions` (`user_id`, `permission_id`) VALUES 
(2, 1), (2, 2), (2, 3), (2, 4), (2, 5), (2, 6), (2, 7), (2, 8), 
(2, 12), (2, 13), (2, 14), (2, 15), (2, 16), (2, 17), (2, 18), (2, 19), (2, 20), (2, 21), (2, 22), (2, 23), (2, 24);

INSERT INTO `app_settings` (`id`) VALUES (1);

INSERT INTO `departments` (`name`) VALUES ('TI'), ('RH'), ('FINANCEIRO'), ('ADMINISTRATIVO'), ('SYSTEM'), ('PENDENTE_LDAP');

INSERT INTO `schedule_statuses` (`id`, `name`, `abbreviation`, `description`, `backgroundColor`, `textColor`, `borderColor`) VALUES
(1, '--', '--', 'Não Definido', 'bg-gray-200', 'text-gray-700', 'border-gray-300'),
(2, 'FEMAR', 'FEMAR', 'Presencial FEMAR', 'bg-blue-200', 'text-blue-800', 'border-blue-300'),
(3, 'HOME', 'HOME', 'Home Office', 'bg-green-200', 'text-green-800', 'border-green-300'),
(4, 'SENAC', 'SENAC', 'Presencial SENAC', 'bg-purple-200', 'text-purple-800', 'border-purple-300'),
(5, 'FOLGA', 'FOLGA', 'Folga', 'bg-pink-200', 'text-pink-800', 'border-pink-300'),
(6, 'FERIADO', 'FER', 'Feriado', 'bg-purple-200', 'text-purple-800', 'border-purple-300'),
(7, 'FÉRIAS', 'FERI', 'Férias Programadas', 'bg-amber-200', 'text-amber-900', 'border-amber-300');

SET FOREIGN_KEY_CHECKS = 1;
