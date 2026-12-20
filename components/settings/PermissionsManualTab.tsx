import React, { useState, useMemo } from 'react';
import { 
  ShieldCheckIcon, 
  InformationCircleIcon, 
  UsersIcon, 
  SettingsIcon, 
  FileTextIcon, 
  ServerIcon,
  SearchIcon,
  ClipboardCopyIcon,
  CheckCircleIcon,
  KeyIcon
} from '../Icons';

interface PermissionItem {
  name: string;
  desc: string;
  impact?: 'read' | 'write' | 'admin' | 'critical';
}

interface CategoryItem {
  id: string;
  title: string;
  icon: React.ReactNode;
  permissions: PermissionItem[];
}

const CATEGORIES: CategoryItem[] = [
  {
    id: 'schedule',
    title: 'Escala & Operação (Schedule)',
    icon: <FileTextIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />,
    permissions: [
      { name: 'schedule:read:own', desc: 'Visualiza apenas a escala do setor ao qual o colaborador pertence.', impact: 'read' },
      { name: 'schedule:read:all', desc: 'Visualiza escalas de todos os setores e departamentos cadastrados.', impact: 'read' },
      { name: 'schedule:read:all-viewonly', desc: 'Visualiza todas as escalas em modo consulta com proteção contra edições acidentais.', impact: 'read' },
      { name: 'schedule:edit:own', desc: 'Permite editar status de presença/remoto apenas do seu setor ou setores gerenciados.', impact: 'write' },
      { name: 'schedule:edit:all', desc: 'Permite editar as escalas de qualquer setor de toda a organização.', impact: 'admin' },
      { name: 'schedule:publish', desc: 'Publica a versão oficial da semana, liberando-a para consulta pública e relatórios.', impact: 'admin' },
      { name: 'schedule:generate:ai', desc: 'Habilita o Assistente Inteligente para balanceamento e sugestão automática da escala.', impact: 'write' },
      { name: 'schedule:request-approval', desc: 'Envia solicitações de validação e aprovação de escala por e-mail com link assinado.', impact: 'write' },
    ]
  },
  {
    id: 'users',
    title: 'Usuários & Perfis (Users & Access)',
    icon: <UsersIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
    permissions: [
      { name: 'users:manage', desc: 'Criar, editar e inativar contas de usuários, alterar senhas e conceder permissões.', impact: 'admin' },
    ]
  },
  {
    id: 'settings',
    title: 'Configurações do Sistema (System Settings)',
    icon: <SettingsIcon className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
    permissions: [
      { name: 'settings:read', desc: 'Acessa o painel de configurações do sistema.', impact: 'read' },
      { name: 'settings:manage:hr', desc: 'Configura os parâmetros do fechamento mensal de RH e e-mails de destino.', impact: 'admin' },
      { name: 'settings:manage:smtp', desc: 'Configura o servidor SMTP de envio de notificações e e-mails institucionais.', impact: 'admin' },
      { name: 'settings:manage:ldap', desc: 'Configura a integração e autenticação com Active Directory / OpenLDAP.', impact: 'admin' },
      { name: 'settings:sync:ldap', desc: 'Dispara a sincronização manual de usuários com o servidor de diretório.', impact: 'write' },
      { name: 'settings:manage:statuses', desc: 'Cria, edita e remove status da escala (cores, siglas, descrições e regras).', impact: 'admin' },
      { name: 'settings:manage:departments', desc: 'Gerencia setores, chefias responsáveis e endereços de e-mail dos gestores.', impact: 'admin' },
    ]
  },
  {
    id: 'reports',
    title: 'Relatórios & Auditoria (Reports & Audit)',
    icon: <InformationCircleIcon className="w-5 h-5 text-purple-600 dark:text-purple-400" />,
    permissions: [
      { name: 'reports:read', desc: 'Acessa a central de relatórios operacionais, gráficos e emissão de PDFs.', impact: 'read' },
      { name: 'reports:read:payroll_only', desc: 'Acesso focado exclusivamente aos relatórios de fechamento de folha/RH.', impact: 'read' },
      { name: 'audit:read:system', desc: 'Consulta os registros de auditoria em tempo real (quem alterou o quê, quando e IP).', impact: 'admin' },
    ]
  },
  {
    id: 'maintenance',
    title: 'Infraestrutura & Banco de Dados (Database & Backup)',
    icon: <ServerIcon className="w-5 h-5 text-rose-600 dark:text-rose-400" />,
    permissions: [
      { name: 'system:backup', desc: 'Gera e baixa cópias de segurança (backups .SQL) da base de dados.', impact: 'critical' },
      { name: 'system:restore', desc: 'Restaura a base de dados a partir de arquivo de backup. Ação de alto impacto.', impact: 'critical' },
    ]
  }
];

const PermissionsManualTab: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(text);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const filteredCategories = useMemo(() => {
    return CATEGORIES.map(cat => {
      if (selectedCategory !== 'all' && cat.id !== selectedCategory) {
        return null;
      }
      if (!searchTerm.trim()) return cat;

      const term = searchTerm.toLowerCase();
      const matchingPerms = cat.permissions.filter(p => 
        p.name.toLowerCase().includes(term) || p.desc.toLowerCase().includes(term)
      );

      if (matchingPerms.length === 0 && !cat.title.toLowerCase().includes(term)) {
        return null;
      }

      return {
        ...cat,
        permissions: matchingPerms.length > 0 ? matchingPerms : cat.permissions
      };
    }).filter(Boolean) as CategoryItem[];
  }, [searchTerm, selectedCategory]);

  return (
    <div className="space-y-6 animate-fade-in text-slate-800 dark:text-slate-200">
      
      {/* Top Banner Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-transparent border border-blue-200/80 dark:border-blue-900/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
            <KeyIcon className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              Dicionário Oficial de Permissões (RBAC)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Guia técnico para atribuição segura de privilégios aos usuários do sistema.
            </p>
          </div>
        </div>

        {/* Quick Search */}
        <div className="relative w-full sm:w-64">
          <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filtrar permissão..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
          />
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            selectedCategory === 'all'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Todas as Categorias
        </button>
        {CATEGORIES.map(cat => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              selectedCategory === cat.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {cat.title.split(' ')[0]}
          </button>
        ))}
      </div>

      {/* Permissions Groups */}
      <div className="space-y-4">
        {filteredCategories.map((cat) => (
          <div 
            key={cat.id} 
            className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs"
          >
            <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-850 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {cat.icon}
                <h4 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                  {cat.title}
                </h4>
              </div>
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500">
                {cat.permissions.length} permissões
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {cat.permissions.map((p, pIdx) => {
                const isCopied = copiedKey === p.name;
                return (
                  <div 
                    key={pIdx} 
                    className="p-3.5 sm:p-4 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 sm:max-w-2xl">
                      <div className="flex items-center gap-2 flex-wrap">
                        <code className="bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-lg text-xs font-mono font-bold border border-slate-200 dark:border-slate-700">
                          {p.name}
                        </code>

                        {p.impact === 'critical' && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                            Ação Crítica
                          </span>
                        )}
                        {p.impact === 'admin' && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-900">
                            Admin
                          </span>
                        )}
                        {p.impact === 'write' && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                            Edição
                          </span>
                        )}
                        {p.impact === 'read' && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            Leitura
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {p.desc}
                      </p>
                    </div>

                    <button
                      onClick={() => handleCopy(p.name)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition flex-shrink-0 self-start sm:self-center ${
                        isCopied 
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' 
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                      title="Copiar identificador da permissão"
                    >
                      {isCopied ? (
                        <>
                          <CheckCircleIcon className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <ClipboardCopyIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>Copiar Chave</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {filteredCategories.length === 0 && (
          <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
            Nenhuma permissão correspondente ao termo pesquisado.
          </div>
        )}
      </div>

      {/* Security Best Practices Callout */}
      <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-200/80 dark:border-amber-900/50 space-y-2">
        <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-extrabold text-xs">
          <ShieldCheckIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>Diretriz de Segurança: Princípio do Menor Privilégio</span>
        </div>
        <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          Atribua aos usuários somente as permissões estritamente necessárias para sua rotina operacional.
          Para gestores de setores comuns, o conjunto básico recomendado é <code>schedule:read:own</code>, <code>schedule:edit:own</code> e <code>schedule:request-approval</code>.
        </p>
      </div>

    </div>
  );
};

export default PermissionsManualTab;
