# Laboratorio de estrategias BTC: alertas por Telegram

Modo simulación: nada de esto opera dinero real ni es consejo financiero.

- `index.html`: el tablero con las 56 estrategias (abrilo en el navegador).
- `alertas.mjs`: cada hora revisa el top 10 por % de acierto (velas de 1 hora) y avisa por Telegram cuando una estrategia cambia de señal.
- `.github/workflows/alertas.yml`: la tarea programada de GitHub Actions que corre el robot.
- `estado.json`: lo escribe el robot para recordar las señales anteriores y el chat de Telegram.

El token del bot va como secreto `TELEGRAM_TOKEN` en Settings → Secrets and variables → Actions. Para recibir alertas en otro chat, escribile al bot desde ese chat.
