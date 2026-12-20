import express from 'express';
import cors from 'cors';
// Imports estáticos garantem que o bundler da Vercel (@vercel/nft) inclua
// todas as dependências usadas pelos módulos de simulação no bundle serverless.
import 'jsonwebtoken';
import 'adm-zip';
import 'multer';
import 'pdfkit';
import 'pptxgenjs';
import simRouterMod from '../backend/src/simulation/simulationRouter.js';
import '../backend/src/simulation/simulationData.js';
import '../backend/src/simulation/presentationGenerator.js';
import '../backend/src/simulation/pdfPresentationGenerator.js';

let app = null;
let initError = null;

try {
  const createSimulationRouter =
    simRouterMod?.createSimulationRouter ||
    simRouterMod?.default?.createSimulationRouter;

  if (typeof createSimulationRouter !== 'function') {
    throw new Error('createSimulationRouter não encontrado em simulationRouter.js');
  }

  const instance = express();
  instance.set('trust proxy', 1);
  instance.use(cors());

  // Só aplica parsers se o runtime ainda não tiver pré-parseado req.body
  const jsonParser = express.json({ limit: '50mb' });
  const urlEncodedParser = express.urlencoded({ limit: '50mb', extended: true });

  instance.use((req, res, next) => {
    if (req.body !== undefined && req.body !== null && typeof req.body === 'object') {
      return next();
    }
    return jsonParser(req, res, (err) => {
      if (err) return next(err);
      return urlEncodedParser(req, res, next);
    });
  });

  // Garante compatibilidade caso o rewrite remova o prefixo /api
  instance.use((req, _res, next) => {
    if (!req.url.startsWith('/api')) {
      req.url = req.url === '/' ? '/api' : `/api${req.url}`;
    }
    next();
  });

  const simulationRouter = createSimulationRouter();
  instance.use('/api', simulationRouter);

  instance.use('/api', (_req, res) => {
    res.status(404).json({ message: 'Rota da API de simulação não encontrada.' });
  });

  // Handler global sempre retorna JSON válido em caso de erro inesperado
  instance.use((err, _req, res, _next) => {
    console.error('[Vercel API Error]:', err);
    if (res.headersSent) return;
    res.status(500).json({
      message: err?.message || 'Erro interno na API de simulação.',
    });
  });

  app = instance;
} catch (err) {
  initError = err;
  console.error('[Vercel API Init Error]:', err);
}

export default function handler(req, res) {
  if (initError || !app) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        message: initError?.message || 'Falha ao inicializar a API de simulação na Vercel.',
      })
    );
    return;
  }

  return app(req, res);
}
