#!/bin/bash
# Kör alla Maestro-testflöden i sekvens.
# Kräver: Maestro installerat, appen byggd och startad i simulator.
#
# Första gången:
#   curl -Ls "https://get.maestro.mobile.dev" | bash
#   npx expo run:ios
#
# Sedan (varje gång):
#   export TEST_EMAIL="din@email.com"
#   export TEST_PASSWORD="dittlösenord"
#   bash maestro/run_all.sh

set -e

DIR="$(cd "$(dirname "$0")" && pwd)"

if [ -z "$TEST_EMAIL" ] || [ -z "$TEST_PASSWORD" ]; then
  echo "Sätt TEST_EMAIL och TEST_PASSWORD innan du kör:"
  echo "  export TEST_EMAIL='din@email.com'"
  echo "  export TEST_PASSWORD='dittlösenord'"
  exit 1
fi

echo "▶ 00 Login"
maestro test "$DIR/00_login.yaml" --env TEST_EMAIL="$TEST_EMAIL" --env TEST_PASSWORD="$TEST_PASSWORD"

echo "▶ 01 Tab-navigation"
maestro test "$DIR/01_tabs.yaml"

echo "▶ 02 BodyMap"
maestro test "$DIR/02_body_map.yaml"

echo "▶ 03 Scanner"
maestro test "$DIR/03_scanner.yaml"

echo "▶ 04 BioAge"
maestro test "$DIR/04_bio_age.yaml"

echo "▶ 05 Profil + Juridik"
maestro test "$DIR/05_profile_legal.yaml"

echo "▶ 06 Compare"
maestro test "$DIR/06_compare.yaml"

echo ""
echo "✓ Alla flöden klara"
