# Mem: aprender de los fallos

Mem busca cada día **reglas que explican los fallos recurrentes** de tu agente y las convierte en instrucciones cortas. Mem propone, una persona aprueba: nada llega al agente sin aprobación.

1. **Encuentra** el problema, con su frecuencia por versión de prompt y trazas de ejemplo.
2. **Redacta** una regla, con tu modelo de IA o a mano.
3. **Aprueba** y actívala en `dev`, `pre` o `pro`.
4. **Mide** si el fallo baja.

## En el dashboard {#learning-in-the-dashboard}

**Analytics › Learning** muestra los problemas encontrados, las reglas pendientes de revisión y las reglas que ya tienes.

- **Comprobar Mem** muestra lo que Mem necesita para aprender del agente en el periodo elegido: conversaciones, entorno, una señal de cómo terminó cada run (en la mitad o más), un análisis diario y un modelo de IA.
- En un problema, **Suggest a rule** redacta una con el modelo de IA de tu organización (Settings › AI model). Solo se envía el hallazgo (regla, recuentos, paso que falla y error), nunca una trace. No se guarda nada hasta que pulsas Save.
- Sin modelo de IA, **Write it myself** abre el mismo formulario, y **Draft it from your own code** muestra el código de `memtrace.mem` para ese problema.
- **Approve** pregunta dónde empieza la regla (`dev`, `pre` o `pro`). Puedes activar o desactivar cada entorno, pausarlos todos o retirar la regla. Editar el texto la devuelve a revisión y la desactiva.
- Un rate limit o un timeout no se arreglan con una regla, así que el problema ofrece en su lugar una alerta.

## ¿Está funcionando la regla? {#is-the-rule-working}

Para cada regla que procede de un problema detectado, MemTrace cuenta con qué frecuencia ocurre ese fallo en cada entorno antes y después de activar la regla.

- **Working**: ocurre como mucho la mitad de veces que antes.
- **Not working**: no baja tanto. Recibes un aviso en la campana; la regla sigue activa hasta que decidas.
- **Measuring**: menos de 30 conversaciones con la regla.
- **Not measured**: las reglas escritas a mano no tienen ningún fallo que contar.

«Antes» son los 30 días previos a activarla, o lo que se midió cuando se encontró el problema si hay muy pocas conversaciones. Volver a activarla o cambiar su texto reinicia la medición. Necesita `MEMTRACE_ENVIRONMENT` definida en tu agente.

## Desde tu código {#from-your-code}

El agente recibe las reglas con `lessons.get` y puedes redactarlas con tu propio modelo: consulta [Mem en la librería](/es/library/mem).
