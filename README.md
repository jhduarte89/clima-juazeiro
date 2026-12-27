# Clima Juazeiro

Aplicativo Android sobre o tempo, os alertas meteorológicos (OMS/INMET/CPTEC-INPE/CAMS) e a dengue em Juazeiro, Bahia. Projeto independente.

## Download

Baixe o [APK da versão 2.5.0](https://raw.githubusercontent.com/jhduarte89/clima-juazeiro/v2.5.0/downloads/v2.5.0/Clima-Juazeiro-v2.5.0-Dengue.apk) ou veja as [versões publicadas](https://github.com/jhduarte89/clima-juazeiro/releases). No celular, abra o arquivo e confirme a instalação pelo Android.

> **Atualização:** quem já instalou a versão **2.4.2** pode atualizar diretamente pelo botão **Atualizar aplicativo** (no topo ou na aba **Sobre**). Quem ainda usa a edição 2.3/2.4.0/2.4.1 precisa desinstalar a versão anterior antes de instalar a 2.5.0 devido à troca do certificado de assinatura.

## Novidades da 2.5.0

- 7 paisagens ilustradas de Juazeiro (Orla, Ilha do Fogo, Vaporzinho Saldanha, Ilha do Rodeadouro, Casa de João Gilberto, Paço Municipal e Praia do Rodeadouro) com rotação automática a cada abertura e a cada 10 segundos.
- Iluminação atmosférica dinâmica conforme o turno (**Manhã**, **Tarde** e **Noite**) e condição do tempo.

## Código-fonte

O código-fonte Android e web (HTML/CSS/JS) do aplicativo está em [`app/`](app/). Para compilar localmente com o Android SDK 35 e JDK 17+, use `app/build_apk.ps1` informando seu keystore via parâmetros ou variáveis de ambiente (`CLIMA_KEYSTORE_PATH`, `CLIMA_KEYSTORE_PASS`).

## Dados

O painel de dengue exibe dados históricos agregados por bairro (Censo 2022 / SINAN). A análise de chuva (ERA5) é exploratória e os dados do painel não incluem registros individuais.
