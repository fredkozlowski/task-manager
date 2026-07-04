using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TaskManager.Api.Data;
using TaskManager.Api.Models;

var builder = WebApplication.CreateBuilder(args);

// SQLite file lives in the API project (content root) so data survives restarts.
var dbPath = Path.Combine(builder.Environment.ContentRootPath, "app.db");
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite($"Data Source={dbPath}"));

// Framework password hashing primitive (not full ASP.NET Identity).
builder.Services.AddSingleton<PasswordHasher<User>>();

builder.Services
    .AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "tm.auth";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.ExpireTimeSpan = TimeSpan.FromDays(7);
        options.SlidingExpiration = true;

        // This is an API, not an HTML app: answer with a ProblemDetails JSON body and
        // the right status code, never a redirect to a login page.
        options.Events = new CookieAuthenticationEvents
        {
            OnRedirectToLogin = context =>
                WriteProblem(context.Response, StatusCodes.Status401Unauthorized, "Unauthorized."),
            OnRedirectToAccessDenied = context =>
                WriteProblem(context.Response, StatusCodes.Status403Forbidden, "Forbidden."),
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddControllers();
builder.Services.AddProblemDetails();

var app = builder.Build();

// Real runs migrate + seed on startup. Tests use the "Testing" environment and
// create their own schema on a held-open in-memory connection, so skip it there.
if (!app.Environment.IsEnvironment("Testing"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
    SeedData.EnsureSeeded(db, scope.ServiceProvider.GetRequiredService<PasswordHasher<User>>());
}

// Outside Development, unhandled exceptions become ProblemDetails 500s (via the
// registered ProblemDetails service) so every error shape the API emits is RFC 7807.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler();
}

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();

// Writes a minimal RFC 7807 ProblemDetails body for the cookie auth events, so an
// unauthenticated/forbidden API call gets JSON (application/problem+json), not a redirect.
static Task WriteProblem(HttpResponse response, int statusCode, string title)
{
    response.StatusCode = statusCode;
    var problem = new Microsoft.AspNetCore.Mvc.ProblemDetails
    {
        Title = title,
        Status = statusCode,
    };
    return response.WriteAsJsonAsync(
        problem,
        options: (System.Text.Json.JsonSerializerOptions?)null,
        contentType: "application/problem+json");
}

// Test host hook for WebApplicationFactory<Program>.
public partial class Program
{
}
