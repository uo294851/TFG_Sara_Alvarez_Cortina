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
  "id": "e-nodeA-nodeB",
  "source": "node-input",
  "target": "node-decision",
  "sourceHandle": "output",
  "targetHandle": "input"
}
```

Notas:
- `id`: único, suele incorporar `source` y `target`.
- `source`: `id` del nodo origen.
- `target`: `id` del nodo destino.
- `sourceHandle` / `targetHandle`: pueden variar según el tipo de nodo; si no se conoce, omitirlos o usar valores del ejemplo real.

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
  "graphId": "otro-grafo.json"
}
```
- Comportamiento: evalúa un subgrafo (local o en GitHub) según `source` y `graphId`.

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
## Chat IA (Claude)

El frontend envía mensajes y, opcionalmente, el grafo actual:

```json
{
  "messages": [{ "role": "user", "content": "..." }],
  "graph": { "nodes": [...], "edges": [...] }
}
```

Si la IA modifica el grafo debe **devolver el JSON completo** actualizado.

## Reglas útiles para la IA

- Responder en español, claro y conciso.
- No inventar nodos desconocidos.
- Si se devuelve un grafo, debe ser JSON válido con `nodes` y `edges`.
- Mantener IDs cuando sea posible.
