import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error-handler.js';

const createSchema = z.object({
  patientName: z.string().trim().min(1).max(100),
  hospitalName: z.string().trim().min(1).max(150),
  hospitalCoordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  hospitalWardBed: z.string().trim().min(1).max(100),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  unitsNeeded: z.number().int().min(1).max(10),
  urgency: z.enum(['IMMEDIATE_2HR', 'WITHIN_TODAY']),
}).strict();

export function createRequestRoutes({ requestService, authenticate }) {
  const router = Router();
  router.use(authenticate);
  router.post('/', asyncHandler(async (req, res) => {
    const request = await requestService.create(req.userId, createSchema.parse(req.body));
    res.status(201).json({ success: true, request });
  }));
  router.get('/mine', asyncHandler(async (req, res) => res.json({ success: true, requests: await requestService.list(req.userId) })));
  router.get('/:id', asyncHandler(async (req, res) => res.json({ success: true, request: await requestService.get(req.userId, req.params.id) })));
  return router;
}
