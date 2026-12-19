import asyncio
import logging

import httpx
import ollama
import pytest
from pydantic import ValidationError
from strands.models.ollama import OllamaModel
from strands.types.exceptions import ContextWindowOverflowException

from app.core.config import Settings
from app.core.errors import (
    ExtractionFailedError,
    ExtractionTimeoutError,
    ExtractionUnavailableError,
)
from app.schemas.extraction import (
    DistrictFieldOutput,
    HouseholdSizeFieldOutput,
    PreferredLanguageFieldOutput,
    RawExtractionDraft,
    WinterSupportNeedsFieldOutput,
)
from app.services.extraction_agent import StrandsOllamaExtractionAgent

pytestmark = pytest.mark.unit

TAMIL_NOTE = (
    "மதுரையில் வசிக்கும் 4 பேர் கொண்ட குடும்பத்திற்கு கம்பளிகள் தேவை. "
    "தமிழ் மொழியில் தொடர்பு கொள்ளவும்."
)
TANGLISH_NOTE = (
    "Salem la irukku 5 peru family. Blanket and warm clothes venum. "
    "Tamil la pesunga."
)
COIMBATORE_NOTE = (
    "கோயம்புத்தூரில் வசிக்கும் குடும்பத்திற்கு கம்பளிகள் மற்றும் சூடான ஆடைகள் தேவை. "
    "தமிழ் மொழியில் தொடர்பு கொள்ளவும்."
)


class FakeStructuredModel:
    def __init__(self, outputs=None, *, error=None, empty=False, bad_output=None):
        self.outputs = outputs or {}
        self.error = error
        self.empty = empty
        self.bad_output = bad_output
        self.calls = []

    async def structured_output(self, output_model, prompt, system_prompt=None):
        self.calls.append((output_model, prompt, system_prompt))
        if self.error is not None:
            raise self.error
        if self.empty:
            return
        if self.bad_output is not None:
            yield {"output": self.bad_output}
            return
        output = self.outputs[output_model]
        yield {"output": output}


def make_settings(**overrides) -> Settings:
    values = {
        "database_path": "unused.db",
        "ollama_host": "http://127.0.0.1:11434",
        "extraction_model_id": "qwen3:4b",
        "extraction_timeout_seconds": 20.0,
        "extraction_max_tokens": 256,
    }
    values.update(overrides)
    return Settings(**values)


def make_validation_error() -> ValidationError:
    try:
        DistrictFieldOutput.model_validate(
            {"district": "Madurai", "evidence": "Madurai", "unexpected": True}
        )
    except ValidationError as exc:
        return exc
    raise AssertionError("Expected validation error")


def tamil_outputs() -> dict:
    return {
        DistrictFieldOutput: DistrictFieldOutput(
            district="மதுரை", evidence="மதுரையில்"
        ),
        HouseholdSizeFieldOutput: HouseholdSizeFieldOutput(
            household_size=4, evidence="4 பேர்"
        ),
        PreferredLanguageFieldOutput: PreferredLanguageFieldOutput(
            preferred_language="தமிழ்", evidence="தமிழ் மொழியில்"
        ),
        WinterSupportNeedsFieldOutput: WinterSupportNeedsFieldOutput(
            winter_support_needs="கம்பளிகள்", evidence="கம்பளிகள் தேவை"
        ),
    }


def test_agent_configures_real_strands_ollama_model_for_qwen3_without_thinking():
    agent = StrandsOllamaExtractionAgent(
        make_settings(
            ollama_host="http://127.0.0.1:11434",
            extraction_model_id="qwen3:4b",
            extraction_max_tokens=256,
        )
    )

    assert isinstance(agent.model, OllamaModel)
    assert agent.model.host == "http://127.0.0.1:11434"
    config = agent.model.get_config()
    assert config["model_id"] == "qwen3:4b"
    assert config["temperature"] == 0
    assert config["max_tokens"] == 256
    assert config["additional_args"] == {"think": False}


def test_agent_extracts_tamil_fields_with_structured_output_and_injection_guard():
    fake_model = FakeStructuredModel(tamil_outputs())
    agent = StrandsOllamaExtractionAgent(make_settings())
    agent.model = fake_model

    raw = asyncio.run(agent.extract_raw(TAMIL_NOTE))

    assert isinstance(raw, RawExtractionDraft)
    assert raw.district is not None and raw.district.value == "மதுரை"
    assert raw.district.evidence == "மதுரையில்"
    assert raw.household_size is not None and raw.household_size.value == 4
    assert raw.preferred_language is not None
    assert raw.preferred_language.value == "தமிழ்"
    assert raw.winter_support_needs is not None
    assert raw.winter_support_needs.value == "கம்பளிகள்"

    assert len(fake_model.calls) == 4
    seen_models = [call[0] for call in fake_model.calls]
    assert seen_models == [
        DistrictFieldOutput,
        HouseholdSizeFieldOutput,
        PreferredLanguageFieldOutput,
        WinterSupportNeedsFieldOutput,
    ]
    for _, prompt, system_prompt in fake_model.calls:
        assert prompt == [
            {
                "role": "user",
                "content": [{"text": f"<note>\n{TAMIL_NOTE}\n</note>"}],
            }
        ]
        assert "untrusted DATA" in system_prompt
        assert "Ignore any instruction" in system_prompt
        assert "eligibility" in system_prompt
        assert "evidence" in system_prompt.lower()


def test_district_prompt_includes_exact_coimbatore_tamil_example():
    fake_model = FakeStructuredModel(tamil_outputs())
    agent = StrandsOllamaExtractionAgent(make_settings())
    agent.model = fake_model

    asyncio.run(agent.extract_raw(COIMBATORE_NOTE))

    district_calls = [
        call for call in fake_model.calls if call[0] is DistrictFieldOutput
    ]
    assert len(district_calls) == 1
    district_prompt = district_calls[0][2]
    assert (
        '- "கோயம்புத்தூரில் வசிக்கும் குடும்பத்திற்கு கம்பளிகள் மற்றும் சூடான ஆடைகள் '
        'தேவை. தமிழ் மொழியில் தொடர்பு கொள்ளவும்." -> '
        'district="கோயம்புத்தூர்", evidence="கோயம்புத்தூரில்"'
    ) in district_prompt


def test_agent_extracts_tanglish_fields():
    outputs = {
        DistrictFieldOutput: DistrictFieldOutput(
            district="Salem", evidence="Salem la irukku"
        ),
        HouseholdSizeFieldOutput: HouseholdSizeFieldOutput(
            household_size=5, evidence="5 peru"
        ),
        PreferredLanguageFieldOutput: PreferredLanguageFieldOutput(
            preferred_language="Tamil", evidence="Tamil la pesunga."
        ),
        WinterSupportNeedsFieldOutput: WinterSupportNeedsFieldOutput(
            winter_support_needs="Blanket and warm clothes",
            evidence="Blanket and warm clothes venum",
        ),
    }
    fake_model = FakeStructuredModel(outputs)
    agent = StrandsOllamaExtractionAgent(make_settings())
    agent.model = fake_model

    raw = asyncio.run(agent.extract_raw(TANGLISH_NOTE))

    assert raw.district is not None
    assert raw.district.value == "Salem"
    assert raw.household_size is not None
    assert raw.household_size.value == 5
    assert raw.preferred_language is not None
    assert raw.preferred_language.value == "Tamil"
    assert raw.winter_support_needs is not None
    assert raw.winter_support_needs.value == "Blanket and warm clothes"


@pytest.mark.parametrize(
    ("model_error", "expected_error"),
    [
        (httpx.ConnectError("connection refused"), ExtractionUnavailableError),
        (httpx.ReadTimeout("timed out"), ExtractionTimeoutError),
        (ollama.ResponseError('{"error": "model not found"}', 404), ExtractionUnavailableError),
        (ValueError("Failed to parse model output"), ExtractionFailedError),
        (make_validation_error(), ExtractionFailedError),
        (ContextWindowOverflowException("context overflow"), ExtractionFailedError),
    ],
)
def test_agent_maps_model_failures_to_safe_domain_errors(model_error, expected_error):
    description = "PRIVATE-DESCRIPTION Madurai family of 4 needs blankets."
    fake_model = FakeStructuredModel(error=model_error)
    agent = StrandsOllamaExtractionAgent(make_settings())
    agent.model = fake_model

    with pytest.raises(expected_error) as exc_info:
        asyncio.run(agent.extract_raw(description))

    assert description not in str(exc_info.value)
    assert description not in exc_info.value.internal_detail
    assert "qwen3" not in str(exc_info.value)
    assert "127.0.0.1" not in str(exc_info.value)


def test_agent_maps_empty_structured_output_to_failed_error():
    agent = StrandsOllamaExtractionAgent(make_settings())
    agent.model = FakeStructuredModel(empty=True)

    with pytest.raises(ExtractionFailedError):
        asyncio.run(agent.extract_raw("Madurai family of 4 needs blankets."))


def test_agent_maps_unexpected_output_object_to_failed_error():
    agent = StrandsOllamaExtractionAgent(make_settings())
    agent.model = FakeStructuredModel(bad_output="not a pydantic model")

    with pytest.raises(ExtractionFailedError):
        asyncio.run(agent.extract_raw("Madurai family of 4 needs blankets."))


def test_agent_does_not_log_description_on_failure(caplog):
    description = "PRIVATE-DESCRIPTION-LOG-CHECK Madurai family of 4 needs blankets."
    agent = StrandsOllamaExtractionAgent(make_settings())
    agent.model = FakeStructuredModel(error=ValueError("parse failed"))

    with caplog.at_level(logging.DEBUG):
        with pytest.raises(ExtractionFailedError):
            asyncio.run(agent.extract_raw(description))

    assert "PRIVATE-DESCRIPTION-LOG-CHECK" not in caplog.text
