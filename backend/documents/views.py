import ipaddress
import logging
from pathlib import PurePath

from cryptography.exceptions import InvalidTag
from django.contrib.auth import get_user_model
from django.core.exceptions import ImproperlyConfigured
from django.core.files.base import ContentFile
from django.db import DatabaseError
from django.db.models import Q
from django.http import HttpResponse, JsonResponse
from django.utils import timezone
from django.utils.http import content_disposition_header
from django.views.decorators.http import require_http_methods, require_GET

from documents.crypto import decrypt_document, encrypt_document
from documents.models import Document, DocumentShare
from guardianangel.auth_views import read_payload


logger = logging.getLogger(__name__)
User = get_user_model()
MAX_DOCUMENT_SIZE = 25 * 1024 * 1024


def _require_user(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "로그인이 필요합니다."}, status=401)
    return None


def _document_response(document, user):
    is_owner = document.owner_id == user.pk
    return {
        "id": str(document.pk),
        "title": document.title,
        "originalFilename": document.original_filename,
        "ownerEmail": document.owner.email,
        "createdAt": document.created_at.isoformat(),
        "canShare": is_owner,
        "shares": (
            [share.user.email for share in document.shares.all()]
            if is_owner
            else []
        ),
    }


def _can_access(document, user):
    return document.owner_id == user.pk or document.shares.filter(user=user).exists()


def _viewer_ip(request):
    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR", "")
    address = (
        forwarded_for.split(",", 1)[0].strip()
        if forwarded_for
        else request.META.get("HTTP_X_REAL_IP", "").strip()
        or request.META.get("REMOTE_ADDR", "")
    )
    # This display value is not used for authentication or authorization.
    try:
        ip_address = ipaddress.ip_address(address)
        return str(ip_address) if ip_address.is_global else "확인 불가"
    except ValueError:
        return "확인 불가"


@require_http_methods(["GET", "POST"])
def document_collection(request):
    auth_error = _require_user(request)
    if auth_error:
        return auth_error

    if request.method == "GET":
        documents = (
            Document.objects.filter(Q(owner=request.user) | Q(shares__user=request.user))
            .select_related("owner")
            .prefetch_related("shares__user")
            .distinct()
        )
        return JsonResponse(
            {"documents": [_document_response(doc, request.user) for doc in documents]}
        )

    uploaded_file = request.FILES.get("file")
    if uploaded_file is None:
        return JsonResponse({"error": "PDF 파일을 선택해 주세요."}, status=400)
    if uploaded_file.size == 0 or uploaded_file.size > MAX_DOCUMENT_SIZE:
        return JsonResponse({"error": "파일 크기는 25MB 이하여야 합니다."}, status=400)

    original_filename = PurePath(uploaded_file.name.replace("\\", "/")).name
    if not original_filename.lower().endswith(".pdf"):
        return JsonResponse({"error": "PDF 파일만 업로드할 수 있습니다."}, status=400)
    file_content = uploaded_file.read()
    if b"%PDF-" not in file_content[:1024]:
        return JsonResponse({"error": "올바른 PDF 파일이 아닙니다."}, status=400)

    title = str(request.POST.get("title", "")).strip() or original_filename
    if len(title) > 150:
        return JsonResponse({"error": "문서 이름은 150자 이하여야 합니다."}, status=400)

    document = Document(
        owner=request.user,
        title=title,
        original_filename=original_filename[:255],
    )
    try:
        encrypted = encrypt_document(document.pk, file_content)
        document.file.save(
            f"{document.pk}.pdf.enc",
            ContentFile(encrypted),
            save=False,
        )
    except ImproperlyConfigured:
        logger.exception("Document encryption is not configured")
        return JsonResponse(
            {"error": "문서 암호화 키 설정을 확인할 수 없습니다."},
            status=503,
        )

    try:
        document.save()
    except DatabaseError:
        document.file.delete(save=False)
        raise

    return JsonResponse(_document_response(document, request.user), status=201)


@require_GET
def document_detail(request, document_id):
    auth_error = _require_user(request)
    if auth_error:
        return auth_error

    document = Document.objects.filter(pk=document_id).select_related("owner").first()
    if document is None:
        return JsonResponse({"error": "문서를 찾을 수 없습니다."}, status=404)
    if not _can_access(document, request.user):
        return JsonResponse({"error": "문서 열람 권한이 없습니다."}, status=403)
    result = _document_response(document, request.user)
    result["viewer"] = {
        "email": request.user.email,
        "ipAddress": _viewer_ip(request),
        "serverTime": timezone.localtime().isoformat(),
    }
    return JsonResponse(result)


@require_GET
def document_content(request, document_id):
    auth_error = _require_user(request)
    if auth_error:
        return auth_error

    document = Document.objects.filter(pk=document_id).first()
    if document is None:
        return JsonResponse({"error": "문서를 찾을 수 없습니다."}, status=404)
    if not _can_access(document, request.user):
        return JsonResponse({"error": "문서 열람 권한이 없습니다."}, status=403)

    try:
        with document.file.open("rb") as encrypted_file:
            content = decrypt_document(document.pk, encrypted_file.read())
    except ImproperlyConfigured:
        logger.exception("Document encryption is not configured")
        return JsonResponse(
            {"error": "문서 암호화 키 설정을 확인할 수 없습니다."},
            status=503,
        )
    except InvalidTag:
        logger.exception("Encrypted document failed integrity verification: %s", document.pk)
        return JsonResponse({"error": "문서 복호화에 실패했습니다."}, status=500)

    response = HttpResponse(content, content_type="application/pdf")
    response["Content-Disposition"] = content_disposition_header(
        as_attachment=False,
        filename=document.original_filename,
    )
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


@require_http_methods(["GET", "POST", "DELETE"])
def document_shares(request, document_id):
    auth_error = _require_user(request)
    if auth_error:
        return auth_error

    document = Document.objects.filter(pk=document_id, owner=request.user).first()
    if document is None:
        return JsonResponse({"error": "문서를 찾을 수 없습니다."}, status=404)

    if request.method == "GET":
        shares = document.shares.select_related("user").all()
        return JsonResponse({"emails": [share.user.email for share in shares]})

    payload = read_payload(request)
    if payload is None:
        return JsonResponse({"error": "요청 형식이 올바르지 않습니다."}, status=400)
    email = str(payload.get("email", "")).strip().lower()
    if not email:
        return JsonResponse({"error": "동료의 가입 이메일을 입력해 주세요."}, status=400)

    target_user = (
        User.objects.filter(email__iexact=email, is_active=True)
        .exclude(pk=request.user.pk)
        .first()
    )
    if target_user is None:
        return JsonResponse(
            {"error": "해당 이메일의 가입 계정을 찾을 수 없습니다."},
            status=404,
        )

    if request.method == "POST":
        _, created = DocumentShare.objects.get_or_create(
            document=document,
            user=target_user,
        )
        return JsonResponse(
            {"email": target_user.email, "shared": True},
            status=201 if created else 200,
        )

    deleted, _ = DocumentShare.objects.filter(
        document=document,
        user=target_user,
    ).delete()
    if not deleted:
        return JsonResponse({"error": "공유 권한을 찾을 수 없습니다."}, status=404)
    return JsonResponse({"email": target_user.email, "shared": False})
