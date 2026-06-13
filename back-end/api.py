import os
from decimal import Decimal
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import zen
import json
import httpx
import sqlite3
import traceback
import re
from pathlib import Path
import psycopg2
from psycopg2.extras import RealDictCursor
import mysql.connector
from urllib.parse import urlparse
import concurrent.futures
SUBGRAPH_EXECUTOR = concurrent.futures.ThreadPoolExecutor(max_workers=2)
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)
_ENV_VAR_RE = re.compile(r'^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$')

SYSTEM_PROMPT = (
    "Eres el asistente del panel IA de GoRules, un BRMS con editor visual que genera reglas de negocio en JSON para su ejecucion en un motor de reglas en Python"
    "y backend , quien tiene también un simulador. Ayuda con grafos de decision, import/export a GitHub," 
    "simulacion via /evaluate y configuracion de nodos."
)


_STRUCTURE_PATH = Path(__file__).resolve().parent / "STRUCTURE.md"
try:
    STRUCTURE_CONTEXT = _STRUCTURE_PATH.read_text(encoding="utf-8").strip()
    if STRUCTURE_CONTEXT:
        print(f"[structure] STRUCTURE.md cargado, longitud: {len(STRUCTURE_CONTEXT)}")
    else:
        print("[structure] STRUCTURE.md vacio")
except Exception:
    STRUCTURE_CONTEXT = ""
    print("[structure] STRUCTURE.md no pudo leerse")

def _resolve_env(value: str, field_name: str = "campo") -> str:
    """Para campos sensibles (usuario, contraseña): obliga a usar ${VAR} o vacío."""
    if not value:
        return value
    m = _ENV_VAR_RE.match(value)
    if m:
        var_name = m.group(1)
        resolved = os.environ.get(var_name)
        if resolved is None:
            raise ValueError(f"Variable de entorno '{var_name}' no está definida (campo: {field_name})")
        return resolved
    raise ValueError(f"El campo '{field_name}' debe usar el formato ${{VARIABLE}} (ej: ${{DB_PASSWORD}})")

def _resolve_env_optional(value: str, field_name: str = "campo") -> str:
    """Para campos no sensibles: resuelve ${VAR} si sigue el patrón, si no devuelve el valor tal cual."""
    if not value:
        return value
    m = _ENV_VAR_RE.match(value)
    if m:
        var_name = m.group(1)
        resolved = os.environ.get(var_name)
        if resolved is None:
            raise ValueError(f"Variable de entorno '{var_name}' no está definida (campo: {field_name})")
        return resolved
    return value

def json_serializable(data):
    if isinstance(data, list):
        return [json_serializable(item) for item in data]
    if isinstance(data, dict):
        return {k: json_serializable(v) for k, v in data.items()}
    if isinstance(data, Decimal):
        return float(data)
    return data

def _attach_input(output, input_data):
    if output is None:
        output = {}
    if isinstance(output, dict):
        merged = {}
        merged.update(input_data)
        merged.update(output)
        return merged
    merged = {}
    merged.update(input_data)
    merged["data"] = output
    return merged

def _normalize_anthropic_messages(messages):
    normalized = []
    if not isinstance(messages, list):
        return normalized
    for msg in messages:
        if not isinstance(msg, dict):
            continue
        role = msg.get("role")
        content = msg.get("content") or msg.get("text")
        if not content:
            continue
        if role not in ("user", "assistant"):
            role = "user"
        normalized.append({"role": role, "content": content})
    return normalized

def _try_parse_graph(text):
    if not isinstance(text, str) or not text.strip():
        return None
    candidate = text.strip()
    try:
        parsed = json.loads(candidate)
    except Exception:
        # Intentar extraer el primer bloque JSON
        start = candidate.find("{")
        end = candidate.rfind("}")
        if start == -1 or end == -1 or end <= start:
            return None
        snippet = candidate[start:end + 1]
        try:
            parsed = json.loads(snippet)
        except Exception:
            return None
    if isinstance(parsed, dict) and "nodes" in parsed and "edges" in parsed:
        return parsed
    return None

@app.post("/chat")
async def chat(body: dict):
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    auth_token = os.environ.get("ANTHROPIC_AUTH_TOKEN")
    if not api_key and not auth_token:
        print("[chat] ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN no presente en el entorno")
        raise HTTPException(status_code=500, detail="ANTHROPIC_API_KEY o ANTHROPIC_AUTH_TOKEN no configurada")

    base_url = (os.environ.get("ANTHROPIC_BASE_URL") or "https://api.anthropic.com").rstrip("/")
    model = (
        os.environ.get("ANTHROPIC_MODEL")
        or os.environ.get("ANTHROPIC_DEFAULT_SONNET_MODEL")
        or "claude-sonnet-4-6"
    )
    try:
        max_tokens = int(os.environ.get("ANTHROPIC_MAX_TOKENS", "4096"))
    except ValueError:
        max_tokens = 4096

    messages = _normalize_anthropic_messages(body.get("messages", []))
    if not messages:
        raise HTTPException(status_code=400, detail="messages requerido")

    if STRUCTURE_CONTEXT:
        print("[chat] contexto STRUCTURE inyectado")
        messages = [{
            "role": "user",
            "content": f"Contexto del proyecto (STRUCTURE.md):\n\n{STRUCTURE_CONTEXT}",
        }] + messages

    graph = body.get("graph")
    if isinstance(graph, dict):
        graph_context = json.dumps(graph, ensure_ascii=False)
        context_message = {
            "role": "user",
            "content": (
                "Contexto: este es el JSON del grafo actual en el editor. "
                "Si debes modificarlo, devuelve SOLO el JSON completo actualizado (sin texto extra).\n\n"
                f"{graph_context}"
            ),
        }
        messages = [context_message] + messages

    payload = {
        "model": model,
        "max_tokens": max_tokens,
        "system": SYSTEM_PROMPT,
        "messages": messages,
    }

    headers = {
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
    }
    if api_key:
        headers["x-api-key"] = api_key
    if auth_token:
        headers["authorization"] = f"Bearer {auth_token}"

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{base_url}/v1/messages",
                headers=headers,
                json=payload,
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Error conectando con Anthropic: {exc}") from exc

    if response.status_code >= 400:
        print(f"[chat] Anthropic error status={response.status_code}")
        raise HTTPException(status_code=response.status_code, detail=response.text)

    data = response.json()
    text_blocks = [b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"]
    text = "".join(text_blocks).strip()
    graph_out = _try_parse_graph(text)
    if graph_out is not None:
        return {"text": "Grafo actualizado", "graph": graph_out}
    return {"text": text}

@app.post("/evaluate")
def evaluate(body: dict):
    try:
        graph = body.get("graph", {})
        context = body.get("context", {})

        graph_with_type = {
            "contentType": "application/vnd.gorules.decision",
            "nodes": graph.get("nodes", []),
            "edges": graph.get("edges", []),
        }
        content = zen.ZenDecisionContent(json.dumps(graph_with_type))

        # Captura input/output de cada nodo custom durante la evaluación
        custom_traces = {}

        def _resolve_subgraph_key(sub_graphs, raw_key):
            if not raw_key:
                return None
            key = str(raw_key).strip()
            candidates = [key]

            # Si viene con el formato de display "carpeta / archivo"
            if " / " in key:
                candidates.append(key.replace(" / ", "/"))

            # Si falta la extension .json, probamos a agregarla
            if not key.endswith(".json"):
                candidates.append(f"{key}.json")
                if " / " in key:
                    candidates.append(f"{key.replace(' / ', '/')}.json")

            for candidate in candidates:
                if candidate in sub_graphs:
                    return candidate

            return None

        def _coerce_graph_payload(graph_payload):
            if isinstance(graph_payload, str):
                try:
                    return json.loads(graph_payload)
                except Exception:
                    return None
            if isinstance(graph_payload, dict):
                return graph_payload
            return None

        def custom_handler(req):
            node = req.node
            node_id = node.get("id")
            input_data = dict(req.input) if req.input else {}
            node_content = node.get("content", {})
            # Some graph payloads keep kind/config in content, others at node root.
            node_kind = str(node.get("kind") or node_content.get("kind") or "").lower()
            config = node.get("config") or node_content.get("config") or {}
            if node_kind == "database":
                query_template = str(config.get("query", "")).strip()
                db_type = str(config.get("dbType", "")).strip().lower()
                host = str(config.get("host", "")).strip()
                if not db_type and host:
                    db_type = "postgres"
                port = str(config.get("port", "")).strip()
                database = str(config.get("database", "")).strip()
                username = str(config.get("username", "")).strip()
                password = str(config.get("password", "")).strip()
                ssl = bool(config.get("ssl", False))
                connection_string = str(config.get("connectionString", "")).strip()

                options = str(config.get("options", "")).strip()

                if not query_template:
                    output = {"error": "No query configurada en el nodo database"}
                    if node_id:
                        custom_traces[node_id] = {"input": input_data, "output": _attach_input(output, input_data)}
                    return {"output": _attach_input(output, input_data)}

                if not re.search(r"^\s*(SELECT|INSERT|UPDATE|DELETE)\b", query_template, flags=re.IGNORECASE):
                    output = {"error": "La entrada no tiene forma de consulta SQL valida"}
                    if node_id:
                        custom_traces[node_id] = {"input": input_data, "output": _attach_input(output, input_data)}
                    return {"output": _attach_input(output, input_data)}

                try:
                    host = _resolve_env_optional(host, "host")
                    port = _resolve_env_optional(port, "port")
                    database = _resolve_env_optional(database, "database")
                    connection_string = _resolve_env_optional(connection_string, "connectionString")
                    username = _resolve_env(username, "username")
                    password = _resolve_env(password, "password")
                except ValueError as e:
                    output = {"error": str(e)}
                    if node_id:
                        custom_traces[node_id] = {"input": input_data, "output": _attach_input(output, input_data)}
                    return {"output": _attach_input(output, input_data)}

                try:
                    query = query_template
                    for key, value in input_data.items():
                        placeholder = "{" + key + "}"
                        if isinstance(value, str):
                            safe_value = "'" + value.replace("'", "''") + "'"
                        elif value is None:
                            safe_value = "NULL"
                        else:
                            safe_value = str(value)
                        query = query.replace(placeholder, safe_value)

                    is_postgres = (
                        db_type in ("postgres", "postgresql")
                        or connection_string.startswith("postgres://")
                        or connection_string.startswith("postgresql://")
                    )
                    is_mysql = (
                        db_type in ("mysql", "mariadb")
                        or connection_string.startswith("mysql://")
                        or connection_string.startswith("mariadb://")
                    )

                    if is_postgres:
                        connect_kwargs = {}
                        if options:
                            connect_kwargs["options"] = options
                        if ssl:
                            connect_kwargs["sslmode"] = "require"

                        if connection_string:
                            conn = psycopg2.connect(connection_string, **connect_kwargs)
                        else:
                            if not host or not database:
                                output = {"error": "Faltan host o database para conectar a Postgres"}
                                if node_id:
                                    custom_traces[node_id] = {"input": input_data, "output": _attach_input(output, input_data)}
                                return {"output": _attach_input(output, input_data)}
                            conn = psycopg2.connect(
                                host=host,
                                port=int(port) if port else 5432,
                                dbname=database,
                                user=username or None,
                                password=password or None,
                                **connect_kwargs,
                            )

                        with conn:
                            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                                cur.execute(query)

                                if re.match(r"^\s*SELECT\b", query, flags=re.IGNORECASE):
                                    rows = cur.fetchall()
                                    output = {
                                        "data": json_serializable(rows)
                                    }
                                else:
                                    output = {
                                        "data": {"rowsAffected": cur.rowcount}
                                    }
                    elif is_mysql:
                        connect_kwargs = {}
                        if ssl is False:
                            connect_kwargs["ssl_disabled"] = True

                        if connection_string:
                            parsed = urlparse(connection_string)
                            if not parsed.hostname or not parsed.path:
                                output = {"error": "Connection string MySQL invalida"}
                                if node_id:
                                    custom_traces[node_id] = {"input": input_data, "output": _attach_input(output, input_data)}
                                return {"output": _attach_input(output, input_data)}
                            mysql_db = parsed.path.lstrip("/")
                            conn = mysql.connector.connect(
                                host=parsed.hostname,
                                port=parsed.port or 3306,
                                user=parsed.username or None,
                                password=parsed.password or None,
                                database=mysql_db,
                                **connect_kwargs,
                            )
                        else:
                            if not host or not database:
                                output = {"error": "Faltan host o database para conectar a MySQL"}
                                if node_id:
                                    custom_traces[node_id] = {"input": input_data, "output": _attach_input(output, input_data)}
                                return {"output": _attach_input(output, input_data)}
                            conn = mysql.connector.connect(
                                host=host,
                                port=int(port) if port else 3306,
                                user=username or None,
                                password=password or None,
                                database=database,
                                **connect_kwargs,
                         
                            )

                        with conn:
                            cur = conn.cursor(dictionary=True)
                            cur.execute(query)
                            if re.match(r"^\s*SELECT\b", query, flags=re.IGNORECASE):
                                rows = cur.fetchall()
                                output = {
                                    "data": json_serializable(rows)
                                }
                            else:
                                conn.commit()
                                output = {
                                    "data": {"rowsAffected": cur.rowcount}
                                }
                            cur.close()
                    else:
                        ROOT_DIR = Path(__file__).resolve().parent.parent
                        db_path = None
                        if connection_string:
                            if connection_string.startswith("sqlite:///"):
                                db_path = connection_string[len("sqlite:///"):]
                            elif connection_string.startswith("sqlite://"):
                                db_path = connection_string[len("sqlite://"):]
                        if not db_path:
                            if database:
                                db_path = ROOT_DIR / database
                            else:
                                db_path = Path(__file__).resolve().parent.parent / "miBaseDeDatos" / "incidencias.db"

                        with sqlite3.connect(str(db_path)) as conn:
                            conn.row_factory = sqlite3.Row # Para obtener resultados como diccionarios
                            cur = conn.cursor() # Crear cursor para ejecutar la consulta
                            cur.execute(query)

                            if re.match(r"^\s*SELECT\b", query, flags=re.IGNORECASE):
                                rows = [dict(row) for row in cur.fetchall()]
                                output = {
                                    "data": json_serializable(rows)
                                }
                            else:
                                conn.commit()
                                output = {
                                    "data": {"rowsAffected": cur.rowcount}
                                    
                                }
                except Exception as e:
                    output = {"error": f"Error SQL: {str(e)}"}

                if node_id:
                    custom_traces[node_id] = {"input": input_data, "output": _attach_input(output, input_data)}
                return {"output": _attach_input(output, input_data)}

            # Manejo del nodo "api"
            if node_kind == "api":

                api_url_template = config.get("apiUrl", "").strip()
                api_method = config.get("method", "GET").upper()
                headers={}
                api_auth = config.get("authType", "none")  # No implementado en este ejemplo, pero se podría usar para headers o auth en httpx
                auth = None
                if not api_url_template:
                    output = {"error": "No URL configurada en el nodo API"}
                    if node_id:
                        custom_traces[node_id] = {"input": input_data, "output": output}
                    return {"output": output}

                try:
                    # Sustituir variables en la URL: {id} → 123, {name} → "Juan", etc.
                    api_url = api_url_template
                    for key, value in input_data.items():
                        placeholder = "{" + key + "}"
                        api_url = api_url.replace(placeholder, str(value))
                    if api_auth == "bearer":
                        token = config.get("authToken", "")
                        if token:
                            headers["Authorization"] = f"Bearer {token}"
                    elif api_auth == "basic":
                        username = str(config.get("username", "")).strip()
                        username = _resolve_env(username, "API username") if username else ""
                        password = str(config.get("password", "")).strip()
                        password = _resolve_env(password, "API password") if password else ""
                        if username or password:
                            auth = httpx.BasicAuth(username, password)
                    # Hacer una llamada GET (sin body, parámetros en la URL)
                    print(f"DEBUG: Configuración del nodo: {config}")
                   # print(f"DEBUG: Intentando Auth con User: {username} y Pass: {password} (Tipo: {api_auth})")
                    with httpx.Client(timeout=10.0) as client:
                        if api_method == "POST":
                            response = client.post(api_url, json=input_data, headers=headers, auth=auth)
                        elif api_method == "PUT":
                            response = client.put(api_url, json=input_data, headers=headers, auth=auth)
                        elif api_method == "DELETE":
                            response = client.delete(api_url, headers=headers, auth=auth)
                        else:
                            response = client.get(api_url, headers=headers, auth=auth)
                        response.raise_for_status()
                        # Si la respuesta es JSON, la parseamos; si no, devolvemos el texto
                        try:
                            output = response.json()
                        except:
                            output = {"data": response.text}
                except httpx.HTTPError as e:
                    output = {"error": f"Error HTTP: {str(e)}"}
                except Exception as e:
                    output = {"error": str(e)}

                if node_id:
                    custom_traces[node_id] = {"input": input_data, "output": output}
                return {"output": output}

            # Manejo del nodo "decision" (concatenación de grafos)
            if node_kind == "decision":
                graph_id = str(config.get("graphId") or "").strip()
                graph_name = str(
                    config.get("graphName") or config.get("decisionKey") or ""
                ).strip()
                sub_graphs = body.get("subGraphs", {}) or {}
                if not isinstance(sub_graphs, dict):
                    sub_graphs = {}

                if not graph_id and not graph_name:
                    output = {"error": "No se ha seleccionado un grafo de referencia"}
                    if node_id:
                        custom_traces[node_id] = {"input": input_data, "output": output}
                    return {"output": output}

                # Intentar resolver primero por graphId y luego por graphName (clave estable)
                resolved_key = _resolve_subgraph_key(sub_graphs, graph_id) if graph_id else None
                if not resolved_key and graph_name:
                    resolved_key = _resolve_subgraph_key(sub_graphs, graph_name)
                lookup_key = resolved_key or graph_id or graph_name

                sub_graph_data = sub_graphs.get(lookup_key) if lookup_key else None
                sub_graph_data = _coerce_graph_payload(sub_graph_data)
                if sub_graph_data is None:
                    output = {"error": f"Sub-grafo '{lookup_key}' no disponible en el workspace"}
                    if node_id:
                        custom_traces[node_id] = {"input": input_data, "output": output}
                    return {"output": output}

                # Prevención de referencia circular entre decisions
                decision_stack = body.setdefault("_decisionStack", [])
                if lookup_key in decision_stack:
                    output = {"error": f"Referencia circular detectada en grafo '{lookup_key}'"}
                    if node_id:
                        custom_traces[node_id] = {"input": input_data, "output": output}
                    return {"output": output}

                decision_stack.append(lookup_key)
                try:
                    sub_graph_with_type = {
                        "contentType": "application/vnd.gorules.decision",
                        "nodes": sub_graph_data.get("nodes", []),
                        "edges": sub_graph_data.get("edges", []),
                    }
                    print(f"DEBUG decision node {node_id}: cargando subgrafo '{lookup_key}', nodos={len(sub_graph_with_type['nodes'])}, aristas={len(sub_graph_with_type['edges'])}")
                    sub_content = zen.ZenDecisionContent(json.dumps(sub_graph_with_type))

                    def sub_loader(key):
                        return sub_content

                    sub_engine = zen.ZenEngine({"loader": sub_loader, "customHandler": custom_handler})
                    sub_result = SUBGRAPH_EXECUTOR.submit(
                        sub_engine.evaluate,
                        "__simulate__",
                        input_data,
                        {"trace": True},
                    ).result()
                    print(f"DEBUG decision node {node_id}: sub_result type={type(sub_result)}, keys={getattr(sub_result, 'keys', lambda: 'no keys')()}")
                    if isinstance(sub_result, dict):
                        output = sub_result.get("result", {})
                    else:
                        output = {"error": "Sub-evaluación devolvió un formato inesperado"}
                except Exception as e:
                    print(f"ERROR decision node {node_id}: {e}")
                    traceback.print_exc()
                    output = {"error": f"Error evaluando sub-grafo: {str(e)}"}
                finally:
                    decision_stack.pop()

                if node_id:
                    custom_traces[node_id] = {"input": input_data, "output": output}
                return {"output": output}

            # Manejo del nodo "alerta" (existente)
            if node_kind != "alerta":
                output = dict(req.input) if req.input else {}
                if node_id:
                    custom_traces[node_id] = {"input": input_data, "output": output}
                return {"output": output}

            factor = config.get("factor", 2)
            resultado = {}
            for key, value in req.input.items():
                if isinstance(value, (int, float)):
                    resultado[key] = value * factor
                else:
                    resultado[key] = value

            output = {
                "data": resultado,
                "info": f"Procesado con factor {factor}",
            }
            if node_id:
                custom_traces[node_id] = {"input": input_data, "output": output}
            return {"output": output}

        def loader(key):
            return content

        engine = zen.ZenEngine({"loader": loader, "customHandler": custom_handler})
        result = engine.evaluate("__simulate__", context, {"trace": True}) #Evalúa la regla utilizando el motor de reglas, pasando el contexto 
        #y solicitando el trace completo de la evaluación.

        # Fusionar el trace del motor con los datos de nodos custom:
        # - Si el nodo ya está en el trace del motor, añadimos input/output si faltan.
        # - Si el motor no lo incluyó (puede pasar con custom nodes), lo añadimos entero.
        trace = result.get("trace", {})
        if not isinstance(trace, dict):
            trace = {}
        for node_id, io_data in custom_traces.items():
            if node_id in trace and isinstance(trace[node_id], dict):
                trace[node_id].setdefault("input", io_data["input"])
                trace[node_id].setdefault("output", io_data["output"])
            else:
                trace[node_id] = io_data

        return {
            "result": {
                "performance": result.get("performance", "—"),
                "result": result.get("result", {}),
                "snapshot": graph,
                "trace": trace,
            }
        }

    except Exception as e:
        print(f"ERROR en evaluate: {e}")
        traceback.print_exc()
        return {
            "error": {
                "title": "Error de evaluación",
                "message": str(e),
                "data": {},
            }
        }


RULES_DIR = Path(__file__).resolve().parent / "rules"
_rules_cache: dict = {}


def _load_rule_from_disk(rule_key: str) -> zen.ZenDecisionContent:
    rule_path = (RULES_DIR / rule_key).resolve()
    if not str(rule_path).startswith(str(RULES_DIR.resolve())):
        raise ValueError(f"Ruta de regla no permitida: {rule_key}")
    with open(rule_path, encoding="utf-8") as f:
        return zen.ZenDecisionContent(f.read())


def _build_execute_handler(decision_stack: list):
    """Devuelve un custom_handler para /execute. Las reglas decision se cargan desde disco."""

    def handler(req):
        node = req.node
        node_content = node.get("content", {})
        node_kind = str(node.get("kind") or node_content.get("kind") or "").lower()
        config = node.get("config") or node_content.get("config") or {}
        input_data = dict(req.input) if req.input else {}

        if node_kind == "database":
            query_template = str(config.get("query", "")).strip()
            db_type = str(config.get("dbType", "")).strip().lower()
            host = str(config.get("host", "")).strip()
            if not db_type and host:
                db_type = "postgres"
            port = str(config.get("port", "")).strip()
            database = str(config.get("database", "")).strip()
            username = str(config.get("username", "")).strip()
            password = str(config.get("password", "")).strip()
            ssl = bool(config.get("ssl", False))
            connection_string = str(config.get("connectionString", "")).strip()
            options = str(config.get("options", "")).strip()

            if not query_template:
                return {"output": _attach_input({"error": "No query configurada en el nodo database"}, input_data)}
            if not re.search(r"^\s*(SELECT|INSERT|UPDATE|DELETE)\b", query_template, flags=re.IGNORECASE):
                return {"output": _attach_input({"error": "La entrada no tiene forma de consulta SQL valida"}, input_data)}

            try:
                host = _resolve_env_optional(host, "host")
                port = _resolve_env_optional(port, "port")
                database = _resolve_env_optional(database, "database")
                connection_string = _resolve_env_optional(connection_string, "connectionString")
                username = _resolve_env(username, "username")
                password = _resolve_env(password, "password")
            except ValueError as e:
                return {"output": _attach_input({"error": str(e)}, input_data)}

            try:
                query = query_template
                for key, value in input_data.items():
                    placeholder = "{" + key + "}"
                    if isinstance(value, str):
                        safe_value = "'" + value.replace("'", "''") + "'"
                    elif value is None:
                        safe_value = "NULL"
                    else:
                        safe_value = str(value)
                    query = query.replace(placeholder, safe_value)

                is_postgres = db_type in ("postgres", "postgresql") or connection_string.startswith(("postgres://", "postgresql://"))
                is_mysql = db_type in ("mysql", "mariadb") or connection_string.startswith(("mysql://", "mariadb://"))

                if is_postgres:
                    connect_kwargs = {}
                    if options:
                        connect_kwargs["options"] = options
                    if ssl:
                        connect_kwargs["sslmode"] = "require"
                    if connection_string:
                        conn = psycopg2.connect(connection_string, **connect_kwargs)
                    else:
                        if not host or not database:
                            return {"output": _attach_input({"error": "Faltan host o database para conectar a Postgres"}, input_data)}
                        conn = psycopg2.connect(host=host, port=int(port) if port else 5432, dbname=database, user=username or None, password=password or None, **connect_kwargs)
                    with conn:
                        with conn.cursor(cursor_factory=RealDictCursor) as cur:
                            cur.execute(query)
                            if re.match(r"^\s*SELECT\b", query, flags=re.IGNORECASE):
                                output = {"data": json_serializable(cur.fetchall())}
                            else:
                                output = {"data": {"rowsAffected": cur.rowcount}}
                    return {"output": _attach_input(output, input_data)}

                if is_mysql:
                    connect_kwargs = {} if ssl else {"ssl_disabled": True}
                    if connection_string:
                        parsed = urlparse(connection_string)
                        conn = mysql.connector.connect(host=parsed.hostname, port=parsed.port or 3306, user=parsed.username or None, password=parsed.password or None, database=parsed.path.lstrip("/"), **connect_kwargs)
                    else:
                        if not host or not database:
                            return {"output": _attach_input({"error": "Faltan host o database para conectar a MySQL"}, input_data)}
                        conn = mysql.connector.connect(host=host, port=int(port) if port else 3306, user=username or None, password=password or None, database=database, **connect_kwargs)
                    with conn:
                        cur = conn.cursor(dictionary=True)
                        cur.execute(query)
                        if re.match(r"^\s*SELECT\b", query, flags=re.IGNORECASE):
                            output = {"data": json_serializable(cur.fetchall())}
                        else:
                            conn.commit()
                            output = {"data": {"rowsAffected": cur.rowcount}}
                        cur.close()
                    return {"output": _attach_input(output, input_data)}

                # SQLite
                root = Path(__file__).resolve().parent.parent
                db_path = None
                if connection_string:
                    if connection_string.startswith("sqlite:///"):
                        db_path = connection_string[len("sqlite:///"):]
                    elif connection_string.startswith("sqlite://"):
                        db_path = connection_string[len("sqlite://"):]
                if not db_path:
                    db_path = root / database if database else root / "miBaseDeDatos" / "incidencias.db"
                with sqlite3.connect(str(db_path)) as conn:
                    conn.row_factory = sqlite3.Row
                    cur = conn.cursor()
                    cur.execute(query)
                    if re.match(r"^\s*SELECT\b", query, flags=re.IGNORECASE):
                        output = {"data": json_serializable([dict(r) for r in cur.fetchall()])}
                    else:
                        conn.commit()
                        output = {"data": {"rowsAffected": cur.rowcount}}
                return {"output": _attach_input(output, input_data)}

            except Exception as e:
                return {"output": _attach_input({"error": f"Error SQL: {str(e)}"}, input_data)}

        if node_kind == "api":
            api_url_template = config.get("apiUrl", "").strip()
            api_method = config.get("method", "GET").upper()
            headers: dict = {}
            api_auth = config.get("authType", "none")
            auth = None
            if not api_url_template:
                return {"output": {"error": "No URL configurada en el nodo API"}}
            try:
                api_url = api_url_template
                for key, value in input_data.items():
                    api_url = api_url.replace("{" + key + "}", str(value))
                if api_auth == "bearer":
                    token = config.get("authToken", "")
                    if token:
                        headers["Authorization"] = f"Bearer {token}"
                elif api_auth == "basic":
                    u = str(config.get("username", "")).strip()
                    p = str(config.get("password", "")).strip()
                    if u or p:
                        auth = httpx.BasicAuth(u, p)
                with httpx.Client(timeout=10.0) as client:
                    if api_method == "POST":
                        response = client.post(api_url, json=input_data, headers=headers, auth=auth)
                    elif api_method == "PUT":
                        response = client.put(api_url, json=input_data, headers=headers, auth=auth)
                    elif api_method == "DELETE":
                        response = client.delete(api_url, headers=headers, auth=auth)
                    else:
                        response = client.get(api_url, headers=headers, auth=auth)
                    response.raise_for_status()
                    try:
                        output = response.json()
                    except Exception:
                        output = {"data": response.text}
            except httpx.HTTPError as e:
                output = {"error": f"Error HTTP: {str(e)}"}
            except Exception as e:
                output = {"error": str(e)}
            return {"output": output}

        if node_kind == "decision":
            decision_key = str(
                config.get("decisionKey") or config.get("graphName") or config.get("graphId") or ""
            ).strip()
            if not decision_key:
                return {"output": {"error": "No decisionKey configurado en el nodo decision"}}
            # Añadir extensión .json si el archivo no la tiene y no existe sin ella
            if not decision_key.endswith(".json"):
                decision_key_with_ext = decision_key + ".json"
                if (RULES_DIR / decision_key_with_ext).exists():
                    decision_key = decision_key_with_ext
            if decision_key in decision_stack:
                return {"output": {"error": f"Referencia circular detectada en grafo '{decision_key}'"}}
            try:
                sub_content = _load_rule_from_disk(decision_key)
                sub_handler = _build_execute_handler(decision_stack + [decision_key])

                def sub_loader(key):
                    return _load_rule_from_disk(key)

                sub_engine = zen.ZenEngine({"loader": sub_loader, "customHandler": sub_handler})
                sub_result = SUBGRAPH_EXECUTOR.submit(
                    sub_engine.evaluate, decision_key, input_data
                ).result()
                output = sub_result.get("result", {}) if isinstance(sub_result, dict) else {"error": "Formato inesperado en sub-evaluación"}
            except FileNotFoundError:
                output = {"error": f"Regla '{decision_key}' no encontrada en disco"}
            except Exception as e:
                output = {"error": f"Error evaluando sub-grafo: {str(e)}"}
            return {"output": output}

        if node_kind == "alerta":
            factor = config.get("factor", 2)
            resultado = {k: v * factor if isinstance(v, (int, float)) else v for k, v in input_data.items()}
            return {"output": {"data": resultado, "info": f"Procesado con factor {factor}"}}

        return {"output": input_data}

    return handler


@app.post("/execute")
def execute(body: dict):
    try:
        rule_key = body.get("rule", "").strip()
        context = body.get("context", {})

        if not rule_key:
            return {"error": {"title": "Parámetro requerido", "message": "El campo 'rule' es obligatorio"}}

        def loader(key):
            return _load_rule_from_disk(key)

        engine = zen.ZenEngine({"loader": loader, "customHandler": _build_execute_handler([rule_key])})
        result = engine.evaluate(rule_key, context)

        return {"result": result.get("result", {})}

    except FileNotFoundError:
        return {"error": {"title": "Regla no encontrada", "message": f"No existe el archivo de regla '{body.get('rule')}'"}}
    except Exception as e:
        print(f"ERROR en execute: {e}")
        traceback.print_exc()
        return {"error": {"title": "Error de ejecución", "message": str(e)}}
