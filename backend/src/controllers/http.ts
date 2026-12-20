import type { Request, Response } from 'express';

/** Standard success envelope: { success: true, data, meta }. */
export function sendSuccess(
  req: Request,
  res: Response,
  statusCode: number,
  data: unknown,
  meta: Record<string, unknown> = {},
): void {
  res.status(statusCode).json({
    success: true,
    data,
    meta: { requestId: req.requestId, ...meta },
  });
}

/** Send the result of an idempotent service call, marking replays. */
export function sendIdempotent(
  req: Request,
  res: Response,
  result: { statusCode: number; data: unknown; replayed: boolean },
  meta: Record<string, unknown> = {},
): void {
  if (result.replayed) {
    res.setHeader('Idempotent-Replayed', 'true');
  }
  sendSuccess(req, res, result.statusCode, result.data, {
    ...meta,
    ...(result.replayed ? { idempotentReplay: true } : {}),
  });
}
