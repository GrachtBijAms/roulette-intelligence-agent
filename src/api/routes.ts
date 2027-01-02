import { Router } from 'express';
import { z } from 'zod';
import { NotFoundError, RouletteService, ValidationError } from '../services/rouletteService.js';
import { runRangeBacktest } from '../services/backtestService.js';
import { parseSpinImport } from '../services/spinImporter.js';
import { analyseWheelSectors } from '../services/sectorAnalysis.js';
import { analyseNeighbourPerformance, analyseSectorWalkForward } from '../services/neighbourPerformance.js';
import { analyseNumberTransitions } from '../services/transitionAnalysis.js';

const createSessionSchema = z.object({ name: z.string().trim().min(1).max(100) });
const addSpinsSchema = z.object({
  number: z.number().int().min(0).max(36).optional(),
  numbers: z.array(z.number().int().min(0).max(36)).min(1).max(500).optional(),
}).refine((value) => (value.number !== undefined) !== (value.numbers !== undefined), {
  message: 'Provide either "number" or "numbers", but not both.',
});

export function createApiRouter(service: RouletteService): Router {
  const router = Router();

  router.get('/health', (_req, res) => res.json({ status: 'ok', roulette: 'european', validNumbers: '0-36' }));

  router.post('/sessions', (req, res, next) => {
    try {
      const body = createSessionSchema.parse(req.body);
      res.status(201).json({ session: service.createSession(body.name) });
    } catch (error) { next(error); }
  });

  router.get('/sessions', (_req, res) => res.json({ sessions: service.listSessions() }));

  router.get('/sessions/:sessionId', (req, res, next) => {
    try { res.json({ session: service.getSession(req.params.sessionId) }); }
    catch (error) { next(error); }
  });

  router.post('/sessions/:sessionId/spins', (req, res, next) => {
    try {
      const body = addSpinsSchema.parse(req.body);
      const numbers = body.numbers ?? [body.number as number];
      const spins = service.addSpins(req.params.sessionId, numbers);
      res.status(201).json({ added: spins.length, spins });
    } catch (error) { next(error); }
  });

  router.delete('/sessions/:sessionId/spins/:spinId', (req, res, next) => {
    try {
      const spinId = Number(req.params.spinId);
      if (!Number.isSafeInteger(spinId) || spinId < 1) throw new ValidationError('Spin ID must be a positive integer.');
      service.deleteSpin(req.params.sessionId, spinId);
      res.status(204).send();
    } catch (error) { next(error); }
  });

  router.post('/sessions/:sessionId/undo', (req, res, next) => {
    try { res.json({ undone: service.undoLastSpin(req.params.sessionId) }); }
    catch (error) { next(error); }
  });

  router.post('/sessions/:sessionId/import', (req, res, next) => {
    try {
      const body = z.object({
        format: z.enum(['csv', 'json']),
        data: z.union([z.string(), z.array(z.unknown())]),
      }).parse(req.body);
      let numbers: number[];
      try {
        numbers = parseSpinImport(body.format, body.data);
      } catch (error) {
        throw new ValidationError(error instanceof Error ? error.message : 'Invalid import data.');
      }
      let imported = 0;
      for (let index = 0; index < numbers.length; index += 500) {
        const batch = numbers.slice(index, index + 500);
        service.addSpins(req.params.sessionId, batch);
        imported += batch.length;
      }
      res.status(201).json({ imported });
    } catch (error) { next(error); }
  });

  router.post('/sessions/:sessionId/backtest', (req, res, next) => {
    try {
      const body = z.object({
        rangeSize: z.number().int().min(1).max(37),
        minHistorySpins: z.number().int().min(1).optional(),
        rollingWindow: z.number().int().min(1).optional(),
      }).parse(req.body);
      const session = service.getSession(req.params.sessionId);
      const result = runRangeBacktest(session.spins.map((spin) => spin.number), body);
      res.json({ backtest: result });
    } catch (error) {
      if (error instanceof Error && !(error instanceof ValidationError) && !(error instanceof NotFoundError) && !(error instanceof z.ZodError)) {
        next(new ValidationError(error.message));
      } else next(error);
    }
  });

  router.get('/sessions/:sessionId/sectors', (req, res, next) => {
    try {
      const session = service.getSession(req.params.sessionId);
      const radius = req.query.radius === undefined ? 2 : Number(req.query.radius);
      res.json({ analysis: analyseWheelSectors(session.spins.map((spin) => spin.number), radius) });
    } catch (error) {
      if (error instanceof Error && !(error instanceof ValidationError) && !(error instanceof NotFoundError)) next(new ValidationError(error.message));
      else next(error);
    }
  });

  router.get('/sessions/:sessionId/neighbour-performance', (req, res, next) => {
    try {
      const session = service.getSession(req.params.sessionId);
      const numbers = session.spins.map((spin) => spin.number);
      res.json({ analysis: analyseNeighbourPerformance(numbers), sectorWindows: analyseSectorWalkForward(numbers) });
    } catch (error) { next(error); }
  });

  router.get('/sessions/:sessionId/transitions/:number', (req, res, next) => {
    try {
      const session = service.getSession(req.params.sessionId);
      const number = Number(req.params.number);
      const rangeSize = req.query.rangeSize === undefined ? 5 : Number(req.query.rangeSize);
      res.json({ analysis: analyseNumberTransitions(session.spins.map((spin) => spin.number), number, rangeSize) });
    } catch (error) {
      if (error instanceof Error && !(error instanceof ValidationError) && !(error instanceof NotFoundError)) next(new ValidationError(error.message));
      else next(error);
    }
  });

  router.get('/sessions/:sessionId/stats', (req, res, next) => {
    try { res.json({ stats: service.getSessionStats(req.params.sessionId) }); }
    catch (error) { next(error); }
  });

  return router;
}

export function errorHandler(error: unknown, _req: import('express').Request, res: import('express').Response, _next: import('express').NextFunction): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: 'Validation failed', details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })) });
    return;
  }
  if (error instanceof ValidationError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof NotFoundError) {
    res.status(404).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Internal server error.' });
}
