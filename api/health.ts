import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getWorkspaceHealth } from './_lib/db.js';

function applyHeaders(res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applyHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Método no permitido' });
    return;
  }

  try {
    const status = await getWorkspaceHealth();
    res.status(200).json(status);
  } catch {
    res.status(500).json({ ok: false, error: 'No se pudo verificar el servicio de base de datos' });
  }
}
