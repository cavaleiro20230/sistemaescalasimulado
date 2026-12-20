import React, { useState, useMemo } from 'react';
import Modal from './Modal';
import { downloadPresentation, PresentationFormat } from '../utils/downloadPresentation';
import { 
  SparkleIcon, 
  CalendarIcon, 
  SearchIcon,
  BuildingOfficeIcon,
  HomeIcon,
  CheckCircleIcon,
  InformationCircleIcon,
  BookOpenIcon,
  PrintIcon,
  FileTextIcon,
  CheckBadgeIcon,
  UserIcon,
  SunIcon,
  MoonIcon,
  CommentIcon,
  PdfIcon,
  ChartBarIcon
} from './Icons';

interface ManualModalProps {
  isOpen: boolean;
  onClose: () => void;
  systemName?: string;
  institutionName?: string;
}

type EndUserSectionKey = 
  | 'welcome' 
  | 'view_schedule' 
  | 'statuses_legend' 
  | 'edit_schedule' 
  | 'pdf_print' 
  | 'reports_guide'
  | 'faq';

interface SectionItem {
  id: EndUserSectionKey;
  label: string;
  shortLabel: string;
  badge?: string;
  readTime: string;
  icon: React.ReactNode;
}

const SECTIONS: SectionItem[] = [
  { 
    id: 'welcome', 
    label: '1. Primeiros Passos & Acesso', 
    shortLabel: 'Acesso & Início',
    readTime: '1 min',
    icon: <UserIcon className="w-4 h-4" /> 
  },
  { 
    id: 'view_schedule', 
    label: '2. Consultando sua Escala Semanal', 
    shortLabel: 'Consultar Escala',
    badge: 'Principal',
    readTime: '2 min',
    icon: <CalendarIcon className="w-4 h-4" /> 
  },
  { 
    id: 'statuses_legend', 
    label: '3. Entendendo as Cores e Legendas', 
    shortLabel: 'Cores & Siglas',
    readTime: '2 min',
    icon: <CheckBadgeIcon className="w-4 h-4" /> 
  },
  { 
    id: 'edit_schedule', 
    label: '4. Como Preencher / Alterar Dias', 
    shortLabel: 'Preencher Dias',
    badge: 'Edição',
    readTime: '2 min',
    icon: <FileTextIcon className="w-4 h-4" /> 
  },
  { 
    id: 'pdf_print', 
    label: '5. Baixar Comprovante & Imprimir', 
    shortLabel: 'PDF & Impressão',
    readTime: '1 min',
    icon: <PdfIcon className="w-4 h-4" /> 
  },
  { 
    id: 'reports_guide', 
    label: '6. Relatórios Gerenciais & BI', 
    shortLabel: 'Relatórios & BI',
    badge: 'Novo',
    readTime: '4 min',
    icon: <ChartBarIcon className="w-4 h-4" /> 
  },
  { 
    id: 'faq', 
    label: '7. Perguntas Frequentes (FAQ)', 
    shortLabel: 'Dúvidas do Usuário',
    readTime: '2 min',
    icon: <InformationCircleIcon className="w-4 h-4" /> 
  },
];

const ManualModal: React.FC<ManualModalProps> = ({ 
  isOpen, 
  onClose, 
  systemName = 'Sistema de Escala',
  institutionName = 'Empresa Modelo — Simulação'
}) => {
  const [activeSection, setActiveSection] = useState<EndUserSectionKey>('welcome');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<PresentationFormat | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownloadPresentation = async (format: PresentationFormat) => {
    if (downloadingFormat) return;
    setDownloadError(null);
    setDownloadingFormat(format);
    try {
      await downloadPresentation(format);
    } catch (err: any) {
      setDownloadError(err?.message || 'Erro ao baixar a apresentação.');
    } finally {
      setDownloadingFormat(null);
    }
  };

  const toggleFaq = (index: number) => {
    setExpandedFaqIndex(prev => prev === index ? null : index);
  };

  const handlePrint = () => {
    window.print();
  };

  const faqs = useMemo(() => [
    {
      q: 'Como sei em quais dias devo trabalhar presencialmente na sede?',
      a: 'Basta abrir o sistema e localizar o seu nome na tabela da semana. Os dias sinalizados com o status presencial da instituição indicam trabalho presencial. Os dias marcados como "HOME" indicam trabalho remoto.'
    },
    {
      q: 'Como vejo a escala de semanas anteriores ou das próximas semanas?',
      a: 'Na barra lateral à esquerda, utilize os botões "Semana Anterior" (←) e "Próxima Semana" (→). Para voltar imediatamente para a semana em andamento, clique no botão "Hoje".'
    },
    {
      q: 'Como faço para pesquisar o meu nome ou o de um colega rapidamente?',
      a: 'Utilize o campo de busca localizado logo acima da tabela. Digite as primeiras letras do nome para filtrar a lista na mesma hora.'
    },
    {
      q: 'Como adicionar uma justificativa ou observação em um dia específico?',
      a: 'Se você tiver permissão de edição, clique no ícone de balão de diálogo ao lado da caixa do dia e digite sua anotação (por exemplo: "Reunião externa no cliente" ou "Exame médico pela manhã").'
    },
    {
      q: 'Como agendar férias ou afastamentos para preenchimento automático nas semanas?',
      a: 'Quem possui permissão de edição pode clicar no botão "Programar Férias" na barra lateral esquerda (ou no ícone de calendário na linha do colaborador). Informe o colaborador (ou selecione vários), as datas de início e término, o status desejado (ex.: FÉRIAS) e confirme. O sistema preenche todas as semanas do período automaticamente — inclusive semanas futuras quando forem abertas.'
    },
    {
      q: 'Como baixar o comprovante da minha escala em PDF?',
      a: 'Clique no botão "Gerar PDF" na barra lateral para baixar a escala oficial da semana em formato PDF, pronta para salvar no celular ou imprimir.'
    },
    {
      q: 'Esqueci minha senha, como posso recuperá-la?',
      a: 'Na tela de login, clique na opção "Esqueci minha senha", digite seu e-mail cadastrado e você receberá as instruções para redefinição. Se sua empresa utiliza login integrado (AD/Windows), utilize a mesma senha do seu computador.'
    },
    {
      q: 'Como alternar para o Modo Escuro (Dark Mode)?',
      a: 'Clique no ícone de Lua / Sol no canto superior direito do cabeçalho para alternar entre o tema claro e o tema escuro a qualquer momento.'
    }
  ], []);

  const filteredFaqs = useMemo(() => {
    if (!searchQuery.trim()) return faqs;
    const q = searchQuery.toLowerCase();
    return faqs.filter(item => 
      item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q)
    );
  }, [faqs, searchQuery]);

  if (!isOpen) return null;

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={onClose} 
      title={`Manual do Colaborador — ${systemName}`} 
      size="xl"
    >
      <div className="flex flex-col h-[78vh] -mx-6 -my-4 print:h-auto print:m-0 print:p-0">
        
        {/* Top Search & Friendly Header */}
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-850 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 flex-shrink-0 print:hidden">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="w-9 h-9 rounded-2xl bg-blue-600 dark:bg-blue-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              <BookOpenIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100">
                  Guia Prático do Usuário
                </h3>
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  Passo a Passo
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {institutionName} • Como usar a sua escala semanal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Quick Search */}
            <div className="relative flex-grow sm:w-64">
              <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Pesquisar ajuda (ex: home office, senha, PDF)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  ×
                </button>
              )}
            </div>

            {/* Download Presentation Buttons */}
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => handleDownloadPresentation('pptx')}
              title="Baixar Apresentação Completa em PowerPoint (.pptx)"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-60 transition shadow-xs flex-shrink-0 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span className="hidden sm:inline">{downloadingFormat === 'pptx' ? 'Baixando...' : 'Slides (.pptx)'}</span>
            </button>

            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => handleDownloadPresentation('pdf')}
              title="Baixar Apresentação Completa em PDF (.pdf)"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/60 disabled:opacity-60 transition shadow-xs flex-shrink-0 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span className="hidden sm:inline">{downloadingFormat === 'pdf' ? 'Baixando...' : 'Slides (.pdf)'}</span>
            </button>

            {/* Print Button */}
            <button
              onClick={handlePrint}
              title="Imprimir Guia do Usuário"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition shadow-xs flex-shrink-0"
            >
              <PrintIcon className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Imprimir</span>
            </button>
          </div>
        </div>

        {downloadError && (
          <div className="px-6 py-2 bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300 font-medium print:hidden">
            <span>{downloadError}</span>
            <button
              type="button"
              onClick={() => setDownloadError(null)}
              className="font-bold hover:text-red-900 dark:hover:text-red-100"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Main Workspace (Sidebar + Content Pane) */}
        <div className="flex flex-grow overflow-hidden print:block print:overflow-visible">
          
          {/* Left Navigation Sidebar */}
          <nav className="w-56 sm:w-64 border-r border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 flex-shrink-0 overflow-y-auto p-3 space-y-1 custom-scrollbar print:hidden">
            <div className="px-2 py-1 flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Tópicos de Ajuda
              </span>
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                7 Capítulos
              </span>
            </div>

            {SECTIONS.map((sec) => {
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  onClick={() => setActiveSection(sec.id)}
                  className={`w-full flex items-center justify-between text-left px-3 py-2.5 rounded-xl text-xs transition-all duration-150 ${
                    isActive 
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20 font-bold' 
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <span className={isActive ? 'text-white' : 'text-slate-400 dark:text-slate-500'}>
                      {sec.icon}
                    </span>
                    <span className="truncate">{sec.shortLabel}</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {sec.badge && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-md font-extrabold uppercase tracking-wider ${
                        isActive 
                          ? 'bg-white/20 text-white' 
                          : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        {sec.badge}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}

            <div className="pt-4 mt-3 border-t border-slate-200/70 dark:border-slate-800 px-2">
              <div className="p-3 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/30 border border-blue-100 dark:border-blue-900/50 rounded-xl space-y-1">
                <div className="flex items-center gap-1.5 text-blue-900 dark:text-blue-200 font-bold text-xs">
                  <SparkleIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Dica de Uso</span>
                </div>
                <p className="text-[10.5px] text-blue-700 dark:text-blue-300 leading-relaxed">
                  Confira sua escala no início de cada semana para organizar sua rotina de deslocamento e atividades remotas.
                </p>
              </div>
            </div>
          </nav>

          {/* Right Scrollable Content Pane */}
          <main className="flex-grow overflow-y-auto p-6 space-y-6 custom-scrollbar text-slate-800 dark:text-slate-200 print:overflow-visible print:p-0">
            
            {/* ========================================================================= */}
            {/* Chapter 1: Welcome & First Steps */}
            {/* ========================================================================= */}
            {activeSection === 'welcome' && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs uppercase tracking-wider">
                    <UserIcon className="w-4 h-4" />
                    <span>Capítulo 01 • Primeiros Passos</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                    Bem-vindo ao {systemName}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Este guia foi criado para ajudar você, colaborador da <strong>{institutionName}</strong>, a consultar seus dias de trabalho presencial e remoto de forma simples, rápida e transparente.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-sm">
                      1
                    </div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Como Acessar o Sistema
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Entre utilizando seu e-mail institucional e senha. Caso sua conta esteja vinculada ao Windows da empresa, utilize a mesma senha do seu computador.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-sm">
                      2
                    </div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Alteração de Senha Pessoal
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Para contas locais, clique no seu nome no canto superior direito do cabeçalho e selecione a opção <strong>"Alterar Senha"</strong>.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 flex items-start gap-3">
                  <InformationCircleIcon className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
                  <div className="text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                    <strong>Consulta no Celular:</strong> O sistema é totalmente responsivo e pode ser acessado direto do navegador do seu smartphone ou tablet com a mesma facilidade.
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* Chapter 2: Viewing Your Schedule */}
            {/* ========================================================================= */}
            {activeSection === 'view_schedule' && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-xs uppercase tracking-wider">
                    <CalendarIcon className="w-4 h-4" />
                    <span>Capítulo 02 • Navegação e Consulta</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                    Consultando sua Escala Semanal
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    A tabela principal exibe a programação de trabalho organizada de Segunda a Sexta-feira para os colaboradores do setor.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-black text-xs flex items-center justify-center flex-shrink-0">
                      📅
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">Navegar Entre as Semanas</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Na barra lateral à esquerda, clique no botão <strong>"Semana Anterior"</strong> ou <strong>"Próxima Semana"</strong> para consultar períodos passados ou programações futuras. O botão <strong>"Hoje"</strong> traz a exibição de volta para a semana atual.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-black text-xs flex items-center justify-center flex-shrink-0">
                      🔍
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">Busca Rápida de Nome</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Digite seu nome no campo de pesquisa acima da tabela para destacar imediatamente a sua linha e visualizar os seus dias da semana.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3.5">
                    <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-black text-xs flex items-center justify-center flex-shrink-0">
                      🏢
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">Filtrar por Setor / Departamento</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Se você tiver acesso a mais de um setor, use o seletor na barra lateral para alternar a visualização da equipe desejada.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* Chapter 3: Statuses & Colors */}
            {/* ========================================================================= */}
            {activeSection === 'statuses_legend' && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-xs uppercase tracking-wider">
                    <CheckBadgeIcon className="w-4 h-4" />
                    <span>Capítulo 03 • Legenda & Significado</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                    Entendendo as Cores e Siglas
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Cada cor na tabela representa um tipo de atividade ou situação de trabalho no dia correspondente.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  
                  {/* Presencial */}
                  <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/50 flex items-start gap-3">
                    <div className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                      <BuildingOfficeIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-extrabold text-blue-950 dark:text-blue-100 block">PRESENCIAL (Sede)</span>
                      <p className="text-blue-800 dark:text-blue-300 text-[11px] mt-0.5 leading-relaxed">
                        Trabalho realizado fisicamente nas dependências da instituição.
                      </p>
                    </div>
                  </div>

                  {/* Home Office */}
                  <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/50 flex items-start gap-3">
                    <div className="w-7 h-7 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                      <HomeIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-extrabold text-emerald-950 dark:text-emerald-100 block">HOME (Teletrabalho)</span>
                      <p className="text-emerald-800 dark:text-emerald-300 text-[11px] mt-0.5 leading-relaxed">
                        Jornada realizada em regime de trabalho remoto domiciliar.
                      </p>
                    </div>
                  </div>

                  {/* Folga */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3">
                    <div className="w-7 h-7 rounded-xl bg-slate-500 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                      F
                    </div>
                    <div>
                      <span className="font-extrabold text-slate-900 dark:text-white block">FOLGA / COMPENSAÇÃO</span>
                      <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5 leading-relaxed">
                        Dia de descanso compensatório ou escala de revezamento.
                      </p>
                    </div>
                  </div>

                  {/* Férias */}
                  <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/50 flex items-start gap-3">
                    <div className="w-7 h-7 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                      🏖️
                    </div>
                    <div>
                      <span className="font-extrabold text-amber-950 dark:text-amber-100 block">FÉRIAS</span>
                      <p className="text-amber-800 dark:text-amber-300 text-[11px] mt-0.5 leading-relaxed">
                        Período de descanso regulamentar do colaborador.
                      </p>
                    </div>
                  </div>

                  {/* Atestado / Licença */}
                  <div className="p-3.5 rounded-2xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/50 flex items-start gap-3 sm:col-span-2">
                    <div className="w-7 h-7 rounded-xl bg-rose-500 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                      🏥
                    </div>
                    <div>
                      <span className="font-extrabold text-rose-950 dark:text-rose-100 block">ATESTADO / LICENÇA MÉDICA</span>
                      <p className="text-rose-800 dark:text-rose-300 text-[11px] mt-0.5 leading-relaxed">
                        Ausência justificada por atestado médico ou licença formal homologada junto ao RH.
                      </p>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* Chapter 4: Editing Your Schedule */}
            {/* ========================================================================= */}
            {activeSection === 'edit_schedule' && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs uppercase tracking-wider">
                    <FileTextIcon className="w-4 h-4" />
                    <span>Capítulo 04 • Preenchimento</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                    Como Preencher ou Alterar Dias
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Para colaboradores e coordenadores com permissão de edição do setor:
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3.5">
                    <div className="w-7 h-7 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                      1
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">Alterar o Status do Dia</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Clique na caixinha do dia da semana correspondente (Segunda a Sexta) e escolha o status desejado na lista suspensa.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3.5">
                    <div className="w-7 h-7 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                      2
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">Inserir Observações / Justificativas</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Clique no ícone de balãozinho de comentário ao lado da caixa para registrar detalhes especiais (como "Treinamento", "Plantão" ou "Troca de turno").
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3.5">
                    <div className="w-7 h-7 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                      3
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">Salvar a Escala</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Sempre clique no botão <strong>"Salvar"</strong> na barra lateral esquerda para garantir que suas alterações fiquem gravadas no sistema.
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 flex items-start gap-3.5">
                    <div className="w-7 h-7 rounded-xl bg-amber-500 text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                      4
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-bold text-amber-950 dark:text-amber-100">
                        Programar Férias e Afastamentos (Preenchimento Automático)
                      </h4>
                      <p className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                        Para evitar preenchimentos manuais repetidos, clique em <strong>"Programar Férias"</strong> na barra lateral esquerda (ou no ícone de calendário na linha do colaborador).
                      </p>
                      <ul className="text-[11px] text-amber-900/85 dark:text-amber-200/80 space-y-1 list-disc pl-4 leading-relaxed">
                        <li>Escolha um ou vários colaboradores, defina a <strong>data de início e término</strong>, o status (ex.: <strong>FÉRIAS</strong>) e uma observação opcional.</li>
                        <li>O sistema aplica o status imediatamente nas semanas já existentes e <strong>preenche automaticamente as semanas futuras</strong> assim que forem abertas.</li>
                        <li>Você pode escolher se deseja <strong>sobrescrever marcações já existentes</strong> e se deve <strong>incluir finais de semana</strong>, além de poder <strong>Reaplicar</strong>, <strong>Editar</strong> ou <strong>Excluir</strong> (com opção de limpar os dias na escala).</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* Chapter 5: PDF & Printing */}
            {/* ========================================================================= */}
            {activeSection === 'pdf_print' && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 font-bold text-xs uppercase tracking-wider">
                    <PdfIcon className="w-4 h-4" />
                    <span>Capítulo 05 • Comprovantes & Impressão</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                    Baixar Comprovante em PDF & Imprimir
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Como emitir a versão oficial para arquivo pessoal, assinatura ou exibição no mural do setor.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                      <PdfIcon className="w-5 h-5" />
                    </div>
                    <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                      Gerar PDF da Escala
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Clique no botão <strong>"Gerar PDF"</strong> na barra lateral para gerar um arquivo PDF oficial formatado e diagramado com o quadro semanal da equipe.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                      <PrintIcon className="w-5 h-5" />
                    </div>
                    <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                      Impressão Direta
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Utilize a função de impressão do seu navegador (Ctrl+P ou ⌘+P) para imprimir a tabela da escala com visual limpo e sem poluição de menus.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* Chapter 6: Managerial & Governance Reports Guide */}
            {/* ========================================================================= */}
            {activeSection === 'reports_guide' && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs uppercase tracking-wider">
                    <ChartBarIcon className="w-4 h-4" />
                    <span>Capítulo 06 • Relatórios Gerenciais e Governança</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                    Como Usar e Interpretar os Novos Relatórios
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Guia prático dos relatórios de BI Gerencial (Fase 1) e Governança & Capacidade (Fase 2) disponíveis no menu <strong>Relatórios</strong>.
                  </p>
                </div>

                <div className="space-y-4">
                  {/* Report 1 */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      1. Taxa de Ocupação e Lotação Física Prevista
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                      <p><strong>Para que serve:</strong> Ajuda chefias, RH e administração predial a dimensionar postos físicos e identificar dias de pico ou baixa ocupação na sede.</p>
                      <p><strong>Como acessar e filtrar:</strong> Abra <strong>Relatórios → Visões: Ocupação & Lotação Física</strong>. Filtre por <strong>Período</strong> (ou atalhos <em>Semana Atual</em>, <em>Mês Atual</em>, <em>Ciclo RH</em>), <strong>Departamento / Setor</strong> e <strong>Modalidade / Status Analisado</strong> (<em>Presencial Sede</em>, <em>Todos Presenciais</em> ou <em>Home Office</em>). Exporte via <strong>Exportar CSV</strong> ou <strong>Gerar PDF</strong>.</p>
                      <p><strong>Como interpretar:</strong> Os cartões mostram <em>Presença Prevista (%)</em>, <em>Pico na Semana (Seg–Sex)</em>, <em>Média Diária Prevista</em> e <em>Lotação vs. Capacidade</em> (quando há postos cadastrados no setor). Os gráficos detalham a taxa por dia da semana (pico em azul-marinho; feriados integrais em cinza) e a composição diária média. Na tabela por setor, se o pico superar 100% dos postos físicos, a lotação aparece em vermelho. <em>Exemplo:</em> 10 pessoas × 20 dias = 200 slots; com 20 slots de férias/feriados, a Base Aplicável cai para 180; 108 dias presenciais equivalem a 60,0% de presença prevista.</p>
                      <p><strong>Regras e cuidados:</strong> Mede apenas presença prevista em escala (não usa ponto/catraca). Feriados, férias e licenças são removidos do denominador (Base Aplicável); células sem escala (<code>--</code>) permanecem na base para não inflar o percentual.</p>
                    </div>
                  </div>

                  {/* Report 2 */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      2. Distribuição de Carga Híbrida (Home Office x Presencial)
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                      <p><strong>Para que serve:</strong> Permite acompanhar o equilíbrio do trabalho híbrido entre os colaboradores e detectar concentração excessiva de Home Office às segundas e sextas-feiras.</p>
                      <p><strong>Como acessar e filtrar:</strong> Abra <strong>Relatórios → Visões: Carga Híbrida (Home x Presencial)</strong>. Filtre por <strong>Período</strong>, <strong>Colaborador</strong> (busca por nome), <strong>Departamento / Setor</strong> e <strong>Faixa de Dias em HOME</strong> (0, 1–2, 3–5 ou 6+ dias, também clicável no gráfico).</p>
                      <p><strong>Como interpretar:</strong> Traz a média de dias em HOME por colaborador, o percentual de <em>Concentração Seg + Sex</em> (referência uniforme: 40% = 2 de 5 dias úteis), o volume total HOME vs. Presencial e quantas pessoas têm concentração acima de 50%. Na tabela ordenável, colunas <code>% Seg+Sex</code> acima de 50% ficam destacadas em âmbar. <em>Exemplo:</em> 4 dias de HOME no mês sendo 2 na segunda e 2 na sexta resultam em 100,0% na coluna <code>% Seg+Sex</code>.</p>
                      <p><strong>Regras e cuidados:</strong> Baseado na escala planejada (não confirma acesso remoto real). A coluna <code>% HOME na Base</code> desconta feriados, férias e licenças do denominador, mantendo dias <code>--</code> na base aplicável.</p>
                    </div>
                  </div>

                  {/* Report 3 */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      3. Aderência e Pontualidade de Envio das Chefias
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                      <p><strong>Para que serve:</strong> Ajuda diretoria, RH e governança a cobrar o cumprimento dos prazos de envio das escalas por setor e auditar mudanças realizadas após a publicação.</p>
                      <p><strong>Como acessar e filtrar:</strong> Abra <strong>Relatórios → Visões: Aderência & Prazos</strong>. Filtre por <strong>Período</strong> (inclui atalho <em>Trimestre</em>), <strong>Gestor Responsável</strong>, <strong>Departamento / Setor</strong>, <strong>Mês de Referência</strong> e <strong>Indicador de Status</strong> (<em>No prazo</em>, <em>Atenção</em>, <em>Atrasado</em>). Disponibiliza <strong>Exportar Entregas CSV</strong>, <strong>Exportar Alterações CSV</strong> e <strong>Gerar PDF</strong>.</p>
                      <p><strong>Como interpretar:</strong> Os cartões resumem <em>Entregas no Prazo (%)</em>, <em>Tempo Médio de Atraso</em>, <em>Envios Atrasados</em> e <em>Alterações Pós-Publicação</em>. O semáforo indica: <strong>Verde (No prazo)</strong> = entregue até o prazo sem republicação nem edição posterior; <strong>Âmbar (Atenção)</strong> = entregue no prazo, mas com republicação (<code>v2+</code>), edição pós-publicação ou setor sem regra de prazo; <strong>Vermelho (Atrasado)</strong> = enviado após o prazo efetivo. A segunda tabela detalha quem alterou, quando, qual colaborador/dia mudou (<code>De → Para</code>) e o motivo informado. <em>Exemplo:</em> Se o prazo de sexta 18h cair em feriado, o <em>Prazo Efetivo</em> muda para segunda 18h (<em>Ajustado: Feriado</em>), evitando falso positivo de atraso.</p>
                      <p><strong>Regras e cuidados:</strong> Prazos que recaem em fins de semana ou feriados ativos avançam automaticamente para o próximo dia útil quando configurado no setor. Registros históricos anteriores ao campo <code>submitted_at</code> usam <code>published_at</code> como referência.</p>
                    </div>
                  </div>

                  {/* Report 4 */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      4. Impacto de Férias e Ausências na Produção Setorial
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                      <p><strong>Para que serve:</strong> Apoia RH e gestores a quantificar a redução da força de trabalho por férias, feriados, atestados e folgas, planejando coberturas e metas conforme a capacidade real.</p>
                      <p><strong>Como acessar e filtrar:</strong> Abra <strong>Relatórios → Visões: Férias & Capacidade</strong>. Filtre por <strong>Período</strong> (<em>Mês Atual</em>, <em>Trimestre</em>, <em>Ciclo RH</em> ou datas livres), <strong>Departamento / Setor</strong>, <strong>Tipo de Ausência em Foco</strong> (Todas, Férias, Feriados, Licenças/Atestados ou Folgas/Outros) e <strong>Granularidade</strong> (<em>Por Setor</em> ou <em>Setor × Mês</em>).</p>
                      <p><strong>Como interpretar:</strong> Mostra a <em>Capacidade Operacional Líquida (%)</em>, total afastado e quebras por tipo em dias-pessoa. Na tabela, o semáforo destaca em <strong>Verde</strong> capacidade <code>≥ 85%</code>, em <strong>Âmbar</strong> entre <code>70% e 84,9%</code> e em <strong>Vermelho</strong> abaixo de <code>70%</code>. <em>Exemplo:</em> 5 colaboradores × 20 dias úteis = 100 Dias Úteis Brutos; com 5 dias-pessoa de feriado e 15 de férias, restam 80 Dias Líquidos (80,0% — faixa âmbar).</p>
                      <p><strong>Regras e cuidados:</strong> Considera apenas dias úteis (Seg–Sex). Não há dupla contagem se férias e feriado coincidirem no mesmo dia (prioridade: Feriados → Férias → Licenças → Folgas). Dias sem escala (<code>--</code>) permanecem na capacidade líquida disponível.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ========================================================================= */}
            {/* Chapter 7: User FAQ */}
            {/* ========================================================================= */}
            {activeSection === 'faq' && (
              <div className="space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs uppercase tracking-wider">
                    <InformationCircleIcon className="w-4 h-4" />
                    <span>Capítulo 07 • Dúvidas Comuns</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                    Perguntas Frequentes dos Colaboradores
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Tire suas dúvidas sobre o uso do sistema no dia a dia.
                  </p>
                </div>

                <div className="space-y-3">
                  {filteredFaqs.map((faq, index) => {
                    const isExpanded = expandedFaqIndex === index;
                    return (
                      <div 
                        key={index}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs transition-all"
                      >
                        <button
                          onClick={() => toggleFaq(index)}
                          className="w-full text-left p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                            {faq.q}
                          </span>
                          <span className={`text-slate-400 font-bold text-xs transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}>
                            ▼
                          </span>
                        </button>
                        {isExpanded && (
                          <div className="px-4 pb-4 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50/50 dark:bg-slate-950/40 animate-fade-in">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {filteredFaqs.length === 0 && (
                    <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
                      Nenhuma dúvida encontrada para o termo pesquisado.
                    </div>
                  )}
                </div>
              </div>
            )}

          </main>
        </div>

        {/* Bottom Modal Actions Bar */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-850 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between flex-shrink-0 text-xs print:hidden">
          <span className="text-slate-400 dark:text-slate-500 font-medium text-[11px]">
            {systemName} • Guia do Colaborador
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold transition shadow-xs"
          >
            Fechar Manual
          </button>
        </div>

      </div>
    </Modal>
  );
};

export default ManualModal;
