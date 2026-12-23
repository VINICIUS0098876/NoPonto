# NoPonto

Alarme baseado em geolocalização para transporte público — monitora a distância até o seu destino e dispara um alarme sonoro mesmo com o app minimizado ou a tela bloqueada.

![React Native](https://img.shields.io/badge/React%20Native-0.81-20232A?logo=react&logoColor=61DAFB&style=flat-square)
![Expo](https://img.shields.io/badge/Expo-SDK%2054-000020?logo=expo&logoColor=white&style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white&style=flat-square)
![Android](https://img.shields.io/badge/Android-3DDC84?logo=android&logoColor=white&style=flat-square)
![Status](https://img.shields.io/badge/status-v1.0%20%E2%80%A2%20Teste%20Fechado-F59E0B?style=flat-square)

## Sobre o projeto

Quem depende de ônibus, fretado, BRT ou trem de superfície em trajetos longos — especialmente à noite — corre o risco de cochilar e passar do ponto. O NoPonto resolve isso: o usuário escolhe um destino no mapa, define um raio de alerta e o app passa a monitorar a localização em segundo plano. Ao entrar no raio configurado, dispara um alarme sonoro e vibratório. Como depende do sinal de GPS, não funciona em metrô subterrâneo nem em túneis.

## Telas do aplicativo

<table>
  <tr>
    <td align="center">
      <img src="assets/screenshots/configurar-alarme.jpg" width="220" /><br />
      Configurar Alarme
    </td>
    <td align="center">
      <img src="assets/screenshots/alarme-disparado.jpg" width="220" /><br />
      Alarme Disparado
    </td>
    <td align="center">
      <img src="assets/screenshots/painel-destinos.jpg" width="220" /><br />
      Painel de Destinos
    </td>
  </tr>
</table>

## Funcionalidades principais

- **Monitoramento contínuo em segundo plano** via `expo-task-manager` e serviço de primeiro plano (foreground service) no Android — continua funcionando com o app minimizado ou a tela bloqueada.
- **Mapa vetorial nativo** com MapLibre e estilos do MapTiler (`streets-v2` / `streets-v2-dark`), tema claro/escuro automático (baseado no horário) ou manual, e ponto de localização nativo com movimento suave.
- **Busca de endereços** com debounce e seleção rápida tocando diretamente no mapa.
- **Alarmes configuráveis:** raio de alerta personalizável (chips rápidos de 300–1000m ou slider customizado, validado no intervalo de 100–5000m), som, vibração, toque personalizado e agendamento por dias da semana e horário.
- **Agendamento com restrição:** o alarme agendado depende de o Android não ter encerrado o app antes do horário. Se isso acontecer, ele vira apenas um lembrete. O caminho mais confiável é ativar o destino no início da viagem.
- **Armazenamento 100% local e offline-first** com `expo-sqlite` — o app funciona sem conexão, exceto para carregar os tiles do mapa e a busca de endereços.

## Arquitetura e segurança

O código é organizado separando a camada visual da lógica de negócio e dos serviços de baixo nível:

```
src/
├── theme/        # Tokens de design (cores, espaçamento, raios) para os modos claro e escuro
├── hooks/        # Estado e efeitos desacoplados da UI (GPS, destinos, tema)
├── config/       # Configuração do mapa (estilos e geocoding do MapTiler)
├── components/   # Camada de apresentação (mapa, modais, cards, telas de estado)
├── services/     # Integrações de baixo nível (SQLite, geolocalização, notificações, alarme)
└── utils/        # Validação de entrada, logging e cálculo de distância
```

Decisões de confiabilidade e segurança:

- **Desacoplamento entre UI e background:** a lógica de `TaskManager`, `AlarmService` e `NotificationService` roda isolada nos `services/`, consumida pelos hooks (`useGpsStatus`, `useDestinations`) sem acoplamento direto com os componentes visuais.
- **Queries SQLite 100% parametrizadas** em `StorageService.ts` — nenhuma interpolação de string nas queries.
- **Sanitização de entrada** (`utils/validation.ts`) aplicada em todo dado externo: título, raio, coordenadas e links de compartilhamento (deep link).
- **Mapa nativo sem WebView:** a renderização via MapLibre elimina a ponte JS↔HTML e a superfície de XSS do mapa anterior; a chave do MapTiler é lida num único módulo (`config/mapConfig.ts`), nunca hardcoded, com fallback amigável quando ausente.
- **Logs silenciados em produção:** `utils/logger.ts` só emite saída quando `__DEV__` é verdadeiro.
- **`allowBackup: false`** no manifesto Android, impedindo a extração do banco local via backup não criptografado do sistema.

## Como rodar localmente

### Pré-requisitos

- [Node.js](https://nodejs.org/) 18 ou superior (recomendado 20 LTS)
- [EAS CLI](https://docs.expo.dev/eas/) (`npm install -g eas-cli`)
- Um dispositivo Android físico ou emulador com um **dev-client** instalado — o app usa módulos nativos (`expo-location`, `expo-task-manager`, `expo-notifications`, `expo-av`, `expo-sqlite`) e não roda no Expo Go
- Uma chave gratuita do [MapTiler](https://www.maptiler.com/) para os tiles do mapa

### Passo a passo

1. Clone o repositório:

   ```bash
   git clone https://github.com/VINICIUS0098876/NoPonto.git
   cd NoPonto
   ```

2. Instale as dependências:

   ```bash
   npm install
   ```

3. Configure as variáveis de ambiente a partir do template:

   ```bash
   cp .env.example .env
   ```

   Edite `.env` e preencha `EXPO_PUBLIC_MAP_TILES_API_KEY` com sua chave do MapTiler.

4. Caso ainda não exista um dev-client instalado no aparelho/emulador, gere um:

   ```bash
   eas build -p android --profile development
   ```

5. Rode o app em modo desenvolvimento:

   ```bash
   npx expo start --dev-client
   ```

6. Para gerar um APK de teste (preview), via EAS:

   ```bash
   eas build -p android --profile preview
   ```

## Status do projeto

O NoPonto (v1.0) está em **Teste Fechado** na Google Play Store, só para Android, e ainda não está aberto ao público. Para participar, [entre na lista de testadores](https://forms.gle/X5RQG31zNLbHMQEq5).
