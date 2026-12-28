import base64
import tempfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings

from documents.models import Document


User = get_user_model()


class DocumentAccessTests(TestCase):
    def setUp(self):
        self.storage = tempfile.TemporaryDirectory()
        self.addCleanup(self.storage.cleanup)
        self.settings_override = override_settings(
            MEDIA_ROOT=self.storage.name,
            DOCUMENT_ENCRYPTION_KEY=base64.b64encode(b"k" * 32).decode("ascii"),
        )
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)
        self.owner = User.objects.create_user(
            username="owner",
            email="owner@example.com",
            password="test-password",
        )
        self.colleague = User.objects.create_user(
            username="colleague",
            email="colleague@example.com",
            password="test-password",
        )
        self.owner_client = Client()
        self.owner_client.force_login(self.owner)
        self.colleague_client = Client()
        self.colleague_client.force_login(self.colleague)

    def upload_document(self):
        return self.owner_client.post(
            "/api/documents/",
            {
                "title": "Secret",
                "file": SimpleUploadedFile(
                    "secret.pdf",
                    b"%PDF-1.7\nprivate-pdf-content",
                    content_type="application/pdf",
                ),
            },
        )

    def test_only_owner_and_invited_account_can_read_document(self):
        response = self.upload_document()
        self.assertEqual(response.status_code, 201)
        document_id = response.json()["id"]
        document = Document.objects.get(pk=document_id)
        stored_file = Path(document.file.path).read_bytes()
        self.assertNotIn(b"private-pdf-content", stored_file)

        denied = self.colleague_client.get(f"/api/documents/{document_id}/content/")
        self.assertEqual(denied.status_code, 403)

        share = self.owner_client.post(
            f"/api/documents/{document_id}/shares/",
            data='{"email":"colleague@example.com"}',
            content_type="application/json",
        )
        self.assertEqual(share.status_code, 201)
        allowed = self.colleague_client.get(f"/api/documents/{document_id}/content/")
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(allowed.content, b"%PDF-1.7\nprivate-pdf-content")
        self.assertEqual(allowed["Cache-Control"], "private, no-store")

        metadata = self.colleague_client.get(
            f"/api/documents/{document_id}/",
            HTTP_X_FORWARDED_FOR="8.8.8.8",
        )
        self.assertEqual(metadata.status_code, 200)
        self.assertEqual(metadata.json()["viewer"]["email"], self.colleague.email)
        self.assertEqual(metadata.json()["viewer"]["ipAddress"], "8.8.8.8")
        self.assertIn("serverTime", metadata.json()["viewer"])

    def test_viewer_ip_hides_non_public_addresses(self):
        document_id = self.upload_document().json()["id"]
        metadata = self.owner_client.get(
            f"/api/documents/{document_id}/",
            HTTP_X_FORWARDED_FOR="10.0.0.12",
        )
        self.assertEqual(metadata.status_code, 200)
        self.assertEqual(metadata.json()["viewer"]["ipAddress"], "확인 불가")

    def test_viewer_ip_uses_real_ip_header_when_available(self):
        document_id = self.upload_document().json()["id"]
        metadata = self.owner_client.get(
            f"/api/documents/{document_id}/",
            HTTP_X_REAL_IP="1.1.1.1",
        )
        self.assertEqual(metadata.status_code, 200)
        self.assertEqual(metadata.json()["viewer"]["ipAddress"], "1.1.1.1")

    def test_viewer_ip_prefers_forwarded_client_ip(self):
        document_id = self.upload_document().json()["id"]
        metadata = self.owner_client.get(
            f"/api/documents/{document_id}/",
            HTTP_X_FORWARDED_FOR="8.8.8.8, 10.0.0.12",
            HTTP_X_REAL_IP="10.0.0.12",
        )
        self.assertEqual(metadata.status_code, 200)
        self.assertEqual(metadata.json()["viewer"]["ipAddress"], "8.8.8.8")

    def test_revoking_share_denies_later_requests(self):
        document_id = self.upload_document().json()["id"]
        self.owner_client.post(
            f"/api/documents/{document_id}/shares/",
            data='{"email":"colleague@example.com"}',
            content_type="application/json",
        )
        response = self.owner_client.delete(
            f"/api/documents/{document_id}/shares/",
            data='{"email":"colleague@example.com"}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        denied = self.colleague_client.get(f"/api/documents/{document_id}/content/")
        self.assertEqual(denied.status_code, 403)
