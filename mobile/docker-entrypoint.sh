#!/bin/sh
set -e

# O bind mount do código (./mobile:/app) pode mascarar o node_modules
# instalado durante o build da imagem. Reinstala sempre que necessário
# para garantir que o volume fique populado e em sincronia com o package.json.
if [ ! -f node_modules/.install-stamp ] || [ package.json -nt node_modules/.install-stamp ]; then
  echo "Instalando dependências do mobile..."
  npm install
  touch node_modules/.install-stamp
fi

exec "$@"
