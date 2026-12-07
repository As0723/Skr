#!/usr/bin/env bash
set -euo pipefail

QUERY="${*:-Python}"
echo "Vercel Knowledge Base search: ${QUERY}"
echo "----------------------------------------"
npx vercel@latest kb search "${QUERY}"
