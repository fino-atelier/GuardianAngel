from django.urls import path

from documents import views


urlpatterns = [
    path("", views.document_collection, name="document-collection"),
    path("<uuid:document_id>/", views.document_detail, name="document-detail"),
    path(
        "<uuid:document_id>/content/",
        views.document_content,
        name="document-content",
    ),
    path(
        "<uuid:document_id>/shares/",
        views.document_shares,
        name="document-shares",
    ),
]
