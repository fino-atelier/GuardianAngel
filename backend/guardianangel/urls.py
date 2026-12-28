from django.urls import include, path

from guardianangel import auth_views


urlpatterns = [
    path("api/documents/", include("documents.urls")),
    path("api/auth/csrf/", auth_views.csrf_token, name="auth-csrf"),
    path("api/auth/providers/", auth_views.providers, name="auth-providers"),
    path("api/auth/register/", auth_views.register, name="auth-register"),
    path("api/auth/login/", auth_views.login_view, name="auth-login"),
    path("api/auth/me/", auth_views.current_user, name="auth-current-user"),
    path("api/auth/logout/", auth_views.logout_view, name="auth-logout"),
    path("api/auth/delete-account/", auth_views.delete_account, name="auth-delete-account"),
    path("accounts/", include("allauth.urls")),
]
