import json
import uuid

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST


User = get_user_model()


def read_payload(request):
    try:
        payload = json.loads(request.body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None
    return payload if isinstance(payload, dict) else None


@require_GET
@ensure_csrf_cookie
def csrf_token(request):
    return JsonResponse({"csrfToken": get_token(request)})


@require_GET
def providers(request):
    enabled = [
        provider
        for provider, config in settings.SOCIALACCOUNT_PROVIDERS.items()
        if config.get("APPS")
    ]
    return JsonResponse({"providers": enabled})


@require_POST
@transaction.atomic
def register(request):
    payload = read_payload(request)
    if payload is None:
        return JsonResponse({"error": "요청 형식이 올바르지 않습니다."}, status=400)

    name = str(payload.get("name", "")).strip()
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    if not name or not email or not password:
        return JsonResponse({"error": "이름, 이메일, 비밀번호를 모두 입력해 주세요."}, status=400)
    try:
        validate_email(email)
        validate_password(password)
    except ValidationError as error:
        return JsonResponse({"error": " ".join(error.messages)}, status=400)
    if User.objects.filter(email__iexact=email).exists():
        return JsonResponse({"error": "이미 사용 중인 이메일입니다."}, status=409)

    user = User.objects.create_user(
        username=f"user_{uuid.uuid4().hex}",
        email=email,
        password=password,
        first_name=name[:150],
    )
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    return JsonResponse({"email": user.email, "name": user.first_name}, status=201)


@require_POST
def login_view(request):
    payload = read_payload(request)
    if payload is None:
        return JsonResponse({"error": "요청 형식이 올바르지 않습니다."}, status=400)

    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    if not email or not password:
        return JsonResponse({"error": "이메일과 비밀번호를 입력해 주세요."}, status=400)

    user_record = User.objects.filter(email__iexact=email).first()
    user = authenticate(
        request,
        username=user_record.get_username() if user_record else email,
        password=password,
    )
    if user is None:
        return JsonResponse({"error": "이메일 또는 비밀번호를 확인해 주세요."}, status=401)

    login(request, user)
    return JsonResponse({"email": user.email, "name": user.first_name})


@require_GET
def current_user(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "로그인이 필요합니다."}, status=401)
    return JsonResponse(
        {
            "email": request.user.email,
            "name": request.user.first_name,
        }
    )


@require_POST
def logout_view(request):
    logout(request)
    return JsonResponse({"ok": True})


@require_POST
@transaction.atomic
def delete_account(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "로그인이 필요합니다."}, status=401)

    payload = read_payload(request)
    if payload is None or payload.get("confirmation") != "탈퇴":
        return JsonResponse({"error": "탈퇴 확인 문구를 입력해 주세요."}, status=400)

    user = request.user
    logout(request)
    user.delete()
    return JsonResponse({"ok": True})
