import base64
import binascii
import json
import re

from openai import AsyncOpenAI

from .config import Settings
from .schemas import SolveResult

DATA_URL_RE = re.compile(r"^data:(image/(?:png|jpeg|webp));base64,(.+)$", re.DOTALL)


def normalize_image(image: str, max_bytes: int) -> str:
    match = DATA_URL_RE.match(image)
    if match:
        mime, encoded = match.groups()
    else:
        mime, encoded = "image/jpeg", image

    encoded = re.sub(r"\s+", "", encoded)
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("Ảnh không phải dữ liệu base64 hợp lệ.") from exc

    if not raw:
        raise ValueError("Ảnh trống.")
    if len(raw) > max_bytes:
        raise ValueError(f"Ảnh vượt quá giới hạn {max_bytes // (1024 * 1024)} MB.")
    if mime == "image/png" and not raw.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Dữ liệu không khớp định dạng PNG.")
    if mime == "image/jpeg" and not raw.startswith(b"\xff\xd8\xff"):
        raise ValueError("Dữ liệu không khớp định dạng JPEG.")
    if mime == "image/webp" and not (raw.startswith(b"RIFF") and raw[8:12] == b"WEBP"):
        raise ValueError("Dữ liệu không khớp định dạng WebP.")
    return f"data:{mime};base64,{encoded}"


async def solve_image(image_url: str, language: str, settings: Settings) -> SolveResult:
    if settings.provider not in {"groq", "openai"}:
        raise RuntimeError("AI_PROVIDER phải là 'groq' hoặc 'openai'.")
    if not settings.configured:
        required = "GROQ_API_KEY" if settings.provider == "groq" else "OPENAI_API_KEY"
        raise RuntimeError(f"{required} chưa được cấu hình trên backend.")

    client = AsyncOpenAI(
        api_key=settings.groq_api_key if settings.provider == "groq" else settings.openai_api_key,
        base_url="https://api.groq.com/openai/v1" if settings.provider == "groq" else None,
        timeout=settings.ai_timeout_seconds,
        max_retries=1,
    )
    prompt = (
        "Giải chính xác câu hỏi trong ảnh, kể cả công thức và các lựa chọn. "
        f"Trả lời bằng ngôn ngữ: {language}. Nếu ảnh thiếu dữ kiện, nói rõ và giảm confidence. "
        "Chỉ trả về JSON hợp lệ với answer (chuỗi), explanation (chuỗi), confidence (số từ 0 đến 1)."
    )

    if settings.provider == "groq":
        completion = await client.chat.completions.create(
            model=settings.groq_model,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {"type": "image_url", "image_url": {"url": image_url}},
                    ],
                }
            ],
            response_format={"type": "json_object"},
            temperature=0.1,
            max_completion_tokens=2048,
        )
        content = completion.choices[0].message.content
        if not content:
            raise RuntimeError("Groq không trả về nội dung.")
        try:
            return SolveResult.model_validate(json.loads(content))
        except (json.JSONDecodeError, ValueError) as exc:
            raise RuntimeError("Groq trả về JSON không hợp lệ.") from exc

    completion = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {
                "role": "system",
                "content": (
                    "Bạn giải câu hỏi từ ảnh chính xác và ngắn gọn. Xác định câu hỏi, kể cả công thức "
                    "và lựa chọn. Trả lời đúng ngôn ngữ được yêu cầu. Nếu ảnh thiếu dữ kiện, nói rõ "
                    "trong answer/explanation và giảm confidence. Không bịa nội dung ngoài ảnh."
                ),
            },
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": image_url, "detail": "high"}},
                ],
            },
        ],
        response_format={
            "type": "json_schema",
            "json_schema": {
                "name": "solve_result",
                "strict": True,
                "schema": {
                    "type": "object",
                    "properties": {
                        "answer": {"type": "string"},
                        "explanation": {"type": "string"},
                        "confidence": {"type": "number"},
                    },
                    "required": ["answer", "explanation", "confidence"],
                    "additionalProperties": False,
                },
            },
        },
        max_completion_tokens=4096,
    )
    content = completion.choices[0].message.content
    if not content:
        raise RuntimeError("OpenAI không trả về nội dung.")
    try:
        return SolveResult.model_validate(json.loads(content))
    except (json.JSONDecodeError, ValueError) as exc:
        raise RuntimeError("OpenAI trả về JSON không hợp lệ.") from exc
