using System.Net.Http.Json;
using System.Text.Json;

namespace TaskManager.Api.Tests;

// Wire-shape DTO: DueDate is read as a raw string to assert the "yyyy-MM-dd"
// serialization contract rather than trusting a DateOnly round-trip.
public record TaskDto(int Id, string Title, string? DueDate, bool IsCompleted, DateTime CreatedAt);

public record UserDto(string Email);

public static class TestHelpers
{
    private static int _counter;

    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    // Registers a fresh unique user and returns the authenticated (cookie-bearing) client.
    public static async Task<HttpClient> RegisterAsync(this TestAppFactory factory, string? email = null)
    {
        var client = factory.CreateApiClient();
        email ??= UniqueEmail();
        var response = await client.PostAsJsonAsync("/api/auth/register", new { email, password = "password123" });
        response.EnsureSuccessStatusCode();
        return client;
    }

    public static string UniqueEmail() =>
        $"user{Interlocked.Increment(ref _counter)}-{Guid.NewGuid():N}@example.com";

    public static async Task<TaskDto> CreateTaskAsync(this HttpClient client, string title, string? dueDate = null)
    {
        var response = await client.PostAsJsonAsync("/api/tasks", new { title, dueDate });
        response.EnsureSuccessStatusCode();
        var task = await response.Content.ReadFromJsonAsync<TaskDto>(Json);
        Assert.NotNull(task);
        return task!;
    }

    // Marks an existing task completed via PUT, preserving its title and due date.
    public static async Task CompleteTaskAsync(this HttpClient client, TaskDto task)
    {
        var response = await client.PutAsJsonAsync($"/api/tasks/{task.Id}",
            new { title = task.Title, dueDate = task.DueDate, isCompleted = true });
        response.EnsureSuccessStatusCode();
    }

    public static async Task<List<TaskDto>> ListTasksAsync(this HttpClient client, string query = "")
    {
        var response = await client.GetAsync($"/api/tasks{query}");
        response.EnsureSuccessStatusCode();
        var tasks = await response.Content.ReadFromJsonAsync<List<TaskDto>>(Json);
        return tasks ?? new List<TaskDto>();
    }
}
