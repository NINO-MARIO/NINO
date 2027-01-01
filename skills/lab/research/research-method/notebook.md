# สมุดจดของ research-method# สมุดจดของ research-method

## 2027-01-02 — Typed mathematical operations as a reference pattern

- Reviewed [morluto/jacobian](https://github.com/morluto/jacobian) at upstream main `4ce5f9353943f28c820a6ea007ff0d7c32569143` (MIT). Its design exposes discoverable, typed, bounded mathematical operations and explicit exact/approximate result semantics through Python/CLI/MCP.
- Compatibility note: its documented installation includes Python 3.12+ and a substantial Python backend stack (SymPy, NetworkX, Z3, Python-FLINT); this is not a lightweight Android dependency.
- Decision: adapt the operation-contract and independent-verification principles for NINO research/MiM; reuse existing deterministic math capabilities first. No Jacobian code or dependencies were copied or installed.
- Validation status: README/architecture review only; no mathematical operation was executed in this session.

