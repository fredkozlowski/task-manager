using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace TaskManager.Api.Tests;

public class BehaviorTests
{
    [Fact]
    public async Task SoftDelete_HidesTask_RestoreBringsItBack()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();
        var task = await client.CreateTaskAsync("Disposable task");

        Assert.Single(await client.ListTasksAsync());

        var delete = await client.DeleteAsync($"/api/tasks/{task.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);
        Assert.Empty(await client.ListTasksAsync());

        var restore = await client.PostAsync($"/api/tasks/{task.Id}/restore", null);
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);

        var afterRestore = await client.ListTasksAsync();
        Assert.Single(afterRestore);
        Assert.Equal(task.Id, afterRestore[0].Id);
    }

    [Fact]
    public async Task Restore_OnActiveOwnTask_IsIdempotent200()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();
        var task = await client.CreateTaskAsync("Active task");

        var restore = await client.PostAsync($"/api/tasks/{task.Id}/restore", null);
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);
        Assert.Single(await client.ListTasksAsync());
    }

    [Fact]
    public async Task StatusFilter_SelectsActiveOrCompleted()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var active = await client.CreateTaskAsync("Active one");
        var toComplete = await client.CreateTaskAsync("Completed one");
        await client.CompleteTaskAsync(toComplete);

        var all = await client.ListTasksAsync("?status=all");
        Assert.Equal(2, all.Count);

        var activeOnly = await client.ListTasksAsync("?status=active");
        Assert.Single(activeOnly);
        Assert.Equal(active.Id, activeOnly[0].Id);

        var completedOnly = await client.ListTasksAsync("?status=completed");
        Assert.Single(completedOnly);
        Assert.Equal(toComplete.Id, completedOnly[0].Id);
    }

    [Fact]
    public async Task InvalidStatusValue_Returns400()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var response = await client.GetAsync("/api/tasks?status=bogus");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task InvalidSortValue_Returns400()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var response = await client.GetAsync("/api/tasks?sort=bogus");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task DueDateSort_CompletedSink_NullsLast_ThenAscending()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        // Create out of natural order to prove the server sorts.
        var undated = await client.CreateTaskAsync("Undated", dueDate: null);
        var future = await client.CreateTaskAsync("Future", dueDate: "2999-01-01");
        var past = await client.CreateTaskAsync("Past", dueDate: "2000-01-01");
        var doneTask = await client.CreateTaskAsync("Done", dueDate: "1999-01-01");
        await client.CompleteTaskAsync(doneTask);

        var tasks = await client.ListTasksAsync("?sort=dueDate");

        // Incomplete first (due asc, nulls last): past, future, undated; then completed.
        Assert.Equal(new[] { past.Id, future.Id, undated.Id, doneTask.Id }, tasks.Select(t => t.Id).ToArray());
        Assert.Equal("2000-01-01", tasks[0].DueDate);
        Assert.Null(tasks[2].DueDate);
    }

    [Fact]
    public async Task CreatedAtSort_CompletedSink_ThenNewestFirst()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var first = await client.CreateTaskAsync("First");
        await Task.Delay(10);
        var second = await client.CreateTaskAsync("Second");
        await Task.Delay(10);
        var thirdTask = await client.CreateTaskAsync("Third-completed");
        await client.CompleteTaskAsync(thirdTask);

        var tasks = await client.ListTasksAsync("?sort=createdAt");

        // Incomplete newest-first (second, first), then the completed one sinks.
        Assert.Equal(new[] { second.Id, first.Id, thirdTask.Id }, tasks.Select(t => t.Id).ToArray());
    }

    [Fact]
    public async Task DueDate_SerializesAs_YyyyMmDd()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        await client.CreateTaskAsync("Dated", dueDate: "2026-03-09");
        var tasks = await client.ListTasksAsync();

        Assert.Single(tasks);
        Assert.Equal("2026-03-09", tasks[0].DueDate);
    }

    [Fact]
    public async Task GetById_ReturnsOwnTask()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();
        var created = await client.CreateTaskAsync("Fetch me", dueDate: "2026-05-01");

        var response = await client.GetAsync($"/api/tasks/{created.Id}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var fetched = await response.Content.ReadFromJsonAsync<TaskDto>(TestHelpers.Json);
        Assert.NotNull(fetched);
        Assert.Equal(created.Id, fetched!.Id);
        Assert.Equal("Fetch me", fetched.Title);
        Assert.Equal("2026-05-01", fetched.DueDate);
    }

    [Fact]
    public async Task GetById_SoftDeletedOwnTask_Returns404()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();
        var created = await client.CreateTaskAsync("Soon gone");

        var delete = await client.DeleteAsync($"/api/tasks/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        var response = await client.GetAsync($"/api/tasks/{created.Id}");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task CreatedAt_SerializesAsUtcZ_FromBothPostAndGet()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        // POST response body.
        var postResponse = await client.PostAsJsonAsync("/api/tasks",
            new { title = "Timestamped", dueDate = (string?)null });
        postResponse.EnsureSuccessStatusCode();
        var postDoc = JsonDocument.Parse(await postResponse.Content.ReadAsStringAsync());
        var postCreatedAt = postDoc.RootElement.GetProperty("createdAt").GetString();

        // GET (list) reads the value back from SQLite.
        var listResponse = await client.GetAsync("/api/tasks");
        listResponse.EnsureSuccessStatusCode();
        var listDoc = JsonDocument.Parse(await listResponse.Content.ReadAsStringAsync());
        var getCreatedAt = listDoc.RootElement[0].GetProperty("createdAt").GetString();

        // Both emit the same UTC 'Z' form — no drift between fresh-write and read-back.
        Assert.NotNull(postCreatedAt);
        Assert.EndsWith("Z", postCreatedAt);
        Assert.NotNull(getCreatedAt);
        Assert.EndsWith("Z", getCreatedAt);
    }
}
