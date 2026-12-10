import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getWorkspaceState,
  resetWorkspaceState,
  saveWorkspaceState
} from './_lib/db.js';

const MAX_PAYLOAD_BYTES = 256 * 1024;

function applyCors(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
}

function isValidStateShape(candidate: unknown): candidate is Record<string, unknown> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
  const obj = candidate as Record<string, unknown>;
  return (
    Array.isArray(obj.orders) &&
    Array.isArray(obj.drivers) &&
    Array.isArray(obj.vehicles)
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyCors(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  try {
    if (req.method === 'GET') {
      const snapshot = await getWorkspaceState();
      const trackParam = typeof req.query.track === 'string' ? req.query.track.trim().toUpperCase() : '';

      if (trackParam) {
        const orders = (snapshot.state.orders as Array<Record<string, unknown>>) || [];
        const drivers = (snapshot.state.drivers as Array<Record<string, unknown>>) || [];
        const vehicles = (snapshot.state.vehicles as Array<Record<string, unknown>>) || [];
        const matchedOrder =
          orders.find(
            (o) =>
              String(o.trackingCode || '').toUpperCase() === trackParam ||
              `LT-${String(o.id || '')}` === trackParam ||
              String(o.id || '') === trackParam
          ) || null;
        const matchedDriver = matchedOrder
          ? drivers.find((d) => d.id === matchedOrder.driver) || null
          : null;
        const matchedVehicle = matchedOrder
          ? vehicles.find((v) => v.id === matchedOrder.vehicle) || null
          : null;

        res.status(200).json({
          ok: true,
          order: matchedOrder,
          driver: matchedDriver,
          vehicle: matchedVehicle,
          revision: snapshot.revision,
          updatedAt: snapshot.updatedAt,
          storage: snapshot.storage
        });
        return;
      }

      res.status(200).json({
        ok: true,
        state: snapshot.state,
        revision: snapshot.revision,
        updatedAt: snapshot.updatedAt,
        storage: snapshot.storage
      });
      return;
    }

    if (req.method === 'PUT') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const nextState = body && typeof body === 'object' && 'state' in body ? body.state : body;

      if (!isValidStateShape(nextState)) {
        res.status(400).json({ ok: false, error: 'Formato de estado inválido' });
        return;
      }

      const byteSize = Buffer.byteLength(JSON.stringify(nextState), 'utf8');
      if (byteSize > MAX_PAYLOAD_BYTES) {
        res.status(413).json({ ok: false, error: 'El paquete de estado excede el límite permitido (256 KB)' });
        return;
      }

      const action =
        typeof body?.action === 'string' && body.action.trim() ? body.action.trim() : 'sync';
      const summary =
        typeof body?.summary === 'string' && body.summary.trim()
          ? body.summary.trim()
          : 'Actualización de operación desde cliente';

      const saved = await saveWorkspaceState(nextState, action, summary);
      res.status(200).json({
        ok: true,
        revision: saved.revision,
        updatedAt: saved.updatedAt,
        storage: saved.storage
      });
      return;
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (body?.action === 'reset') {
        const reset = await resetWorkspaceState();
        res.status(200).json({
          ok: true,
          state: reset.state,
          revision: reset.revision,
          updatedAt: reset.updatedAt,
          storage: reset.storage
        });
        return;
      }
      res.status(400).json({ ok: false, error: 'Acción POST no soportada' });
      return;
    }

    res.status(405).json({ ok: false, error: 'Método no permitido' });
  } catch {
    res.status(500).json({ ok: false, error: 'No se pudo procesar la operación de sincronización' });
  }
}
