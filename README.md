# Laboratorio de estrategias BTC: alertas por Telegram

Modo simulación: nada de esto opera dinero real ni es consejo financiero.

- `index.html`: el tablero con las 56 estrategias (abrilo en el navegador).
- `alertas.mjs`: cada hora revisa el top 10 por % de acierto (velas de 1 hora) y avisa por Telegram cuando una estrategia cambia de señal.
- `.github/workflows/alertas.yml`: la tarea programada de GitHub Actions que corre el robot.
- `estado.json`: lo escribe el robot para recordar las señales anteriores y el chat de Telegram.

El token del bot va como secreto `TELEGRAM_TOKEN` en Settings → Secrets and variables → Actions. Para recibir alertas en otro chat, escribile al bot desde ese chat.
- `coincidencia.mjs`: avisa cuando coinciden en la misma dirección las 3 mejores, 2 de las 3 mejores o 2 o más de las 5 mejores (velas de 15 min, stop 4 ATR, objetivo 1 ATR). No repite el aviso de las mismas operaciones.
- `oro.mjs` y `oro-motor.mjs`: avisos de oro en SIMULACIÓN (Unger, Keltner y Perdices, velas de 1 hora, x5, stop 2%, objetivo 4%, máximo 48 h de mercado). Corre en la misma tarea, después de Bitcoin. `oro.json` guarda las operaciones abiertas y la cuenta hasta 50. Para verlo sin enviar nada: tarea «Consulta de estrategia» con la palabra `oro`.
