#!/bin/bash
cd /home/claude/school-management-system-pro/backend && pkill -f "node server.js"; rm -rf /tmp/qa-db
export PGLITE_DIR=/tmp/qa-db JWT_SECRET=qa-secret JWT_REFRESH_SECRET=qa-refresh SUPERADMIN_EMAIL=owner@test.local SUPERADMIN_PASSWORD='Super@12345' ROOT_DOMAIN=aulensia.test.org LOGIN_ATTEMPTS_PER_WINDOW=400
node scripts/seedDemo.js >/dev/null 2>&1; (PORT=5001 nohup node server.js > /tmp/qa-server.log 2>&1 &); sleep 8; node /home/claude/postwork/qa/registrar-seed.js
