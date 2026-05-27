# Back-End (Python + GoRules / Zen Engine)

This module runs business rules in JSON Decision Model (JDM) format using `zen-engine` from Python.

## Purpose

- Load rules from JSON files.
- Evaluate those rules with input data.
- Reuse loaded rules in memory to improve performance.

## Requirements

- Python 3.10 or later (recommended).
- `pip` available in your environment.

## Installation

```bash
pip install zen-engine
```

## Expected Structure

`main.py` expects rule files inside a `rules` folder at the same level:

```text
back-end/
  main.py
  README.md
  rules/
    pricing.json
```

## How It Works

`main.py` defines:

- A `cache` dictionary to store already loaded rules.
- A `loader(key)` function that:
  - Checks memory cache first.
  - If missing, opens `./rules/{key}`.
  - Converts file content into `ZenDecisionContent`.
  - Stores the parsed rule in cache.
- A `ZenEngine` instance configured with that loader.
- A sample evaluation using:
  - Rule: `pricing.json`
  - Input: `{"amount": 100}`

## Run

From the `back-end` folder:

```bash
python main.py
```

Expected output (depends on your rule logic):

```text
<value of response["result"]>
```

## Core API

Main call:

```python
response = engine.evaluate("pricing.json", {"amount": 100})
```

Where:

- First argument: rule file name.
- Second argument: input data dictionary.
- There is a posible third argument that allows to establish some options (ex: `{"trace": True}`, for the simulation mode)
- Return value: decision response dictionary (for example, `response["result"]`).

## Important Notes

- If `rules/` does not exist, or the rule file is missing, file loading will fail.
- If the rule JSON is invalid, loading/evaluation will fail.
- Cache only lives for the lifetime of the process.

## Alternative Integrations

GoRules can also be integrated with Java, Go, Node.js, and Rust. This project uses Python for a simple execution example.
