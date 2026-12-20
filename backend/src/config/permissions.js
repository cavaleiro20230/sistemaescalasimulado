const PERMISSIONS = {
    // Schedule Permissions
    'schedule:read:own': 'schedule:read:own',
    'schedule:read:all': 'schedule:read:all',
    'schedule:edit:own': 'schedule:edit:own',
    'schedule:edit:all': 'schedule:edit:all',
    'schedule:publish': 'schedule:publish',
    'schedule:request-approval': 'schedule:request-approval',

    // User Management Permissions
    'users:manage': 'users:manage',

    // Settings Permissions
    'settings:read': 'settings:read',
    'settings:manage:hr': 'settings:manage:hr',
    'settings:manage:smtp': 'settings:manage:smtp',
    'settings:manage:ldap': 'settings:manage:ldap',
    'settings:sync:ldap': 'settings:sync:ldap',
    'settings:manage:statuses': 'settings:manage:statuses',
    'settings:manage:departments': 'settings:manage:departments',

    // TOTVS Permissions
    'totvs:manage': 'totvs:manage',
    'totvs:sync': 'totvs:sync',

    // Audit Permissions
    'audit:read:system': 'audit:read:system',
    'system:backup': 'system:backup',
    'system:restore': 'system:restore',
    'reports:read': 'reports:read',
    'reports:read:payroll_only': 'reports:read:payroll_only',
};

module.exports = PERMISSIONS;
