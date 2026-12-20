const express = require('express');
const cors = require('cors');
const { createSimulationRouter } = require('../backend/src/simulation/simulationRouter.js');

const app = express();

app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

const simulationRouter = createSimulationRouter();

// Garante compatibilidade caso algum rewrite remova o prefixo /api
app.use((req, _res, next) => {
  if (!req.url.startsWith('/api')) {
    req.url = req.url === '/' ? '/api' : `/api${req.url}`;
  }
  next();
});

app.use('/api', simulationRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'Rota da API de simulação não encontrada.' });
});

module.exports = app;
