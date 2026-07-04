using System.Net;
using System.Net.Http.Json;

namespace TaskManager.Api.Tests;

public class OwnershipTests
{
    [Fact]
    public async Task UserA_CannotGet_UserBs_Task_Returns404()
    {
        using var factory = new TestAppFactory();
        var userB = await factory.RegisterAsync();
        var task = await userB.CreateTaskAsync("B's private task");

        var userA = await factory.RegisterAsync();

        // Reads are ownership-scoped too: GET by id for a foreign task is a 404.
        var get = await userA.GetAsync($"/api/tasks/{task.Id}");
        Assert.Equal(HttpStatusCode.NotFound, get.StatusCode);

        var put = await userA.PutAsJsonAsync($"/api/tasks/{task.Id}",
            new { title = "hijacked", dueDate = (string?)null, isCompleted = true });
        Assert.Equal(HttpStatusCode.NotFound, put.StatusCode);

        var delete = await userA.DeleteAsync($"/api/tasks/{task.Id}");
        Assert.Equal(HttpStatusCode.NotFound, delete.StatusCode);

        var restore = await userA.PostAsync($"/api/tasks/{task.Id}/restore", null);
        Assert.Equal(HttpStatusCode.NotFound, restore.StatusCode);
    }

    [Fact]
    public async Task UserA_CannotDelete_SoftDeleted_UserBs_Task_Returns404()
    {
        using var factory = new TestAppFactory();
        var userB = await factory.RegisterAsync();
        var task = await userB.CreateTaskAsync("B's task");

        var userA = await factory.RegisterAsync();
        var restore = await userA.PostAsync($"/api/tasks/{task.Id}/restore", null);
        Assert.Equal(HttpStatusCode.NotFound, restore.StatusCode);
    }

    [Fact]
    public async Task List_ReturnsOnly_CallersOwnTasks()
    {
        using var factory = new TestAppFactory();

        var userA = await factory.RegisterAsync();
        await userA.CreateTaskAsync("A task 1");
        await userA.CreateTaskAsync("A task 2");

        var userB = await factory.RegisterAsync();
        await userB.CreateTaskAsync("B task 1");

        var aTasks = await userA.ListTasksAsync();
        var bTasks = await userB.ListTasksAsync();

        Assert.Equal(2, aTasks.Count);
        Assert.All(aTasks, t => Assert.StartsWith("A task", t.Title));

        Assert.Single(bTasks);
        Assert.Equal("B task 1", bTasks[0].Title);
    }
}
