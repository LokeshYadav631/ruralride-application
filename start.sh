#!/bin/sh
cd "$(dirname "$0")"
[ -f .env ] || cp .env.example .env
[ -f data/ruralride.db ] || node --disable-warning=ExperimentalWarning src/seed.js
echo "======================================================================"
echo "                 RuralRide Platform is Running!"
echo "======================================================================"
echo "  Passenger app : http://localhost:3000"
echo "  Driver app    : http://localhost:3000/driver"
echo "  Admin panel   : http://localhost:3000/admin"
echo "======================================================================"
node --disable-warning=ExperimentalWarning src/server.js
