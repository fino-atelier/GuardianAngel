import logging

from django.db import transaction
from django.db.models.signals import post_delete

from documents.models import Document


logger = logging.getLogger(__name__)


def remove_document_file(sender, instance, **kwargs):
    storage = instance.file.storage
    name = instance.file.name
    if not name:
        return

    def delete_file():
        try:
            storage.delete(name)
        except OSError:
            logger.exception("Could not remove encrypted document file %s", name)

    transaction.on_commit(delete_file)


post_delete.connect(remove_document_file, sender=Document)
