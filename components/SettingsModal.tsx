import React, { useState, useEffect, useMemo } from 'react';
import Modal from './Modal';
import { AppSettings, User, ScheduleStatusOption, Department, ServerBackupFile } from '../types';
import { UserIcon, ShieldCheckIcon, MailIcon, ServerIcon, UsersIcon, SwatchIcon, BuildingOfficeIcon, ClipboardCopyIcon, SpinnerIcon, CalendarIcon, InformationCircleIcon } from './Icons';

// Import tab components
import SecurityTab from './settings/SecurityTab';
import UsersTab from './settings/UsersTab';
import DepartmentsTab from './settings/DepartmentsTab';
import StatusesTab from './settings/StatusesTab';
import ScheduleTab from './settings/ScheduleTab';
import HolidaysTab from './settings/HolidaysTab';
import EmailTab from './settings/EmailTab';
import LdapTab from './settings/LdapTab';
import BackupTab from './settings/BackupTab';
import TotvsTab from './settings/TotvsTab';
import TotvsPermissionsTab from './settings/TotvsPermissionsTab';
import PermissionsManualTab from './settings/PermissionsManualTab';

// Props for the main modal remain largely the same, as it acts as a controller
interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSettings: AppSettings;
  onSave: (settings: AppSettings) => void;
  currentUser: User;
  users: User[];
  onEditUser: (user: User | 'new') => void;
  onDeleteUser: (userId: number) => void;
  onChangePassword: (passwords: object) => Promise<boolean>;
  canManageStatuses: boolean;
  scheduleStatusOptions: ScheduleStatusOption[];
  onSaveStatus: (status: Omit<ScheduleStatusOption, 'id'> & { id?: number }) => void;
  onDeleteStatus: (statusId: number) => void;
  canManageDepartments: boolean;
  departments: Department[];
  onSaveDepartment: (department: Omit<Department, 'id'> & { id?: number }) => void;
  onDeleteDepartment: (departmentId: number) => void;
  canManageBackups: boolean;
  isBackingUp: boolean;
  onCreateBackup: () => void;
  onRunServerBackup?: () => void;
  canRestoreBackups: boolean;
  isRestoring: boolean;
  onRestoreBackup: (file: File) => void;
  serverBackups: ServerBackupFile[];
  onFetchServerBackups: () => void;
  onDownloadServerBackup: (filename: string) => void;
  onDeleteServerBackup: (filename: string) => void;
  onRestoreServerBackup: (filename: string) => void;
  isLoading: string | null;
  canSyncLdap: boolean;
  onSyncLdap: () => void;
  apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
  showNotification: (message: string, type?: 'success' | 'error') => void;
  onHolidaysChanged?: () => void;
  onDefaultHolidayStatusChange?: (status: string) => void;
}

type Tab = 'security' | 'users' | 'departments' | 'statuses' | 'schedule' | 'holidays' | 'email' | 'ldap' | 'totvs' | 'totvs_permissions' | 'backup' | 'permissions';
export type UserTab = 'manage' | 'pending';

const SettingsModal: React.FC<SettingsModalProps> = (props) => {
    const { isOpen, onClose, initialSettings, onSave, currentUser, users, isLoading } = props;
    
    const [settings, setSettings] = useState(initialSettings);
    const [activeTab, setActiveTab] = useState<Tab>('security');
    const [activeUserTab, setActiveUserTab] = useState<UserTab>('manage');

    // Permission Flags
    const canManageUsers = currentUser.permissions.includes('users:manage');
    const canManageSmtp = currentUser.permissions.includes('settings:manage:smtp');
    const canManageLdap = currentUser.permissions.includes('settings:manage:ldap');
    const canManageHrEmail = currentUser.permissions.includes('settings:manage:hr');
    const isStrictSuperAdmin = Boolean(currentUser.is_super_admin || currentUser.username === 'super.admin');
    const canManageTotvs = currentUser.isSuperAdmin; // Apenas SuperAdmin gerencia as credenciais da API e Alertas do TOTVS
    const canSyncTotvs = currentUser.isSuperAdmin || currentUser.permissions.includes('totvs:manage') || currentUser.permissions.includes('totvs:sync');
    
    useEffect(() => {
        if (isOpen) {
            setSettings(initialSettings);
            if (canSyncTotvs && !currentUser.permissions.includes('settings:read') && !currentUser.isSuperAdmin) {
                setActiveTab('totvs');
            } else {
                setActiveTab('security');
            }
            setActiveUserTab('manage');
        }
    }, [isOpen, initialSettings]);

    const handleSave = () => {
        onSave(settings);
    };
    
    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        const targetValue = type === 'checkbox' ? (e.target as HTMLInputElement).checked : (type === 'number' || type === 'range') ? parseInt(value, 10) || 0 : value;
        
        setSettings(s => {
            const newSettings = {...s, [name]: targetValue };
            if (name === 'backup_frequency' && value !== 'weekly') {
                newSettings.backup_day_of_week = null;
            }
            if (name === 'backup_mode' && value === 'manual') {
                 newSettings.backup_frequency = null;
                 newSettings.backup_day_of_week = null;
                 newSettings.backup_time = null;
            }
            return newSettings;
        });
    };
    
    const pendingUsersCount = useMemo(() => users.filter(u => u.department === 'PENDENTE_LDAP').length, [users]);
    
    const handleSyncAndSwitch = async () => {
        await props.onSyncLdap();
        setActiveTab('users');
        setActiveUserTab('pending');
    };

    const TabButton: React.FC<{ tabId: Tab, icon: React.ReactNode, text: string, badgeCount?: number }> = ({ tabId, icon, text, badgeCount }) => (
        <button
            onClick={() => setActiveTab(tabId)}
            className={`flex items-center justify-between gap-3 w-full text-left text-sm font-medium py-2.5 px-3 rounded-md transition-colors ${
                activeTab === tabId ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            }`}
        >
            <div className="flex items-center gap-3">
                {icon}
                <span>{text}</span>
            </div>
            {badgeCount > 0 && (
                <span className="bg-blue-600 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">{badgeCount}</span>
            )}
        </button>
    );

    const availableTabs = [
        { id: 'security', icon: <ShieldCheckIcon className="w-5 h-5" />, text: 'Segurança', visible: true },
        { id: 'users', icon: <UsersIcon className="w-5 h-5" />, text: 'Usuários', visible: canManageUsers, badgeCount: pendingUsersCount },
        { id: 'departments', icon: <BuildingOfficeIcon className="w-5 h-5" />, text: 'Setores', visible: props.canManageDepartments },
        { id: 'statuses', icon: <SwatchIcon className="w-5 h-5" />, text: 'Status', visible: props.canManageStatuses },
        { id: 'holidays', icon: <CalendarIcon className="w-5 h-5" />, text: 'Feriados', visible: props.canManageStatuses || canManageSmtp || currentUser.isSuperAdmin },
        { id: 'schedule', icon: <ClipboardCopyIcon className="w-5 h-5" />, text: 'Escala e Regras', visible: canManageSmtp },
        { id: 'email', icon: <MailIcon className="w-5 h-5" />, text: 'E-mail e PDF', visible: canManageSmtp || canManageHrEmail || isStrictSuperAdmin },
        { id: 'ldap', icon: <UserIcon className="w-5 h-5" />, text: 'AD/LDAP', visible: canManageLdap },
        { id: 'totvs', icon: <BuildingOfficeIcon className="w-5 h-5" />, text: 'TOTVS RM', visible: canSyncTotvs },
        { id: 'totvs_permissions', icon: <ShieldCheckIcon className="w-5 h-5" />, text: 'Permissões TOTVS RM', visible: canManageUsers || canManageTotvs || currentUser.isSuperAdmin },
        { id: 'backup', icon: <ServerIcon className="w-5 h-5" />, text: 'Backup', visible: props.canManageBackups || props.canRestoreBackups },
        { id: 'permissions', icon: <InformationCircleIcon className="w-5 h-5" />, text: 'Manual de Permissões', visible: currentUser.isSuperAdmin },
    ].filter(tab => tab.visible);

    const isSaving = isLoading === 'save-settings';

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Configurações do Sistema" size="xl">
            <div className="flex flex-col md:flex-row min-h-[70vh]">
                <aside className="w-full md:w-1/4 lg:w-1/5 border-b md:border-b-0 md:border-r p-4 bg-gray-50/50 space-y-1">
                    {availableTabs.map(tab => (
                        <TabButton key={tab.id} tabId={tab.id as Tab} icon={tab.icon} text={tab.text} badgeCount={tab.badgeCount} />
                    ))}
                </aside>

                <main className="w-full md:w-3/4 lg:w-4/5 p-6 overflow-y-auto">
                    {activeTab === 'security' && <SecurityTab onChangePassword={props.onChangePassword} isLoading={props.isLoading} isSuperAdmin={currentUser.isSuperAdmin} settings={settings} handleInputChange={handleInputChange} />}
                    
                    {activeTab === 'users' && canManageUsers && <UsersTab users={users} onEditUser={props.onEditUser} onDeleteUser={props.onDeleteUser} activeUserTab={activeUserTab} setActiveUserTab={setActiveUserTab} />}
                    
                    {activeTab === 'departments' && props.canManageDepartments && <DepartmentsTab departments={props.departments} onSaveDepartment={props.onSaveDepartment} onDeleteDepartment={props.onDeleteDepartment} />}
                    
                    {activeTab === 'statuses' && props.canManageStatuses && <StatusesTab scheduleStatusOptions={props.scheduleStatusOptions} onSaveStatus={props.onSaveStatus} onDeleteStatus={props.onDeleteStatus} />}

                    {activeTab === 'holidays' && (props.canManageStatuses || canManageSmtp || currentUser.isSuperAdmin) && (
                        <HolidaysTab
                            settings={settings}
                            handleInputChange={handleInputChange}
                            scheduleStatusOptions={props.scheduleStatusOptions}
                            apiFetch={props.apiFetch}
                            showNotification={props.showNotification}
                            onHolidaysChanged={props.onHolidaysChanged}
                            onDefaultStatusSaved={props.onDefaultHolidayStatusChange}
                        />
                    )}
                    
                    {activeTab === 'schedule' && canManageSmtp && (
                        <ScheduleTab 
                            settings={settings} 
                            handleInputChange={handleInputChange} 
                            apiFetch={props.apiFetch}
                            showNotification={props.showNotification}
                            currentUser={currentUser}
                        />
                    )}
                    
                    {activeTab === 'email' && (canManageSmtp || canManageHrEmail || isStrictSuperAdmin) && <EmailTab settings={settings} handleInputChange={handleInputChange} canManageHrEmail={canManageHrEmail} canManageSmtp={canManageSmtp} currentUser={currentUser} apiFetch={props.apiFetch} showNotification={props.showNotification} />}
                    
                    {activeTab === 'ldap' && canManageLdap && <LdapTab settings={settings} handleInputChange={handleInputChange} canManageLdap={canManageLdap} canSyncLdap={props.canSyncLdap} isLoading={props.isLoading} onSyncAndSwitch={handleSyncAndSwitch} apiFetch={props.apiFetch} showNotification={props.showNotification} />}

                    {activeTab === 'totvs' && canSyncTotvs && (
                        <TotvsTab 
                            settings={settings} 
                            handleInputChange={handleInputChange} 
                            currentUser={currentUser} 
                            apiFetch={props.apiFetch} 
                            showNotification={props.showNotification} 
                            onSaveSettings={handleSave}
                        />
                    )}
                    
                    {activeTab === 'totvs_permissions' && (canManageUsers || canManageTotvs || currentUser.isSuperAdmin) && (
                        <TotvsPermissionsTab 
                            apiFetch={props.apiFetch} 
                            showNotification={props.showNotification} 
                            currentUser={currentUser}
                            settings={settings}
                            handleInputChange={handleInputChange}
                        />
                    )}
                    
                    {activeTab === 'backup' && (props.canManageBackups || props.canRestoreBackups) && 
                        <BackupTab 
                            settings={settings}
                            handleInputChange={handleInputChange}
                            canManageBackups={props.canManageBackups}
                            isBackingUp={props.isBackingUp}
                            onCreateBackup={props.onCreateBackup}
                            onRunServerBackup={props.onRunServerBackup}
                            canRestoreBackups={props.canRestoreBackups}
                            isRestoring={props.isRestoring}
                            onRestoreBackup={props.onRestoreBackup}
                            serverBackups={props.serverBackups}
                            onFetchServerBackups={props.onFetchServerBackups}
                            onDownloadServerBackup={props.onDownloadServerBackup}
                            onDeleteServerBackup={props.onDeleteServerBackup}
                            onRestoreServerBackup={props.onRestoreServerBackup}
                            isLoading={props.isLoading}
                            apiFetch={props.apiFetch}
                            showNotification={props.showNotification}
                        />
                    }

                    {activeTab === 'permissions' && currentUser.isSuperAdmin && <PermissionsManualTab />}
                </main>
            </div>
            <footer className="flex items-center justify-end p-4 border-t space-x-2 bg-gray-50">
                <button onClick={onClose} disabled={isSaving} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition disabled:opacity-50">Cancelar</button>
                <button 
                    onClick={handleSave} 
                    disabled={isSaving} 
                    className="px-4 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-md transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-wait"
                >
                    {isSaving ? <SpinnerIcon className="w-4 h-4" /> : null}
                    {isSaving ? 'Salvando...' : 'Salvar Configurações'}
                </button>
            </footer>
        </Modal>
    );
};

export default SettingsModal;