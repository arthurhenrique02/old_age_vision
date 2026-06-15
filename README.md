# Cognitive Companion

Aplicativo móvel assistivo para idosos com Comprometimento Cognitivo Leve (CCL).

**Autores:** João Victor de Abrantes Cavalcanti Trajano (RGM: 31342345) · Arthur Henrique Lima Nascimento de Oliveira (RGM: 31749755)

## Visão geral

Arquitetura híbrida e 100% gratuita:

- **Mobile (Expo/React Native + TypeScript):** offline-first; visão computacional on-device via Google ML Kit
- **Backend (FastAPI + Python):** hexagonal; inteligência contextual via modelos abertos (Hugging Face — Qwen2.5, Llama 3.x)
- **Banco de dados:** PostgreSQL (backend) + SQLite (dispositivo)

Nenhum modelo de IA pago é utilizado. Credenciais de IA (ex.: `HF_TOKEN`) vivem exclusivamente no backend.

## Estrutura

```
projeto_interdisciplinar/
├── mobile/          # App Expo (React Native + TypeScript)
│   └── src/
│       ├── screens/
│       ├── components/
│       ├── services/
│       ├── store/
│       ├── hooks/
│       ├── navigation/
│       ├── theme/
│       └── types/
├── backend/         # API FastAPI (arquitetura hexagonal)
│   ├── app/
│   │   ├── domain/        # Entidades, portas e casos de uso
│   │   ├── adapters/      # Repositórios, IA, push
│   │   ├── api/           # Routers, middlewares
│   │   └── core/          # Config, segredos
│   ├── migrations/        # Alembic
│   └── tests/
├── docker-compose.yml
├── .env.example
└── prompt.json      # Prompt-mestre do projeto
```

## Pré-requisitos

- Node.js 20+ e npm
- Python 3.11+
- Docker + Docker Compose
- Expo CLI (`npm install -g expo-cli`)

## Início rápido

### Backend

```bash
cd backend
cp ../.env.example .env   # preencher variáveis
docker compose up -d      # sobe Postgres (+ Ollama opcional)
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

### Mobile

```bash
cd mobile
npm install
npx expo start
```

## Requisitos principais

| ID    | Épico                          | Prioridade |
|-------|-------------------------------|-----------|
| RF01  | Reconhecimento de objetos     | Alta      |
| RF02  | Lembretes                     | Média     |
| RF03  | OCR de texto                  | Alta      |
| RF04  | Detecção de anomalias/queda   | Alta      |
| RF05  | Login / Autenticação          | Alta      |
| RF06  | Assistente IA (HF)            | Alta      |
| RNF01 | Design acessível (WCAG 2.1)   | Média     |
| RNF02 | Resposta < 3s (streaming)     | Alta      |
| RNF03 | Operação offline              | Alta      |

## Referências

- Protótipo Figma: <https://valley-owl-76770579.figma.site/>
- Modelos abertos: Hugging Face (Qwen2.5-7B-Instruct, Llama 3.x, Mistral, Gemma 2)
- Google ML Kit (OCR, object detection, pose detection)
