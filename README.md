# Clima Juazeiro

Aplicativo Android sobre o tempo, os alertas meteorológicos (OMS/INMET/CPTEC-INPE/CAMS) e a dengue em Juazeiro, Bahia. Projeto independente.

## Download

Baixe o [APK da versão 2.4.2](https://raw.githubusercontent.com/jhduarte89/clima-juazeiro/v2.4.2/downloads/v2.4.2/Clima-Juazeiro-v2.4.2-Dengue.apk) ou veja as [versões publicadas](https://github.com/jhduarte89/clima-juazeiro/releases). No celular, abra o arquivo e confirme a instalação pelo Android.

> **Nota de migração (v2.4.1 → v2.4.2):** a versão 2.4.2 passou a ser compilada de forma unificada a partir do código-fonte em `app/` com o keystore de lançamento do projeto. Quem já tinha a edição 2.3/2.4.0/2.4.1 instalada precisa **desinstalar a versão anterior antes de instalar a 2.4.2**. A partir da 2.4.2, toque no botão de atualização (ou na aba **Sobre**) e escolha **Atualizar aplicativo** para receber futuras versões automaticamente.

## Código-fonte

O código-fonte Android e web (HTML/CSS/JS) do aplicativo está em [`app/`](app/). Para compilar localmente com o Android SDK 35 e JDK 17+, use `app/build_apk.ps1` informando seu keystore via parâmetros ou variáveis de ambiente (`CLIMA_KEYSTORE_PATH`, `CLIMA_KEYSTORE_PASS`).

## Dados

O painel de dengue exibe dados históricos agregados por bairro (Censo 2022 / SINAN). A análise de chuva (ERA5) é exploratória e os dados do painel não incluem registros individuais.
