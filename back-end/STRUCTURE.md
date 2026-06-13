# Contexto GoRules (BRMS) para IA

Este backend forma parte de **GoRules**, un sistema BRMS compuesto por:

- **Frontend editor**: React + Vite + GoRules JDM Editor.
- **Backend**: FastAPI + zen-engine.

## Qué es un grafo en este proyecto

Un grafo es un JSON con dos listas:

- `nodes`: nodos del flujo.
- `edges`: conexiones entre nodos.

Formato base esperado:

```json
{
  "nodes": [],
  "edges": []
}
```

## Estructura de edges

Un edge conecta la salida de un nodo con la entrada de otro. Formato típico:

```json
{
      "id": "9ad44e72-175c-46d9-8a4e-107b2a6fc222",
      "sourceId": "777e6ff8-c2ae-4076-a473-8b469fdccfc8",
      "type": "edge",
      "targetId": "5a770c68-68e2-4c9e-ab99-e0fb7d48be92"
}
```

Notas:
- `id`: único
- `sourceId`: `id` del nodo origen.
- `targetId`: `id` del nodo destino.


## Estructura de nodos (incluyendo custom)

Todos los nodos son objetos dentro de `nodes`. Un nodo típico incluye:

```json
{
  "id": "node-1",
  "name": "Nombre visible",
  "type": "customNode",
  "position": { "x": 100, "y": 120 },
  "content": {
    "kind": "alerta",
    "config": { "factor": 2 }
  },
  "config": { "factor": 2 }
}
```

Notas:
- `type`: para nodos custom suele ser `"customNode"`.
- `content.kind`: identifica el tipo de nodo custom.
- `content.config`: configuración principal del nodo.
- `config`: a veces se duplica para compatibilidad; mantenla consistente con `content.config`.

### Nodos custom existentes (backend)

Estos nodos tienen lógica en el backend (`api.py` y `main.py`):

**1) alerta**
- `content.kind`: `"alerta"`
- `config` esperado:
```json
{ "factor": 2 }
```
- Comportamiento: multiplica valores numéricos de la entrada por `factor`.

**2) api**
- `content.kind`: `"api"`
- `config` esperado:
```json
{ "apiUrl": "https://example.com?param={valor}",
"method" : "POST" 
 }
```
- Comportamiento: hace un GET/PUT/POST o DELETE a `apiUrl` con sustitución de `{param}` desde el contexto.

**3) database**
- `content.kind`: `"database"`
- `config` esperado (campos principales):
```json
{
  "dbType": "postgres",
  "host": "${DB_HOST}",
  "port": "5432",
  "database": "${DB_NAME}",
  "username": "${DB_USER}",
  "password": "${DB_PASSWORD}",
  "ssl": false,
  "connectionString": "",
  "options": "",
  "query": "SELECT * FROM tabla WHERE id = {id}"
}
```
- Comportamiento: ejecuta SQL en Postgres/MySQL según configuración.

**4) decision**
- `content.kind`: `"decision"`
- `config` esperado (campos principales):
```json
{
  "source": "local",
  "graphId": "graph-1234567890",
  "graphName": "Nombre visible del grafo"
}
```
- `source`: `"local"` si el subgrafo está en el workspace del editor, `"github"` si está en GitHub.
- `graphId`: clave que identifica el subgrafo. Para grafos locales es el ID interno (p. ej. `"graph-1234"`); para GitHub es la ruta del archivo (p. ej. `"carpeta/regla.json"`).
- `graphName`: nombre visible mostrado en el nodo, solo informativo.
- Comportamiento: cuando se simula, el backend recibe el contenido del subgrafo en `subGraphs[graphId]` y lo evalúa con zen-engine pasando como entrada la salida del nodo anterior. El resultado del subgrafo se convierte en la salida de este nodo.
- Soporte anidado: un nodo decisión puede referenciar un subgrafo que a su vez contiene otros nodos decisión. El sistema los resuelve recursivamente y detecta referencias circulares.

**Cómo llega el subgrafo al backend durante simulación y chat IA:**

Antes de llamar a `/evaluate` o `/chat`, el frontend ejecuta `buildSubGraphs`, que recorre los nodos del grafo activo buscando nodos de tipo `decision`. Para cada uno:
- Si `source === "local"`: copia el grafo desde el workspace local.
- Si `source === "github"`: descarga el JSON desde GitHub vía `Service.importFile`.

El mapa resultante `{ [graphId]: graphContent }` se envía como campo `subGraphs` en el body de la petición.

En el endpoint `/chat`, los subgrafos se inyectan como contexto para que la IA comprenda el flujo completo, incluso cuando parte de la lógica reside en grafos referenciados.

### Nodos estándar

Para nodos estándar del editor que no estén listados aquí, se respeta el formato del JDM Editor.
Si la IA necesita crearlos, debe tomar un ejemplo existente como referencia.

#### functionNode (estándar)

Ejemplo de nodo `functionNode` con `content.source`, el código tiene que ir obligatoriamente ahí y usar el motor zen, siendo también obligatoria esta estructura import 
```
import zen from 'zen';
/** @type {Handler} **/
export const handler = async (input) => {
  return input;
};
:
```
Un ejemplo sería:
```json
{
  "type": "functionNode",
  "content": {
    "source": "/** @type {Handler} **/\\nexport const handler = async (input) => {\\n  return {\\n    ...input,\\n    account_number: input.account_number ? String(input.account_number).slice(0, 5) : input.account_number\\n  };\\n};\\n"
  },
  "id": "ba62fed0-c98b-4899-8f5a-b72ca7bee2d9",
  "name": "truncate_account_number",
  "position": {
    "x": 380,
    "y": 150
  }
}
```
### expressionNode (estándar)
Asigna valores a variables pudiendo crear nuevas o sustituir el de anteriores. 
`content` esperado (campos principales, ejemplo):
```json
"expressions": [
          {
            "id": "1dfb7b0f-21ef-45d6-8f3d-5153fc7dcdc8",
            "key": "cp_billing_normalizado",
            "value": "codigo_54"
          },
          {
            "id": "9d815df4-0bbc-4e4f-8216-628586ac77f9",
            "key": "segundo",
            "value": "45+segundo"
          }
        ],
        "passThrough": true,
        "inputField": null,
        "outputPath": null,
        "executionMode": "single"
  ```
  El `"passThrough": true` indica que todos los inputs anteriores se pasarán al siguiente nodo. Esto se puede especificar el los nodos expression y tabla de decisión, en los demás siempre se pasarán (como si `"passThrough"` fuera siempre  `true` )
## Chat IA (Claude)

El frontend envía mensajes, el grafo actual y los subgrafos asociados a nodos Decisión:

```json
{
  "messages": [{ "role": "user", "content": "..." }],
  "graph": { "nodes": [...], "edges": [...] },
  "subGraphs": {
    "graph-1234": { "nodes": [...], "edges": [...] },
    "carpeta/regla.json": { "nodes": [...], "edges": [...] }
  }
}
```

El backend inyecta como contexto, en este orden:
1. Los subgrafos referenciados por nodos Decisión (si los hay).
2. El grafo activo.
3. El contenido de `STRUCTURE.md`.
4. El historial de conversación.

### Reglas sobre qué devolver al modificar un grafo

**Caso 1 — modificar el grafo activo:**
Devuelve SOLO el JSON del grafo actualizado (solo `nodes` y `edges`):
```json
{ "nodes": [...], "edges": [...] }
```

**Caso 2 — modificar un subgrafo (el usuario pide cambios en un grafo referenciado por un nodo Decisión):**
Devuelve el JSON envuelto con `targetGraphId` igual al ID del subgrafo que aparece en el contexto:
```json
{ "targetGraphId": "graph-1234567890", "graph": { "nodes": [...], "edges": [...] } }
```

El ID exacto de cada subgrafo se indica en el contexto con el formato `--- Subgrafo ID: '<id>' ---`.
Nunca uses el nombre visible del grafo como targetGraphId; usa siempre el ID tal como aparece en ese encabezado.

Cuando el grafo contiene nodos Decisión, la IA tiene acceso al contenido real de esos subgrafos y puede razonar sobre el flujo completo de reglas, no solo sobre los nodos del grafo principal.
## Casos de prueba
Permite testear diferentes casos de prueba teniendo esta estructura:
```json
"_testCases": [
    {
      "id": "tc-1776848414344",
      "name": "Caso 1",
      "contextStr": "{\"tipo\": \"domestico\"\n, \"patas\":4\n}",
      "expectedStr": "{\"animal\":\"perro\"}"
    }
  ]
```
Donde `contextStr`son los inputs del grafo que se probarán y `expectedStr`los resultados de ejecución esperados.
Para la creación de los tests se deberá tener en cuenta que, en la mayoría de los casos (salvo especificar lo contrario en el `Passthrough`), los inputs aparecerán también en la salida.

## Reglas útiles para la IA

- Responder en español, claro y conciso.
- No inventar nodos desconocidos.
- Si se devuelve un grafo, debe ser JSON válido con `nodes` y `edges`.
- Mantener IDs cuando sea posible.
