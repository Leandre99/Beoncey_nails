// POST /api/book — réservation d'un créneau par une cliente.
import { route } from '../_lib/db.js';
export const onRequestPost = route('book');
