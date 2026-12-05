using Microsoft.EntityFrameworkCore;
using Swapka.Api.Data;
using Swapka.Api.Hubs;

var builder = WebApplication.CreateBuilder(args);

// 1. Добавляем сервисы
builder.Services.AddControllers();
// SignalR уже встроен в .NET, но можно добавить явно для надежности
builder.Services.AddSignalR(options =>
{
    options.MaximumReceiveMessageSize = 10 * 1024 * 1024; // 10 МБ вместо 32 КБ
    options.EnableDetailedErrors = true;
});

// 2. Подключение базы данных (SQLite)
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite("Data Source=swapka.db"));

// 3. Настройка CORS (разрешаем запросы отовсюду для Mini App)
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

var app = builder.Build();

// 4. Middleware (порядок важен!)

// Включаем CORS
app.UseCors("AllowAll");

// ВАЖНО: Эти две строки заставляют ASP.NET искать index.html в папке wwwroot
app.UseDefaultFiles(); 
app.UseStaticFiles(); 

app.UseRouting();
app.UseAuthorization();

// 5. Маршрутизация
app.MapControllers();

// Подключаем SignalR хаб по адресу /chatHub
app.MapHub<ChatHub>("/chatHub"); 

// Запуск сервера
app.Run();