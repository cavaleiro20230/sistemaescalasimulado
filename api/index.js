let cachedApp = null;
let cachedInitError = null;

async function getApp() {
  if (cachedApp) return cachedApp;
  if (cachedInitError) throw cachedInitError;

  try {
    const expressMod = await import('express');
    const corsMod = await import('cors');
    // Imports literais garantem que o @vercel/nft inclua as dependências no bundle
    await import('jsonwebtoken');
    await import('adm-zip');
    await import('multer');
    const simRouterMod = await import('../backend/src/simulation/simulationRouter.js');
    await import('../backend/src/simulation/simulationData.js');

    const express = expressMod.default || expressMod;
    const cors = corsMod.default || corsMod;
    const createSimulationRouter =
      simRouterMod.createSimulationRouter ||
      simRouterMod.default?.createSimulationRouter;

    if (typeof createSimulationRouter !== 'function') {
      throw new Error('createSimulationRouter não encontrado em simulationRouter.js');
    }

    const app = express();
    app.set('trust proxy', 1);
    app.use(cors());

    const jsonParser = express.json({ limit: '50mb' });
    const urlEncodedParser = express.urlencoded({ limit: '50mb', extended: true });

    app.use((req, res, next) => {
      if (req.body !== undefined && req.body !== null && typeof req.body === 'object') {
        return next();
      }
      return jsonParser(req, res, (err) => {
        if (err) return next(err);
        return urlEncodedParser(req, res, next);
      });
    });

    app.use((req, _res, next) => {
      if (!req.url.startsWith('/api')) {
        req.url = req.url === '/' ? '/api' : `/api${req.url}`;
      }
      next();
    });

    app.use('/api', createSimulationRouter());

    app.use('/api', (_req, res) => {
      res.status(404).json({ message: 'Rota da API de simulação não encontrada.' });
    });

    app.use((err, _req, res, _next) => {
      console.error('[Vercel API Error]:', err);
      if (res.headersSent) return;
      res.status(500).json({
        message: err?.message || 'Erro interno na API de simulação.',
        name: err?.name,
        code: err?.code,
      });
    });

    cachedApp = app;
    return cachedApp;
  } catch (err) {
    cachedInitError = err;
    throw err;
  }
}

export default async function handler(req, res) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    console.error('[Vercel API Init Error]:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          message: `Falha ao iniciar API de simulação: ${err?.message || String(err)}`,
          name: err?.name || 'Error',
          code: err?.code || null,
        })
      );
    }
  }
}
