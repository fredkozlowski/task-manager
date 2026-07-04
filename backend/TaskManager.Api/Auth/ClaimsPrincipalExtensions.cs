using System.Security.Claims;

namespace TaskManager.Api.Auth;

public static class ClaimsPrincipalExtensions
{
    // The NameIdentifier claim carries the user id. A malformed or missing claim
    // yields null so callers can answer 401 rather than throwing (and 500ing).
    public static int? GetUserId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(value, out var id) ? id : null;
    }
}
