import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { JourneyTransitionError } from '../services/journeyState';

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
    return;
  }

  if (err instanceof JourneyTransitionError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  const status = (err as { statusCode?: number }).statusCode || 500;
  if (status >= 500) {
    console.error('[API Error]', err);
  }
  res.status(status).json({
    error: err.message || 'Internal server error',
  });
}
