# 🚍 Alarme de Ponto (Bus Alarm)

**Nunca mais perca o seu ponto!**  
Um app mobile nativo que garante seu descanso no ônibus sem o risco de passar do local de destino. Ideal para quem estuda ou trabalha até tarde e quer dormir tranquilo no trajeto.

[![React Native](https://img.shields.io/badge/React%20Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)](https://expo.dev/)
[![Google Maps](https://img.shields.io/badge/Maps-Google%20Maps-blue?style=for-the-badge&logo=googlemaps&logoColor=white)](https://github.com/react-native-maps/react-native-maps)
[![MIT License](https://img.shields.io/badge/license-MIT-green.svg?style=for-the-badge)](LICENSE)

---

## O Problema vs. A Solução 🚦

**O Problema:**  
Muitos profissionais e estudantes recorrem ao transporte público em horários noturnos e, pelo cansaço, acabam dormindo e perdendo o ponto de descida — o que pode causar atrasos, riscos à segurança ou simplesmente mais tempo no trajeto.

**A Solução:**  
O “Alarme de Ponto” permite que o usuário:
- Selecione um destino no mapa,
- Defina um raio de alerta (ex: 500 metros),
- Ative um alarme inteligente que monitora a localização mesmo em segundo plano.
Quando o usuário entra no raio definido, o app toca um alarme sonoro e vibra, garantindo que acorde a tempo!  
*(Funciona mesmo com a tela bloqueada ou o celular no bolso!)*

---

## Features Principais ✨

- **📍 Seleção Intuitiva no Mapa:** Escolha rápida e fácil do destino com integração ao Google Maps.
- **🔔 Alarme Inteligente:** Disparo automático ao entrar no raio pré-configurado, com áudio e vibração.
- **⚡️ Rastreamento em Background:** Monitoramento contínuo com uso eficiente de bateria.
- **🎨 UX Diferenciada:**
  - **Bottom Sheet Animado:** Painel retrátil feito do zero com animações suaves para expandir/minimizar o mapa.
  - **Dark Mode Dinâmico:** O app detecta o horário do sistema (entre 18h e 06h) e ativa automaticamente o modo noturno, protegendo a visão em ambientes escuros.
  - **Keyboard Handling:** Campos nunca ficam escondidos graças ao KeyboardAvoidingView.
  - **Microinterações e Retorno Tátil:** Uso de Haptics em switches e sliders e estados vazios bem comunicados visivelmente.
- **🗂 Histórico Offline:** Salve e acesse destinos favoritos e configurações, mesmo sem internet.

<div align="center">
  [ Imagens ou GIFs do App em funcionamento ]  
  [ ]
</div>

---

## Tecnologias Utilizadas

- **Frontend:**  
  - [React Native](https://reactnative.dev/) (com [Expo](https://expo.dev/))
- **Mapas:**  
  - [react-native-maps](https://github.com/react-native-maps/react-native-maps) (Google Maps)
- **Rastreamento e Background:**  
  - [expo-location](https://docs.expo.dev/versions/latest/sdk/location/)
  - [expo-task-manager](https://docs.expo.dev/versions/latest/sdk/task-manager/)
- **Banco de Dados Local:**  
  - [expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- **Áudio e Tato:**  
  - [expo-av](https://docs.expo.dev/versions/latest/sdk/av/)
  - [expo-haptics](https://docs.expo.dev/versions/latest/sdk/haptics/)
- **UI Enhancements:**  
  - API Animated do React Native
  - KeyboardAvoidingView

---

## Desafios Técnicos Superados 🛠️

- **Rastreamento GPS em Background (Android 13+):**  
  Com as novas restrições de privacidade e gerenciamento de energia a partir do Android 13, manter o rastreamento contínuo em segundo plano exigiu configuração detalhada de permissões, uso do `expo-task-manager` e adaptações para lidar com o gerenciamento agressivo de processos do sistema.

- **Painéis e Animações Customizadas na UI:**  
  Implementar um bottom sheet animado sem dependências externas exigiu domínio da `Animated API` do React Native, além de múltiplos testes para garantir performance fluida em diferentes dispositivos.

---

## Como rodar o projeto localmente 🚀

<details>
<summary><b>Passo a Passo</b></summary>

1. **Clone este repositório:**
   ```bash
   git clone https://github.com/VINICIUS0098876/BusAlert.git
   cd BusAlert
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   # ou
   yarn
   ```

3. **Instale o Expo CLI (caso não tenha):**
   ```bash
   npm install -g expo-cli
   ```

4. **Configure e adicione as permissões necessárias nos dispositivos Android/iOS.**  
   Veja a documentação do [expo-location](https://docs.expo.dev/versions/latest/sdk/location/) para ajustes completos.

5. **Inicie o app:**
   ```bash
   expo start
   ```

6. **Abra no seu dispositivo via Expo Go**  
   Escaneie o QR code que aparecerá no terminal ou painel web.

🔒 **Nota:** Para funcionamento ideal do rastreamento em 2º plano, conceda todas as permissões de localização e desative otimizações de bateria para o app nas configurações do Android.

</details>

---

## Licença

Distribuído sob a licença MIT. Veja [LICENSE](LICENSE) para mais detalhes.

---

<div align="center">
  <i>Desenvolvido com foco total em Experiência do Usuário e robustez arquitetural.<br>
  Feito por Vinicius Guimarães Roberto</i>
</div>
