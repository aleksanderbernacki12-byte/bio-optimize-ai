#!/bin/bash
# Kör typkontroll innan Claude rapporterar klart
# Placera i: .claude/hooks/typecheck.sh

echo "🔍 Kör typkontroll..."

npx tsc --noEmit 2>&1

if [ $? -ne 0 ]; then
  echo ""
  echo "❌ Typkontroll misslyckades — åtgärda felen ovan innan du fortsätter."
  exit 1
fi

echo "✅ Typkontroll OK"
exit 0
