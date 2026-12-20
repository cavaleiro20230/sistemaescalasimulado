import React from 'react';
import { DownloadIcon, CloseIcon } from './Icons';

const API_BASE_URL = '/api';

interface ProofPdf {
    id: number;
    name: string;
    timestamp: string;
}

interface ProofPdfListProps {
    pdfs: ProofPdf[];
    onRemovePdf: (id: number) => void;
    canDeleteProofPdf: boolean;
}

const ProofPdfList: React.FC<ProofPdfListProps> = ({ pdfs, onRemovePdf, canDeleteProofPdf }) => {

    const handleDownload = async (pdf: ProofPdf) => {
        try {
            const token = localStorage.getItem('authToken');
            const response = await fetch(`${API_BASE_URL}/proof-pdfs/${pdf.id}/download`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                 // Try to parse error as JSON, but have a fallback
                try {
                    const errorData = await response.json();
                    throw new Error(errorData.message || `Falha no download (status ${response.status}).`);
                } catch (jsonError) {
                    throw new Error(`Falha no download (status ${response.status}).`);
                }
            }

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = pdf.name; // The filename is set by Content-Disposition, but this is a good fallback.
            document.body.appendChild(a);
            a.click();
            
            // Cleanup
            a.remove();
            window.URL.revokeObjectURL(url);

        } catch (error: any) {
            console.error('Download error:', error);
            alert(`Não foi possível baixar o arquivo: ${error.message}`);
        }
    };


    return (
        <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 mt-6">
            <h3 className="font-semibold text-lg text-gray-800 mb-3">Comprovantes de Salvamento (Sessão Atual)</h3>
            <p className="text-sm text-gray-600 mb-4">
                Um comprovante em PDF é gerado e armazenado a cada vez que a escala é salva. Os comprovantes são mantidos no servidor por 45 dias.
            </p>
            {pdfs.length > 0 ? (
                <ul className="space-y-3 max-h-60 overflow-y-auto pr-2">
                    {pdfs.map((pdf) => (
                        <li key={pdf.id} className="flex items-center justify-between bg-gray-50 p-3 rounded-md border border-gray-200">
                            <div className="flex flex-col">
                                <span className="font-medium text-sm text-gray-900">{pdf.name}</span>
                                <span className="text-xs text-gray-500">Salvo em: {new Date(pdf.timestamp).toLocaleString('pt-BR')}</span>
                            </div>
                            <div className="flex items-center space-x-2">
                                <button
                                    onClick={() => handleDownload(pdf)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-[#003366] hover:bg-[#004488] text-white rounded-md transition"
                                    title="Baixar Comprovante"
                                >
                                    <DownloadIcon className="w-4 h-4" />
                                    Baixar
                                </button>
                                {canDeleteProofPdf && (
                                    <button
                                        onClick={() => onRemovePdf(pdf.id)}
                                        className="p-2 rounded-full hover:bg-gray-200 transition-colors"
                                        title="Remover da lista"
                                    >
                                        <CloseIcon className="w-5 h-5 text-gray-600" />
                                    </button>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-center text-gray-500 py-4">Nenhum comprovante gerado nesta sessão.</p>
            )}
        </div>
    );
};

export default ProofPdfList;