def response_headers(get_response):
    def middleware(request):
        response = get_response(request)
        images = (
            "'self' data: blob:" if request.path in ("/admin", "/admin/") else "'self'"
        )
        response["Content-Security-Policy"] = (
            "default-src 'none'; script-src 'self'; style-src 'self'; "
            f"img-src {images}; font-src 'self'; connect-src 'self'; "
            "base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
        )
        response["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if request.path.startswith("/api/") or request.path == "/healthz":
            response["X-Robots-Tag"] = "noindex"
        if request.path.startswith("/admin"):
            response["Cache-Control"] = "private, no-store"
            response["X-Robots-Tag"] = "noindex, nofollow"
        return response

    return middleware
