using System.Net;
using System.Net.Http.Json;

namespace TaskManager.Api.Tests;

public class AuthTests
{
    [Fact]
    public async Task UnauthenticatedTasks_Returns401()
    {
        using var factory = new TestAppFactory();
        var client = factory.CreateApiClient();

        var response = await client.GetAsync("/api/tasks");

        // Proves OnRedirectToLogin was overridden to a 401 (not a 302 to a login page).
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task DuplicateEmailRegister_Returns409()
    {
        using var factory = new TestAppFactory();
        var email = TestHelpers.UniqueEmail();
        var first = factory.CreateApiClient();
        var firstResponse = await first.PostAsJsonAsync("/api/auth/register", new { email, password = "password123" });
        firstResponse.EnsureSuccessStatusCode();

        var second = factory.CreateApiClient();
        var secondResponse = await second.PostAsJsonAsync("/api/auth/register", new { email, password = "password123" });

        Assert.Equal(HttpStatusCode.Conflict, secondResponse.StatusCode);
    }

    [Fact]
    public async Task WrongPassword_Returns401_WithGenericMessage()
    {
        using var factory = new TestAppFactory();
        var email = TestHelpers.UniqueEmail();
        await factory.RegisterAsync(email);

        var client = factory.CreateApiClient();
        var response = await client.PostAsJsonAsync("/api/auth/login", new { email, password = "wrong-password" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);

        var body = await response.Content.ReadAsStringAsync();
        // Generic message: must not reveal that the account exists / that only the
        // password was wrong. Same message the login uses for unknown accounts.
        Assert.Contains("Invalid email or password", body);
        Assert.DoesNotContain("password is incorrect", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("no account", body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task UnknownAccountLogin_SameGenericMessage_AsWrongPassword()
    {
        using var factory = new TestAppFactory();
        var client = factory.CreateApiClient();

        var response = await client.PostAsJsonAsync("/api/auth/login",
            new { email = TestHelpers.UniqueEmail(), password = "password123" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("Invalid email or password", body);
    }

    [Fact]
    public async Task Register_AutoAuthenticates_MeRoundTrips()
    {
        using var factory = new TestAppFactory();
        var email = TestHelpers.UniqueEmail();
        var client = await factory.RegisterAsync(email);

        var me = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);

        var user = await me.Content.ReadFromJsonAsync<UserDto>(TestHelpers.Json);
        Assert.NotNull(user);
        Assert.Equal(email, user!.Email);
    }

    [Fact]
    public async Task Logout_KillsSession_MeThen401()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var before = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, before.StatusCode);

        var logout = await client.PostAsync("/api/auth/logout", null);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);

        var after = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, after.StatusCode);
    }

    [Fact]
    public async Task Login_NormalizesEmailCasing()
    {
        using var factory = new TestAppFactory();
        var email = $"Mixed.Case-{Guid.NewGuid():N}@Example.com";
        await factory.RegisterAsync(email);

        var client = factory.CreateApiClient();
        var response = await client.PostAsJsonAsync("/api/auth/login",
            new { email = email.ToUpperInvariant(), password = "password123" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
