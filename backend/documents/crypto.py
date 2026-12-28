import base64
import binascii
import secrets

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured


NONCE_SIZE = 12


def _cipher():
    encoded_key = settings.DOCUMENT_ENCRYPTION_KEY
    try:
        key = base64.b64decode(encoded_key, validate=True)
    except (binascii.Error, ValueError) as error:
        raise ImproperlyConfigured(
            "DOCUMENT_ENCRYPTION_KEY must be base64-encoded 32-byte key material."
        ) from error
    if len(key) != 32:
        raise ImproperlyConfigured(
            "DOCUMENT_ENCRYPTION_KEY must be base64-encoded 32-byte key material."
        )
    return AESGCM(key)


def encrypt_document(document_id, plaintext):
    nonce = secrets.token_bytes(NONCE_SIZE)
    ciphertext = _cipher().encrypt(nonce, plaintext, document_id.bytes)
    return nonce + ciphertext


def decrypt_document(document_id, encrypted):
    if len(encrypted) < NONCE_SIZE:
        raise InvalidTag
    nonce = encrypted[:NONCE_SIZE]
    ciphertext = encrypted[NONCE_SIZE:]
    return _cipher().decrypt(nonce, ciphertext, document_id.bytes)
