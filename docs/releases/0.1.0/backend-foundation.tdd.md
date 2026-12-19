# Backend Foundation — TDD Evidence Report

Source plan: none found (`docs/implementation-plan.md` does not exist). Journeys were derived
from the milestone objective.

## User journeys

1. As a volunteer, I want the backend to report its health so I can confirm it is running.
2. As a volunteer, I want to submit a confirmed household profile so it is validated and saved
   with a stable household ID.
3. As a volunteer, I want to retrieve a saved household profile by ID.
4. As a volunteer, I want unconfirmed or invalid profiles rejected before anything is persisted.
5. As a developer, I want each test database isolated so tests never share household records.

## Task report

| # | Guarantee | Test target | Type | Result |
|---|-----------|-------------|------|--------|
| 1 | Application root preserves the scaffold's `Hello, World!` response | `tests/unit/test_api.py::test_hello_world` | unit | PASS |
| 2 | `GET /health` returns HTTP 200 with service status/version | `tests/integration/test_households_api.py::test_health_returns_ok` | integration | PASS |
| 3 | OpenAPI exposes `/health` and `/api/v1/households` routes | `tests/integration/test_households_api.py::test_openapi_document_exposes_versioned_endpoints` | integration | PASS |
| 4 | Valid confirmed intake returns 201 with a UUID and Location header | `tests/integration/test_households_api.py::test_valid_household_intake_returns_created_id_and_location` | integration | PASS |
| 5 | Missing required fields are rejected with 422 validation errors | `tests/integration/test_households_api.py::test_missing_required_values_are_rejected` | integration | PASS |
| 6 | Invalid household sizes are rejected | `tests/integration/test_households_api.py::test_invalid_household_size_is_rejected` | integration | PASS |
| 7 | Unconfirmed profiles are rejected and never persisted | `tests/integration/test_households_api.py::test_unconfirmed_profile_is_rejected_and_not_persisted`; `tests/unit/test_services.py` | unit + integration | PASS |
| 8 | Confirmed profiles are stored in SQLite with parameterized queries | `tests/integration/test_households_api.py::test_confirmed_profile_is_persisted_in_sqlite` | integration | PASS |
| 9 | Saved profiles can be retrieved by household ID | `tests/integration/test_households_api.py::test_saved_profile_can_be_retrieved` | integration | PASS |
| 10 | Unknown IDs return a safe 404 envelope; injection-like IDs are not matched | `tests/integration/test_households_api.py::test_unknown_household_id_returns_not_found`; `test_injection_like_household_id_is_treated_as_unknown` | integration | PASS |
| 11 | Invalid JSON, non-object JSON, and unexpected fields are rejected | `tests/integration/test_households_api.py::test_invalid_json_payload_is_rejected` and related | integration | PASS |
| 12 | Validation errors do not echo submitted input | `tests/integration/test_households_api.py::test_validation_errors_do_not_echo_submitted_input` | integration | PASS |
| 13 | Storage failures return a generic 500 without internal details | `tests/integration/test_households_api.py::test_storage_failure_returns_generic_internal_error` | integration | PASS |
| 14 | Separate app databases are isolated | `tests/integration/test_households_api.py::test_separate_app_databases_are_isolated` | integration | PASS |

## Commands actually run

- RED: `.venv\Scripts\python.exe -m pytest -q --no-cov` -> collection failed with
  `ModuleNotFoundError: No module named 'app'` before implementation.
- GREEN: `.venv\Scripts\python.exe -m pytest -q` -> 45 passed, 93.21% coverage (gate 80%).
- Lint: `.venv\Scripts\ruff.exe check .` -> `All checks passed!`.
- Compile: `.venv\Scripts\python.exe -m compileall -q app tests` -> exit 0.
- Live smoke: uvicorn on `127.0.0.1:8123` -> `/health` 200, household create 201, retrieve 200,
  unconfirmed POST 422.

## Known gaps

- No eligibility scoring, benefit amounts, resource matching, Strands, Ollama, or AWS integration
  (intentionally deferred).
- No authentication, authorization, or rate limiting yet; these are required before any public
  deployment. Local SQLite and synthetic test data only.
