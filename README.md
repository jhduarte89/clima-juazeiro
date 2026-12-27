# Clima Juazeiro

Aplicativo Android sobre o tempo, os alertas meteorológicos (OMS/INMET/CPTEC-INPE/CAMS) e a dengue em Juazeiro, Bahia. Projeto independente.

## Download

Baixe o [APK da versão 2.5.1](https://raw.githubusercontent.com/jhduarte89/clima-juazeiro/v2.5.1/downloads/v2.5.1/Clima-Juazeiro-v2.5.1-Dengue.apk) ou veja as [versões publicadas](https://github.com/jhduarte89/clima-juazeiro/releases). No celular, abra o arquivo e confirme a instalação pelo Android.

> **Atualização:** quem já instalou a versão **2.4.2** ou **2.5.0** pode atualizar diretamente pelo botão **Atualizar aplicativo** (no topo ou na aba **Sobre**). Quem ainda usa a edição 2.3/2.4.0/2.4.1 precisa desinstalar a versão anterior antes de instalar a 2.5.1 devido à troca do certificado de assinatura.

## Novidades da 2.5.1

- 7 paisagens ilustradas de Juazeiro com enquadramento mais amplo, rotação automática e iluminação dinâmica por turno (**Manhã**, **Tarde** e **Noite**).
- Card de alertas OMS mais compacto e layout responsivo sem sobreposição mesmo em celulares com fonte do sistema ampliada.

## Código-fonte

O código-fonte Android e web (HTML/CSS/JS) do aplicativo está em [`app/`](app/). Para compilar localmente com o Android SDK 35 e JDK 17+, use `app/build_apk.ps1` informando seu keystore via parâmetros ou variáveis de ambiente (`CLIMA_KEYSTORE_PATH`, `CLIMA_KEYSTORE_PASS`).

## Dados

O painel de dengue exibe dados históricos agregados por bairro (Censo 2022 / SINAN). A análise de chuva (ERA5) é exploratória e os dados do painel não incluem registros individuais.
