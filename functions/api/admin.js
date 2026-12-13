// POST /api/admin — espace gérante (protégé par ADMIN_PASSWORD).
import { route } from '../_lib/db.js';
export const onRequestPost = route('admin', { admin: true });
