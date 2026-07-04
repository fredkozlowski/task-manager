using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TaskManager.Api.Auth;
using TaskManager.Api.Contracts;
using TaskManager.Api.Data;
using TaskManager.Api.Models;

namespace TaskManager.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly PasswordHasher<User> _passwordHasher;

    // Precomputed hash of a throwaway password, verified against when the account
    // does not exist so login response time does not reveal whether an email is
    // registered (timing-based account enumeration).
    private static readonly User DummyUser = new() { Email = string.Empty, PasswordHash = string.Empty };
    private static readonly string DummyHash =
        new PasswordHasher<User>().HashPassword(DummyUser, "Xq7!v2Lm_9pR@w4Zt6-timing");

    public AuthController(AppDbContext db, PasswordHasher<User> passwordHasher)
    {
        _db = db;
        _passwordHasher = passwordHasher;
    }

    private static string NormalizeEmail(string email) =>
        email.Trim().ToLowerInvariant();

    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request)
    {
        var email = NormalizeEmail(request.Email);

        // Fast path: cheap existence check for the common duplicate case.
        var exists = await _db.Users.AnyAsync(u => u.Email == email);
        if (exists)
        {
            return DuplicateEmail();
        }

        var user = new User
        {
            Email = email,
            PasswordHash = string.Empty,
            CreatedAt = DateTime.UtcNow,
        };
        user.PasswordHash = _passwordHasher.HashPassword(user, request.Password);

        _db.Users.Add(user);
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Two concurrent registrations for the same email race past the AnyAsync
            // check; the unique index rejects the loser. Answer with the same 409.
            return DuplicateEmail();
        }

        await SignInAsync(user);

        return Created($"/api/auth/me", new UserResponse(user.Email));
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        var email = NormalizeEmail(request.Email);
        var user = await _db.Users.SingleOrDefaultAsync(u => u.Email == email);

        // Generic failure: never reveal whether the account exists.
        if (user is null)
        {
            // Burn an equivalent password verification so an unknown account takes the
            // same time as a known one — no timing-based account enumeration oracle.
            _passwordHasher.VerifyHashedPassword(DummyUser, DummyHash, request.Password);
            return InvalidCredentials();
        }

        var result = _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (result == PasswordVerificationResult.Failed)
        {
            return InvalidCredentials();
        }

        if (result == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = _passwordHasher.HashPassword(user, request.Password);
            await _db.SaveChangesAsync();
        }

        await SignInAsync(user);

        return Ok(new UserResponse(user.Email));
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        if (User.GetUserId() is not int userId)
        {
            return Unauthorized();
        }

        // Confirm the account still exists without materializing the full entity.
        var email = await _db.Users
            .Where(u => u.Id == userId)
            .Select(u => u.Email)
            .SingleOrDefaultAsync();
        if (email is null)
        {
            return Unauthorized();
        }

        return Ok(new UserResponse(email));
    }

    private IActionResult DuplicateEmail() =>
        Problem(
            title: "Email already registered.",
            detail: "An account with this email already exists.",
            statusCode: StatusCodes.Status409Conflict);

    private IActionResult InvalidCredentials() =>
        Problem(
            title: "Invalid email or password.",
            statusCode: StatusCodes.Status401Unauthorized);

    private async Task SignInAsync(User user)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.Email),
        };
        var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
        var principal = new ClaimsPrincipal(identity);

        await HttpContext.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            principal,
            new AuthenticationProperties { IsPersistent = true });
    }
}
