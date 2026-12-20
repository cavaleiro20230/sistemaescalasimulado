import React, { useState, useEffect, useMemo } from 'react';
import Modal from './Modal';
import { User, Permission, Department, Collaborator } from '../types';

type UserFormData = Partial<User> & { password?: string; sendWelcomeEmail?: boolean };

interface UserEditModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (userData: UserFormData) => void;
    user: User | 'new' | { copyFrom: User } | null;
    onResetPassword: (userId: number) => void;
    allPermissions: Permission[];
    departments: Department[];
    collaborators: Collaborator[];
    allUsers?: User[];
}

const PERMISSION_TRANSLATIONS: { [key: string]: string } = {
  'audit:read:system': 'Ver Histórico de Auditoria (TI/Sistema)',
  'settings:read': 'Acessar Configurações',
  'settings:manage:hr': 'Gerenciar E-mail do RH',
  'settings:manage:smtp': 'Gerenciar Servidor de E-mail (SMTP)',
  'settings:manage:ldap': 'Gerenciar Sincronização AD/LDAP',
  'settings:sync:ldap': 'Executar Sincronização AD/LDAP',
  'settings:manage:statuses': 'Gerenciar Status da Escala',
  'settings:manage:departments': 'Gerenciar Setores',
  'schedule:read:own': 'Ver Escala (Próprio Setor)',
  'schedule:read:all': 'Ver Escala (Todos os Setores)',
  'schedule:read:all-viewonly': 'Ver Escala (Todos os Setores - Apenas Leitura)',
  'schedule:edit:own': 'Editar Escala (Próprio Setor)',
  'schedule:edit:all': 'Editar Escala (Todos os Setores)',
  'schedule:publish': 'Publicar Escala',
  'schedule:proof:delete': 'Excluir Comprovantes de PDF',
  'schedule:generate:ai': 'Usar Agente de IA para Gerar Escala',
  'schedule:request-approval': 'Solicitar Aprovação de Escala',
  'system:backup': 'Gerenciar Backups do Sistema',
  'system:restore': 'Restaurar Backups do Sistema',
  'users:manage': 'Gerenciar Usuários e Permissões',
  'reports:read': 'Visualizar Relatórios Gerenciais (Todos)',
  'reports:read:payroll_only': 'Visualizar Apenas Resumo Operacional (Folha)',
  'totvs:manage': 'Acessar e Gerenciar Integração ERP TOTVS RM',
  'totvs:sync': 'Executar Sincronizações e Exportações com ERP TOTVS RM',
};

const UserEditModal: React.FC<UserEditModalProps> = ({ isOpen, onClose, onSave, user, onResetPassword, allPermissions, departments, collaborators, allUsers = [] }) => {
    const isNewUser = user === 'new' || (user && typeof user === 'object' && 'copyFrom' in user) ? true : false;
    const [userData, setUserData] = useState<Omit<UserFormData, 'permissions' | 'managed_departments'>>({});
    const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(new Set());
    const [managedDepartments, setManagedDepartments] = useState<Set<string>>(new Set());
    const [isBlocked, setIsBlocked] = useState(false);
    const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);

    const handleCloneFromUser = (userId: string) => {
        if (!userId) return;
        const sourceUser = allUsers.find(u => u.id === parseInt(userId, 10));
        if (sourceUser) {
            setUserData(prev => ({
                ...prev,
                department: sourceUser.department || ''
            }));
            setSelectedPermissions(new Set((sourceUser.permissions || []).filter(p => !p.toLowerCase().startsWith('condominium:'))));
            setManagedDepartments(new Set(sourceUser.managed_departments || []));
        }
    };

    useEffect(() => {
        if (isOpen) {
            if (user && user !== 'new') {
                if ('copyFrom' in user) {
                    const sourceUser = user.copyFrom;
                    setUserData({
                        username: '',
                        name: '',
                        email: '',
                        department: sourceUser.department,
                        password: ''
                    });
                    setSelectedPermissions(new Set((sourceUser.permissions || []).filter(p => !p.toLowerCase().startsWith('condominium:'))));
                    setManagedDepartments(new Set(sourceUser.managed_departments || []));
                    setIsBlocked(!!sourceUser.is_blocked);
                    setSendWelcomeEmail(true);
                } else {
                    const { permissions, managed_departments, is_blocked, ...rest } = user;
                    setUserData(rest);
                    setSelectedPermissions(new Set((permissions || []).filter(p => !p.toLowerCase().startsWith('condominium:'))));
                    setManagedDepartments(new Set(managed_departments || []));
                    setIsBlocked(!!is_blocked);
                    setSendWelcomeEmail(false);
                }
            } else {
                setUserData({
                    username: '',
                    name: '',
                    email: '',
                    department: '',
                    password: ''
                });
                setSelectedPermissions(new Set(['schedule:read:own']));
                setManagedDepartments(new Set());
                setIsBlocked(false);
                setSendWelcomeEmail(true);
            }
        }
    }, [user, isOpen]);

    useEffect(() => {
        if (isNewUser) {
            const name = userData.name || '';
            if (!name) return;
            const nameParts = name.toLowerCase().split(' ').filter(part => part.length > 0);
            let username = nameParts.length > 1 ? `${nameParts[0]}.${nameParts[nameParts.length - 1]}` : (nameParts[0] || '');
            username = username.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9.]/g, '');
            setUserData(prev => ({ ...prev, username }));
        }
    }, [userData.name, isNewUser]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setUserData(prev => ({ ...prev, [name]: value }));
    };

    const handleSave = () => {
        onSave({ ...userData, permissions: Array.from(selectedPermissions), managed_departments: Array.from(managedDepartments), is_blocked: isBlocked, sendWelcomeEmail: isNewUser ? sendWelcomeEmail : false });
    };

    const groupedPermissions = useMemo(() => {
        return allPermissions
            .filter(permission => !permission.name.toLowerCase().startsWith('condominium:'))
            .reduce((acc: Record<string, Permission[]>, permission) => {
                const category = permission.category;
                if (!acc[category]) acc[category] = [];
                acc[category].push(permission);
                return acc;
            }, {} as Record<string, Permission[]>);
    }, [allPermissions]);
    
    const baseInputClasses = "mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-blue-50 text-gray-900 disabled:bg-gray-200";

    const isManager = selectedPermissions.has('schedule:edit:own') && !selectedPermissions.has('schedule:edit:all');

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={isNewUser ? (user && typeof user === 'object' && 'copyFrom' in user ? 'Clonar Usuário' : 'Adicionar Novo Usuário') : 'Editar Usuário'}>
            <div className="p-6 space-y-6 overflow-y-auto max-h-[70vh]">
                {isNewUser && user && typeof user === 'object' && 'copyFrom' in user && (
                    <div className="bg-green-50 border border-green-200 text-green-800 p-4 rounded-lg flex items-start gap-3 text-sm">
                        <svg className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                        <div>
                            <span className="font-bold block text-green-900 text-base mb-1">Modo Clonagem de Usuário</span>
                            Você está criando um novo usuário clonando as configurações de <span className="font-bold underline">{user.copyFrom.name}</span>. O setor principal, as permissões de acesso e os setores gerenciados adicionais foram pré-carregados. Basta preencher os dados do novo usuário abaixo.
                        </div>
                    </div>
                )}

                {isNewUser && (!user || user === 'new') && (
                    <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg space-y-2">
                        <div className="flex items-center gap-2">
                            <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>
                            <span className="text-sm font-bold text-blue-900">Clonar Perfil de Usuário Existente (Opcional)</span>
                        </div>
                        <p className="text-xs text-blue-700">Selecione um usuário para clonar automaticamente seu setor principal, permissões de acesso e setores gerenciados.</p>
                        <select
                            onChange={(e) => handleCloneFromUser(e.target.value)}
                            className="mt-1 block w-full px-3 py-2 border border-blue-300 rounded-md shadow-sm bg-white focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm text-gray-900"
                        >
                            <option value="">-- Não clonar (Criar do zero) --</option>
                            {allUsers.filter(u => u.department !== 'PENDENTE_LDAP').map((u) => (
                                <option key={u.id} value={u.id}>{u.name} ({u.username}) - Setor: {u.department}</option>
                            ))}
                        </select>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div>
                        <label className="block text-sm font-medium text-gray-700">Nome Completo</label>
                        <input type="text" name="name" value={userData.name || ''} onChange={handleChange} className={baseInputClasses} list="collaborator-names" />
                        <datalist id="collaborator-names">{collaborators.map(c => <option key={c.id} value={c.name} />)}</datalist>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Usuário (Login)</label>
                        <input type="text" name="username" value={userData.username || ''} onChange={handleChange} className={baseInputClasses} disabled={!isNewUser} />
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">E-mail</label>
                        <input type="email" name="email" value={userData.email || ''} onChange={handleChange} className={baseInputClasses} />
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">Departamento Principal</label>
                        <select name="department" value={userData.department || ''} onChange={handleChange} className={baseInputClasses}>
                          <option value="" disabled>Selecione um setor...</option>
                          {departments.map(dept => <option key={dept.id} value={dept.name}>{dept.name}</option>)}
                        </select>
                    </div>
                </div>

                {!isNewUser && (
                    <div className="bg-red-50 p-4 rounded-lg border border-red-200">
                        <label className="flex items-center space-x-3 cursor-pointer">
                            <input 
                                type="checkbox" 
                                checked={isBlocked} 
                                onChange={e => setIsBlocked(e.target.checked)} 
                                className="h-5 w-5 rounded border-gray-300 text-red-600 focus:ring-red-500" 
                            />
                            <div>
                                <span className="block text-sm font-bold text-red-800">Bloquear Acesso do Usuário</span>
                                <span className="block text-xs text-red-700">Se ativado, o usuário não conseguirá mais realizar login ou fazer requisições ao sistema.</span>
                            </div>
                        </label>
                    </div>
                )}

                {isManager && (
                    <div className="bg-blue-50 p-4 rounded-lg border border-blue-200 space-y-2">
                        <label className="block text-sm font-medium text-blue-900">Departamentos Adicionais Gerenciados</label>
                        <p className="text-xs text-blue-700 mb-2">Selecione outros setores que este usuário pode editar (além do setor principal).</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2 bg-white rounded border border-blue-100">
                            {departments.filter(d => d.name !== userData.department).map(dept => (
                                <label key={dept.id} className="flex items-center space-x-2 text-sm cursor-pointer hover:text-blue-600">
                                    <input 
                                        type="checkbox" 
                                        checked={managedDepartments.has(dept.name)} 
                                        onChange={() => {
                                            const next = new Set(managedDepartments);
                                            if (next.has(dept.name)) next.delete(dept.name); else next.add(dept.name);
                                            setManagedDepartments(next);
                                        }} 
                                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" 
                                    />
                                    <span className="truncate" title={dept.name}>{dept.name}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                )}
                {isNewUser && (
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Senha Inicial</label>
                            <input type="password" name="password" value={userData.password || ''} onChange={handleChange} className={baseInputClasses} placeholder="Deixe em branco para senha padrão 'password'" />
                        </div>
                        <label className="flex items-center space-x-3 cursor-pointer p-2 hover:bg-white rounded-md transition-colors">
                            <input type="checkbox" checked={sendWelcomeEmail} onChange={e => setSendWelcomeEmail(e.target.checked)} className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                            <div>
                                <span className="block text-sm font-bold text-gray-800">Enviar e-mail de boas-vindas</span>
                                <span className="block text-xs text-gray-500">O sistema enviará as credenciais de acesso para o e-mail acima.</span>
                            </div>
                        </label>
                    </div>
                )}
                <div>
                    <div className="flex flex-col sm:flex-row justify-between sm:items-center mb-2 gap-2">
                        <label className="block text-sm font-medium text-gray-700 font-bold">Permissões de Acesso</label>
                    </div>
                    <div className="border rounded-md p-4 space-y-4 bg-gray-50">
                        {Object.keys(groupedPermissions).sort().map((category) => (
                            <div key={category}>
                                <h4 className="font-semibold text-xs text-gray-400 uppercase tracking-wider mb-2 border-b pb-1">{category}</h4>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {groupedPermissions[category].map(permission => (
                                    <label key={permission.id} className="flex items-center space-x-2 text-sm cursor-pointer hover:text-blue-600">
                                        <input type="checkbox" checked={selectedPermissions.has(permission.name)} onChange={() => {
                                            const next = new Set(selectedPermissions);
                                            if (next.has(permission.name)) next.delete(permission.name); else next.add(permission.name);
                                            setSelectedPermissions(next);
                                        }} className="h-4 w-4 rounded border-gray-300 text-blue-600" />
                                        <span title={permission.description}>{PERMISSION_TRANSLATIONS[permission.name] || permission.name}</span>
                                    </label>
                                ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <footer className="flex items-center justify-between p-4 border-t bg-gray-50">
                {!isNewUser && user && typeof user === 'object' && !('copyFrom' in user) && <button onClick={() => onResetPassword((user as User).id)} className="px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-md transition text-sm font-medium">Resetar Senha</button>}
                <div className="ml-auto space-x-2">
                    <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-md transition">Cancelar</button>
                    <button onClick={handleSave} className="px-6 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-md shadow-md transition font-bold">Salvar Usuário</button>
                </div>
            </footer>
        </Modal>
    );
};

export default UserEditModal;