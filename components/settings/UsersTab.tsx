import React, { useState, useMemo } from 'react';
import { User } from '../../types';
import { UserTab } from '../SettingsModal';

interface UsersTabProps {
  users: User[];
  onEditUser: (user: User | 'new' | { copyFrom: User }) => void;
  onDeleteUser: (userId: number) => void;
  activeUserTab: UserTab;
  setActiveUserTab: (tab: UserTab) => void;
}

const deriveRoleFromPermissions = (permissions: string[]): string => {
    if (!permissions || permissions.length === 0) return 'Pendente';
    const permissionSet = new Set(permissions);
    if (permissionSet.has('settings:manage:smtp')) return 'Super Admin';
    if (permissionSet.has('users:manage')) return 'Admin';
    if (permissionSet.has('schedule:edit:own')) return 'Manager';
    if (permissionSet.has('schedule:read:own')) return 'Colaborador';
    return 'Visitante';
};


const UsersTab: React.FC<UsersTabProps> = ({ users, onEditUser, onDeleteUser, activeUserTab, setActiveUserTab }) => {
    const [userSearchTerm, setUserSearchTerm] = useState('');
    const [filterTotvsSyncOnly, setFilterTotvsSyncOnly] = useState(false);
    
    const pendingUsers = useMemo(() => users.filter(u => u.department === 'PENDENTE_LDAP'), [users]);
    const activeUsers = useMemo(() => users.filter(u => u.department !== 'PENDENTE_LDAP'), [users]);
    
    const totvsSyncCount = useMemo(() => activeUsers.filter(u => u.permissions && u.permissions.includes('totvs:sync')).length, [activeUsers]);

    const filteredUsers = useMemo(() => {
        let result = activeUsers;
        if (filterTotvsSyncOnly) {
            result = result.filter(u => u.permissions && u.permissions.includes('totvs:sync'));
        }
        if (userSearchTerm) {
            const lowercasedTerm = userSearchTerm.toLowerCase();
            result = result.filter(user =>
                (user.name.toLowerCase().includes(lowercasedTerm) ||
                user.username.toLowerCase().includes(lowercasedTerm) ||
                user.email.toLowerCase().includes(lowercasedTerm))
            );
        }
        return result;
    }, [activeUsers, userSearchTerm, filterTotvsSyncOnly]);
    
    return (
      <div className="space-y-6">
        <h3 className="text-lg font-semibold text-gray-800">Gerenciamento de Usuários</h3>
        <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-6" aria-label="Tabs">
                <button onClick={() => setActiveUserTab('manage')} className={`whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm ${activeUserTab === 'manage' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}>
                    Usuários Ativos
                </button>
                <button onClick={() => setActiveUserTab('pending')} className={`whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm flex items-center gap-2 ${activeUserTab === 'pending' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}>
                    Usuários Pendentes
                    {pendingUsers.length > 0 && (
                        <span className="bg-blue-600 text-white text-xs font-bold rounded-full h-5 w-5 flex items-center justify-center">{pendingUsers.length}</span>
                    )}
                </button>
            </nav>
        </div>

        {activeUserTab === 'manage' && (
            <div className="p-4 border rounded-md space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        <input type="text" placeholder="Buscar por nome, usuário ou e-mail..." value={userSearchTerm} onChange={e => setUserSearchTerm(e.target.value)} className="px-3 py-1.5 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 bg-blue-50 text-sm w-full sm:w-64" />
                        
                        <button
                            type="button"
                            onClick={() => setFilterTotvsSyncOnly(!filterTotvsSyncOnly)}
                            className={`px-3 py-1.5 rounded-md text-xs font-bold transition flex items-center gap-1.5 border ${
                                filterTotvsSyncOnly
                                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                            }`}
                            title="Filtrar colaboradores com permissão de Sincronização TOTVS RM"
                        >
                            <span>⚡</span>
                            {filterTotvsSyncOnly ? 'Exibindo totvs:sync' : `Filtrar totvs:sync (${totvsSyncCount})`}
                        </button>
                    </div>

                    <button onClick={() => onEditUser('new')} className="px-3 py-1.5 text-sm bg-[#003366] hover:bg-[#004488] text-white rounded-md transition whitespace-nowrap">+ Adicionar Usuário</button>
                </div>

                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50"><tr><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Nome de Usuário</th><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Nome Completo</th><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">E-mail</th><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Função & Permissões Especializadas</th><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Departamento</th><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Ações</th></tr></thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {filteredUsers.map(user => {
                                const hasSync = user.permissions && user.permissions.includes('totvs:sync');
                                const hasManage = user.permissions && user.permissions.includes('totvs:manage');

                                return (
                                    <tr key={user.id} className={hasSync ? 'bg-emerald-50/20' : ''}>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm font-mono">{user.username}</td>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm">
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium text-gray-900">{user.name}</span>
                                                {user.is_blocked && (
                                                    <span className="bg-red-100 text-red-700 text-[10px] font-bold px-1.5 py-0.5 rounded border border-red-200 uppercase tracking-tighter">Bloqueado</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm">{user.email}</td>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-semibold text-gray-700">{deriveRoleFromPermissions(user.permissions)}</span>
                                                {hasSync && (
                                                    <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-0.5" title="Possui permissão totvs:sync (Sincronização TOTVS)">
                                                        ⚡ totvs:sync
                                                    </span>
                                                )}
                                                {hasManage && (
                                                    <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-1.5 py-0.5 rounded border border-blue-200" title="Possui permissão totvs:manage">
                                                        🛡️ totvs:manage
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm">{user.department}</td>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm space-x-2">
                                            <button onClick={() => onEditUser(user)} className="text-blue-600 hover:underline font-medium">Editar</button>
                                            <button onClick={() => onEditUser({ copyFrom: user })} className="text-green-600 hover:underline">Clonar</button>
                                            <button onClick={() => onDeleteUser(user.id)} className="text-red-600 hover:underline">Excluir</button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        )}
         {activeUserTab === 'pending' && (
            <div className="p-4 border rounded-md bg-blue-50">
                 <h4 className="font-medium text-gray-800">Ativação de Usuários</h4>
                 <p className="text-sm text-gray-600 mb-4">Estes usuários foram sincronizados do AD/LDAP e aguardam ativação. Atribua um setor e permissões para ativá-los.</p>
                 {pendingUsers.length > 0 ? (
                    <div className="overflow-x-auto bg-white rounded-md border">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-100"><tr><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Nome Completo</th><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Nome de Usuário</th><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">E-mail</th><th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Ações</th></tr></thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {pendingUsers.map(user => (
                                    <tr key={user.id}>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm font-medium">{user.name}</td>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm font-mono">{user.username}</td>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm">{user.email}</td>
                                        <td className="px-4 py-2 whitespace-nowrap text-sm space-x-2">
                                            <button onClick={() => onEditUser(user)} className="px-2 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700">Ativar</button>
                                            <button onClick={() => onDeleteUser(user.id)} className="px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700">Excluir</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                 ) : (
                    <div className="text-center py-8 bg-white rounded-md border">
                        <p className="text-gray-600">Nenhum usuário pendente encontrado.</p>
                        <p className="text-sm text-gray-500 mt-2">Execute a sincronização na aba "AD/LDAP" para buscar novos usuários.</p>
                    </div>
                 )}
            </div>
        )}
      </div>
    );
};

export default UsersTab;
