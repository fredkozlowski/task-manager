using System.Net;
using System.Net.Http.Json;

namespace TaskManager.Api.Tests;

public class ValidationTests
{
    [Theory]
    [InlineData("")]           // empty title
    [InlineData("   ")]        // whitespace-only title
    public async Task Create_RejectsBlankTitle(string title)
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var response = await client.PostAsJsonAsync("/api/tasks", new { title, dueDate = (string?)null });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_RejectsOverlongTitle()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var title = new string('x', 201);
        var response = await client.PostAsJsonAsync("/api/tasks", new { title, dueDate = (string?)null });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_AcceptsMaxLengthTitle()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var title = new string('x', 200);
        var response = await client.PostAsJsonAsync("/api/tasks", new { title, dueDate = (string?)null });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Create_RejectsMalformedDueDate()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var response = await client.PostAsJsonAsync("/api/tasks", new { title = "Valid", dueDate = "2026-13-45" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("not-an-email")]  // no @ at all
    [InlineData("x@y")]           // no dotted domain — [EmailAddress] accepts this, the regex rejects it
    [InlineData("a b@c d")]       // embedded whitespace
    public async Task Register_RejectsInvalidEmailFormat(string email)
    {
        using var factory = new TestAppFactory();
        var client = factory.CreateApiClient();

        var response = await client.PostAsJsonAsync("/api/auth/register",
            new { email, password = "password123" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Register_RejectsShortPassword()
    {
        using var factory = new TestAppFactory();
        var client = factory.CreateApiClient();

        var response = await client.PostAsJsonAsync("/api/auth/register",
            new { email = TestHelpers.UniqueEmail(), password = "short" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
