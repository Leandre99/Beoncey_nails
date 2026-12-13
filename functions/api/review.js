// POST /api/review — une cliente laisse un avis (validé ensuite par la gérante).
import { route } from '../_lib/db.js';
export const onRequestPost = route('review');
