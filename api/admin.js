// POST /api/admin — espace gérante (protégé par ADMIN_PASSWORD).
module.exports = require('./_lib/db').route('admin', { admin: true });
