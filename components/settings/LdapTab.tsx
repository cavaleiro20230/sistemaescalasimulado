import React, { useState } from 'react';
import { AppSettings } from '../../types';
import { InformationCircleIcon, SpinnerIcon } from '../Icons';

interface LdapTabProps {
    settings: AppSettings;
    handleInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
    canManageLdap: boolean;
    canSyncLdap: boolean;
    isLoading: string | null;
    onSyncAndSwitch: () => void;
    apiFetch: (endpoint: string, options?: RequestInit) => Promise<any>;
    showNotification: (message: string, type?: 'success' | 'error') => void;
}

const LdapTab: React.FC<LdapTabProps> = ({ settings, handleInputChange, canManageLdap, canSyncLdap, isLoading, onSyncAndSwitch, apiFetch, showNotification }) => {
    const [isTestingLdap, setIsTestingLdap] = useState(false);
    const baseInputClasses = "mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-blue-100 text-gray-900 disabled:bg-gray-200 disabled:cursor-not-allowed";

    const handleTestLdap = async () => {
        setIsTestingLdap(true);
        try {
            const result = await apiFetch('/settings/test-ldap', {
                method: 'POST',
                body: JSON.stringify(settings)
            });
            showNotification(result.message, 'success');
        } catch (error: any) {
            showNotification(error.message, 'error');
        } finally {
            setIsTestingLdap(false);
        }
    };

    return (
        <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-800">Sincronização AD/LDAP</h3>
            <div className="flex p-4 text-sm text-blue-800 rounded-lg bg-blue-50 border border-blue-200" role="alert">
                <InformationCircleIcon className="w-5 h-5 inline mr-3 flex-shrink-0"/>
                <span className="sr-only">Info</span>
                <div>
                    <span className="font-bold">Guia Rápido:</span>
                    <ul className="mt-1.5 list-disc list-inside">
                        <li><strong>Bind DN:</strong> Usuário de serviço para conectar (Ex: <code>cn=ldap-service,ou=Users,...</code>).</li>
                        <li><strong>Base DN:</strong> Ponto de partida da busca (Ex: <code>ou=Employees,dc=example,...</code>).</li>
                        <li><strong>Filtro de Busca:</strong> Para AD, use <code>(&amp;(objectClass=user)(sAMAccountName=*))</code>.</li>
                        <li>Erro <span className="font-mono bg-blue-100 px-1 rounded">Invalid Credentials</span> significa que Bind DN ou Senha estão incorretos.</li>
                        <li>Recomendamos usar a função "Testar Conexão" após preencher os dados.</li>
                    </ul>
                </div>
            </div>
            <div className="p-4 border rounded-md space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label htmlFor="ldapHost" className="block text-sm font-medium text-gray-700">Servidor LDAP</label>
                        <input type="text" id="ldapHost" name="ldapHost" value={settings.ldapHost} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap} placeholder="dc01.suaempresa.com"/>
                        <p className="mt-1 text-xs text-gray-500">O endereço de rede (IP ou nome) do seu servidor AD/LDAP.</p>
                    </div>
                    <div>
                        <label htmlFor="ldapPort" className="block text-sm font-medium text-gray-700">Porta</label>
                        <input type="number" id="ldapPort" name="ldapPort" value={settings.ldapPort} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap}/>
                        <p className="mt-1 text-xs text-gray-500">Padrão: 389 (sem SSL) ou 636 (com SSL).</p>
                    </div>
                    <div className="flex items-end pb-5">
                        <label className="flex items-center space-x-2">
                            <input type="checkbox" name="ldapUseSsl" checked={settings.ldapUseSsl} onChange={handleInputChange} className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" disabled={!canManageLdap} />
                            <span className="text-sm font-medium text-gray-700">Usar SSL (LDAPS)</span>
                        </label>
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="ldapBindDn" className="block text-sm font-medium text-gray-700">Bind DN</label>
                        <input type="text" id="ldapBindDn" name="ldapBindDn" value={settings.ldapBindDn} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap} placeholder="CN=svc_ldap,OU=Servicos,DC=suaempresa,DC=com"/>
                        <p className="mt-1 text-xs text-gray-500">O caminho completo do usuário de serviço. Encontre no AD em Propriedades → Editor de Atributos → distinguishedName.</p>
                    </div>
                    <div>
                        <label htmlFor="ldapBindPass" className="block text-sm font-medium text-gray-700">Senha do Bind DN</label>
                        <input type="password" id="ldapBindPass" name="ldapBindPass" value={settings.ldapBindPass} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap} autoComplete="new-password" />
                        <p className="mt-1 text-xs text-gray-500">A senha da conta de serviço especificada no Bind DN.</p>
                    </div>
                </div>
                <div>
                    <label htmlFor="ldapBaseDn" className="block text-sm font-medium text-gray-700">Base DN (para busca)</label>
                    <input type="text" id="ldapBaseDn" name="ldapBaseDn" value={settings.ldapBaseDn} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap} placeholder="OU=Funcionarios,DC=suaempresa,DC=com"/>
                    <p className="mt-1 text-xs text-gray-500">O "ponto de partida" da busca por usuários (geralmente uma OU). Encontre no AD da mesma forma que o Bind DN.</p>
                </div>
                <div>
                    <label htmlFor="ldapSearchFilter" className="block text-sm font-medium text-gray-700">Filtro de Busca</label>
                    <input type="text" id="ldapSearchFilter" name="ldapSearchFilter" value={settings.ldapSearchFilter} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap} placeholder="(&(objectClass=user)(sAMAccountName=*))"/>
                    <p className="mt-1 text-xs text-gray-500">Filtro para encontrar apenas objetos de usuário. O padrão é recomendado para Active Directory.</p>
                </div>

                <div className="pt-4 border-t">
                    <h4 className="font-medium text-gray-700 mb-2">Mapeamento de Atributos</h4>
                    <p className="text-sm text-gray-500 mb-4">
                        Informe os nomes dos atributos no seu AD/LDAP que correspondem aos campos do sistema.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                         <div>
                            <label htmlFor="ldapAttrUsername" className="block text-sm font-medium text-gray-700">Atributo Usuário (Login)</label>
                            <input type="text" id="ldapAttrUsername" name="ldapAttrUsername" value={settings.ldapAttrUsername} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap} placeholder="sAMAccountName"/>
                            <p className="mt-1 text-xs text-gray-500">Padrão para AD: <code>sAMAccountName</code>.</p>
                        </div>
                        <div>
                            <label htmlFor="ldapAttrFullName" className="block text-sm font-medium text-gray-700">Atributo Nome Completo</label>
                            <input type="text" id="ldapAttrFullName" name="ldapAttrFullName" value={settings.ldapAttrFullName} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap} placeholder="cn"/>
                            <p className="mt-1 text-xs text-gray-500">Padrão para AD: <code>cn</code> ou <code>displayName</code>.</p>
                        </div>
                         <div>
                            <label htmlFor="ldapAttrEmail" className="block text-sm font-medium text-gray-700">Atributo E-mail</label>
                            <input type="text" id="ldapAttrEmail" name="ldapAttrEmail" value={settings.ldapAttrEmail} onChange={handleInputChange} className={baseInputClasses} disabled={!canManageLdap} placeholder="mail"/>
                            <p className="mt-1 text-xs text-gray-500">Padrão para AD: <code>mail</code>.</p>
                        </div>
                    </div>
                </div>

                <div className="pt-4 border-t"><h4 className="font-medium text-gray-700 mb-2">Sincronização Automática</h4><div className="flex items-center space-x-6"><label className="flex items-center space-x-2"><input type="checkbox" name="syncEnabled" checked={settings.syncEnabled} onChange={handleInputChange} className="h-4 w-4 rounded" disabled={!canManageLdap} /><span className="text-sm font-medium">Ativar</span></label><div><label htmlFor="syncFrequency" className="text-sm font-medium mr-2">Frequência:</label><select id="syncFrequency" name="syncFrequency" value={settings.syncFrequency} onChange={handleInputChange} className={baseInputClasses + ' inline-block w-auto'} disabled={!settings.syncEnabled || !canManageLdap}><option value="daily">Diária</option><option value="weekly">Semanal</option></select></div></div></div>
                <div className="flex items-center justify-end space-x-2 pt-2"><button onClick={handleTestLdap} className="px-3 py-1.5 text-sm bg-gray-600 hover:bg-gray-700 text-white rounded-md transition flex items-center gap-2 disabled:opacity-50" disabled={!canManageLdap || isTestingLdap || isLoading === 'ldap-sync'}>{isTestingLdap && <SpinnerIcon className="w-4 h-4" />}{isTestingLdap ? 'Testando...' : 'Testar Conexão'}</button><button onClick={onSyncAndSwitch} className="px-3 py-1.5 text-sm bg-[#003366] hover:bg-[#004488] text-white rounded-md transition flex items-center gap-2 disabled:opacity-50" disabled={!canSyncLdap || isLoading === 'ldap-sync' || isTestingLdap}>{isLoading === 'ldap-sync' && <SpinnerIcon className="w-4 h-4" />}{isLoading === 'ldap-sync' ? 'Sincronizando...' : 'Sincronizar Agora'}</button></div>
            </div>
        </div>
    );
};

export default LdapTab;
