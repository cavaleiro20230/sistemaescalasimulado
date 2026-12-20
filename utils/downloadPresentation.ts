export type PresentationFormat = 'pptx' | 'pdf';

const FORMAT_CONFIG: Record<
  PresentationFormat,
  {
    url: string;
    filename: string;
    mime: string;
    label: string;
    magic: number[];
  }
> = {
  pptx: {
    url: '/api/presentation/download',
    filename: 'Apresentacao_Sistema_de_Escalas_Empresa_Modelo.pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    label: 'PowerPoint (.pptx)',
    magic: [0x50, 0x4b, 0x03, 0x04], // PK..
  },
  pdf: {
    url: '/api/presentation/download-pdf',
    filename: 'Apresentacao_Sistema_de_Escalas_Empresa_Modelo.pdf',
    mime: 'application/pdf',
    label: 'PDF (.pdf)',
    magic: [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  },
};

function matchesMagic(bytes: Uint8Array, magic: number[]): boolean {
  if (bytes.length < magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (bytes[i] !== magic[i]) return false;
  }
  return true;
}

/**
 * Baixa a apresentação via fetch autenticado (Blob local em memória),
 * evitando que navegadores móveis (ex.: Chrome no Android) deleguem a URL
 * diretamente ao gerenciador de downloads sem os cookies de sessão do iframe.
 */
export async function downloadPresentation(format: PresentationFormat): Promise<void> {
  const cfg = FORMAT_CONFIG[format];
  const separator = cfg.url.includes('?') ? '&' : '?';
  const response = await fetch(`${cfg.url}${separator}t=${Date.now()}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Não foi possível gerar a apresentação em ${cfg.label} (HTTP ${response.status}).`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (contentType.includes('text/html') || !matchesMagic(bytes, cfg.magic)) {
    throw new Error(
      'O navegador bloqueou os cookies desta janela durante o download. Abra o aplicativo em uma nova guia e tente baixar novamente.'
    );
  }

  const blob = new Blob([buffer], { type: cfg.mime });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = cfg.filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 5000);
  }
}
