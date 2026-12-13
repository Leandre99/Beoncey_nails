// GET /api/state — disponibilités + produits (aucune donnée personnelle).
import { route } from '../_lib/db.js';
export const onRequestGet = route('state');
