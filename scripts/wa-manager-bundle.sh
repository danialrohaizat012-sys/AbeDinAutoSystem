#!/bin/sh
# Bina fail deploy wa-manager: index.ts + kenal.ts + grup.ts digabung & dikecilkan (ai-teks.ts kekal fail berasingan).
# Sebab: alat deploy mengehadkan saiz fail yang dihantar; sumber sebenar kekal dalam supabase/functions/wa-manager/.
# Guna: sh scripts/wa-manager-bundle.sh  ->  .deploy/wa-manager/index.ts (deploy bersama supabase/functions/wa-manager/ai-teks.ts)
set -e
cd "$(dirname "$0")/.."
mkdir -p .deploy/wa-manager
npx -y esbuild@0.24 supabase/functions/wa-manager/index.ts --bundle --minify --format=esm --platform=neutral --charset=utf8 \
  --external:'https://*' --external:'npm:*' --external:'jsr:*' --external:./ai-teks.ts \
  --banner:js="// BUNDLE wa-manager (index.ts+kenal.ts+grup.ts) dibina oleh scripts/wa-manager-bundle.sh daripada commit $(git rev-parse --short HEAD). Sumber: supabase/functions/wa-manager/" \
  --outfile=.deploy/wa-manager/index.ts
