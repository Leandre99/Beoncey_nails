// GET /api/state — disponibilités + produits (aucune donnée personnelle).
module.exports = require('./_lib/db').route('state', { method: 'GET' });
